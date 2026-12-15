// Run from the repository root with FIRESTORE_EMULATOR_JAR set to the local
// Google Firestore emulator and JAVA_BIN set if Java isn't on PATH.
// Add --crowded to also exercise the larger tables.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { compileFunction } from 'node:vm';
import { setTimeout as sleep } from 'node:timers/promises';
import { build } from 'esbuild';

const require = createRequire(import.meta.url);
const { initializeApp, deleteApp } = require('firebase/app');
const { getFirestore, connectFirestoreEmulator, doc, getDocFromServer, updateDoc,
    disableNetwork, enableNetwork, setLogLevel } = require('firebase/firestore');
const jar = process.env.FIRESTORE_EMULATOR_JAR;
assert.ok(jar, 'Set FIRESTORE_EMULATOR_JAR to the emulator jar file');
const projectId = 'demo-wolfgang-local';
const host = '127.0.0.1';
const port = Number(process.env.WOLFGANG_TEST_PORT || 19261);

// Bundle the actual TypeScript services and replace only their Firebase
// configuration module. Each client owns a real, independent Firebase SDK.
const bundle = await build({
    stdin: {
        contents: "export * from './src/lib/gameService'; export * from './src/lib/phaseService'; export * from './src/lib/round'; export * from './src/lib/changeMode';",
        resolveDir: process.cwd(),
    },
    platform: 'node', format: 'cjs', packages: 'external', bundle: true, write: false,
    plugins: [{
        name: 'local-db',
        setup(builder) {
            builder.onResolve({ filter: /^\.\/firebase$/ }, () => ({ path: 'database', namespace: 'local' }));
            builder.onLoad({ filter: /.*/, namespace: 'local' }, () => ({ contents: 'export const db = localDatabase;' }));
        },
    }],
});
const loadService = compileFunction(bundle.outputFiles[0].text, ['module', 'require', 'localDatabase']);
const emulator = spawn(process.env.JAVA_BIN || 'java', [
    '-jar', jar, '--host', host, '--port', String(port), '--project_id', projectId,
    '--single_project_mode', 'true', '--rules', 'firestore.rules',
], { windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
let logs = '';
for (const stream of [emulator.stdout, emulator.stderr]) stream.on('data', chunk => { logs += chunk; });
const clients = [];
const listeners = [];
async function until(test, what, timeout = 20000) {
    const end = Date.now() + timeout;
    while (!test()) {
        if (emulator.exitCode !== null || Date.now() >= end) throw new Error('Timed out waiting for ' + what + '\n' + logs.slice(-1200));
        await sleep(100);
    }
}

try {
    await until(() => logs.includes('Dev App Server is now running'), 'emulator startup');
    setLogLevel('silent');
    for (const id of ['alex', 'bea', 'chris', 'dani']) {
        const app = initializeApp({ projectId }, id);
        const db = getFirestore(app);
        connectFirestoreEmulator(db, host, port);
        const module = { exports: {} };
        loadService(module, require, db);
        clients.push({ app, db, id, service: module.exports });
    }
    const [owner, ...guests] = clients;
    const code = await owner.service.createGame(owner.id, owner.id, 'X', 'CLASSIC');
    const ref = doc(owner.db, 'games', code);
    const read = async () => (await getDocFromServer(ref)).data();
    await assert.rejects(updateDoc(ref, { unexpectedField: true }), { code: 'permission-denied' });
    console.log('PASS room created, real rules denied an unknown top-level field');
    for (const client of clients) {
        listeners.push(client.service.subscribeToGame(code, room => {
            client.sync = room;
            client.issue = null;
        }, issue => { client.issue = issue; }));
    }
    await Promise.all(guests.map(g => g.service.joinGame(code, g.id, g.id, 'X')));
    await until(() => clients.every(c => c.sync && Object.keys(c.sync.players).length === 4), 'four synced seats');
    const reviewed = await read();
    await owner.service.joinGame(code, 'late', 'late', 'L');
    await assert.rejects(owner.service.startGame(reviewed, owner.id), /Lobby changed/);
    const enlarged = await read();
    await assert.rejects(guests[0].service.removeLobbyPlayer(enlarged, guests[0].id, 'late'), /Cannot remove/);
    await owner.service.removeLobbyPlayer(enlarged, owner.id, 'late');
    await assert.rejects(owner.service.removeLobbyPlayer(enlarged, owner.id, 'late'), /Lobby changed/);
    assert.deepEqual((await read()).players, reviewed.players);
    await owner.service.startGame(await read(), owner.id);
    console.log('PASS late arrival stops stale deal, only host can release an absent seat, stale removal rejected');
    await until(() => clients.every(c => c.sync.status === 'NIGHT'), 'deal');
    const deal = await read();
    await Promise.all(clients.map(c => c.service.changeRound(deal, c.id, 'ready')));
    await until(() => clients.every(c => c.sync.phaseEndTime > 0), 'concurrent confirmations');
    console.log('PASS four independent SDKs joined, received the deal, confirmed concurrently');
    const night = await read();
    assert.equal(night.nightActions.protectedOpening, true);
    const wolf = clients.find(c => night.players[c.id].role === 'WOLF');
    const seer = clients.find(c => night.players[c.id].role === 'SEER');
    assert.equal(clients.filter(c => night.players[c.id].role === 'VILLAGER').length, 2);
    await Promise.all([
        wolf.service.play(night, wolf.id, 'hunt', wolf.id),
        seer.service.play(night, seer.id, 'inspect', wolf.id),
    ]);
    await disableNetwork(owner.db);
    await until(() => owner.issue === 'offline', 'host cache notification');
    await enableNetwork(owner.db);
    await until(() => owner.issue === null, 'host server snapshot');
    await owner.service.joinGame(code, owner.id, 'different name', 'Y');
    assert.deepEqual((await read()).players, night.players);
    assert.equal(owner.sync.hostId, owner.id);
    await owner.service.play(night, owner.id);
    await until(() => clients.every(c => c.sync.status === 'DAY'), 'day transition');
    console.log('PASS host SDK offline, reconnect, same identity, role and control');
    const day = await read();
    assert.ok(Object.values(day.players).every(p => p.isAlive));
    assert.deepEqual(day.nightActions.history, [{ phase: 'NIGHT', round: 1, eliminated: [], tied: false, speakerId: wolf.id }]);
    assert.deepEqual(day.nightActions.checks, { [seer.id]: [{ targetId: wolf.id, round: 1, wolf: true }] });
    console.log('PASS wolf self-nomination, four surviving seats, one private check, public speaker only');
    const other = clients.find(c => c !== wolf);
    await sleep(Math.max(0, day.phaseEndTime - owner.service.getPhaseTimer(day.mode, 'DAY') + 10100 - Date.now()));
    await Promise.all(clients.map(c => c.service.play(day, c.id, 'vote', c === wolf ? other.id : wolf.id)));
    assert.equal(Object.keys((await read()).dayVotes).length, 4);
    await disableNetwork(owner.db);
    await Promise.all(guests.map(g => g.service.play(day, g.id)));
    await enableNetwork(owner.db);
    await until(() => clients.every(c => c.sync.status === 'GAMEOVER' && c.sync.winner === 'VILLAGERS'), 'shared result');
    const finished = await read();
    assert.equal(finished.nightActions.history.length, 2);
    assert.deepEqual(finished.nightActions.history[1].tally, { [wolf.id]: 3, [other.id]: 1 });
    await assert.rejects(owner.service.changeRound(finished, owner.id, 'joinNext'), /Not a guest/);
    await assert.rejects(guests[0].service.changeRound(finished, guests[0].id, 'rematch'), /Cannot reopen/);
    await Promise.all(guests.map(g => g.service.changeRound(finished, g.id, 'joinNext')));
    await until(() => clients.every(c => guests.every(g => c.sync.nightActions.rematch?.[g.id])), 'guest interest');
    await guests[1].service.changeRound(finished, guests[1].id, 'undoNext');
    assert.deepEqual((await read()).nightActions.rematch, { bea: true, chris: false, dani: true });
    console.log('PASS guest opt-in and withdrawal, only host can reopen');
    await owner.service.changeRound(finished, owner.id, 'rematch');
    await until(() => clients.every(c => c.sync.status === 'LOBBY'), 'rematch lobby');
    assert.deepEqual(Object.keys((await read()).players).sort(), clients.map(c => c.id).sort());
    assert.equal((await read()).nightActions.checks, undefined);
    assert.equal((await read()).nightActions.history, undefined);
    assert.equal((await read()).nightActions.rematch, undefined);
    await assert.rejects(guests[0].service.changeRound(finished, guests[0].id, 'joinNext'), /Round changed/);
    await owner.service.startGame(await read(), owner.id);
    await until(() => clients.every(c => c.sync.status === 'NIGHT' && c.sync.nightActions.readySince > deal.nightActions.readySince), 'fresh deal');
    console.log('PASS concurrent voting, result, rematch with same roster, fresh deal');
    const secondDeal = await read();
    await assert.rejects(owner.service.changeRound(deal, owner.id, 'ready'), /Round changed/);
    await Promise.all(clients.map(c => c.service.changeRound(secondDeal, c.id, 'ready')));
    await owner.service.play(await read(), owner.id);
    const secondDay = await read();
    assert.equal(secondDay.nightActions.history[0].speakerId, null);
    await assert.rejects(owner.service.play(day, owner.id, 'vote', guests[0].id), /Phase changed/);
    const secondWolf = clients.find(c => secondDay.players[c.id].role === 'WOLF');
    const rival = secondWolf === owner ? guests[0] : owner;
    const jury = clients.filter(c => c !== secondWolf && c !== rival);
    await sleep(Math.max(0, owner.service.votingOpensAt(secondDay) + 100 - Date.now()));
    await Promise.all(clients.map(c => c.service.play(secondDay, c.id, 'vote',
        c === rival || c === jury[0] ? secondWolf.id : rival.id)));
    await Promise.all(clients.map(c => c.service.play(secondDay, c.id)));
    await until(() => clients.every(c => c.sync.nightActions.defense), 'shared last defense');
    const defense = await read();
    const tally = { [secondWolf.id]: 2, [rival.id]: 2 };
    assert.equal(defense.dayCount, 1);
    assert.deepEqual(defense.dayVotes, {});
    assert.deepEqual(defense.nightActions.defense, { finalists: Object.keys(tally).sort(), tally });
    assert.equal(defense.phaseEndTime - owner.service.votingOpensAt(defense), 15000);
    await assert.rejects(jury[0].service.play(defense, jury[0].id, 'vote', secondWolf.id), /Invalid or duplicate/);
    await sleep(Math.max(0, owner.service.votingOpensAt(defense) + 100 - Date.now()));
    await owner.service.play(defense, owner.id);
    assert.deepEqual((await read()).nightActions.defense, defense.nightActions.defense);
    await assert.rejects(secondWolf.service.play(defense, secondWolf.id, 'vote', rival.id), /Invalid or duplicate/);
    await assert.rejects(jury[0].service.play(defense, jury[0].id, 'vote', jury[1].id), /Invalid or duplicate/);
    await assert.rejects(jury[0].service.play(secondDay, jury[0].id, 'vote', secondWolf.id), /Phase changed/);
    const attempts = await Promise.allSettled([0, 1].map(() => jury[0].service.play(defense, jury[0].id, 'vote', secondWolf.id)));
    assert.equal(attempts.filter(result => result.status === 'fulfilled').length, 1);
    assert.match(attempts.find(result => result.status === 'rejected').reason.message, /Invalid or duplicate/);
    await jury[1].service.play(defense, jury[1].id, 'vote', secondWolf.id);
    assert.deepEqual((await read()).dayVotes, { [jury[0].id]: secondWolf.id, [jury[1].id]: secondWolf.id });
    await Promise.all(jury.map(c => c.service.play(defense, c.id)));
    const verdict = await read();
    assert.equal(verdict.winner, 'VILLAGERS');
    assert.equal(verdict.dayCount, 1);
    assert.equal(verdict.nightActions.history.length, 2);
    assert.deepEqual(verdict.nightActions.history[1], {
        phase: 'DAY', round: 1, eliminated: [secondWolf.id], tied: false, tally, juryTally: { [secondWolf.id]: 2 },
    });
    console.log('PASS 2-2 defense, no early host skip, only jury votes, duplicate rejected, two tallies in one verdict');

    await owner.service.changeRound(verdict, owner.id, 'rematch');
    const lobby = await read();
    await assert.rejects(guests[0].service.changeMode(lobby, guests[0].id, 'THE_ACCUSED'), /Lobby changed/);
    await owner.service.changeMode(lobby, owner.id, 'THE_ACCUSED');
    await until(() => clients.every(c => c.sync.mode === 'THE_ACCUSED'), 'shared mode change');
    await assert.rejects(owner.service.changeMode(lobby, owner.id, 'BLITZ_WOLF'), /Lobby changed/);
    const selected = await read();
    await assert.rejects(owner.service.startGame(lobby, owner.id), /Lobby changed/);
    await owner.service.startGame(selected, owner.id);
    await assert.rejects(owner.service.changeMode(selected, owner.id, 'CLASSIC'), /Lobby changed/);
    const accused = await read();
    assert.equal(accused.status, 'DAY');
    assert.equal(accused.mode, 'THE_ACCUSED');
    assert.ok(accused.players[accused.accusedPlayerId]);
    assert.equal(accused.nightActions.defense, undefined);
    assert.equal(accused.nightActions.history, undefined);
    console.log('PASS shared mode change, guest and stale mode edits rejected, Accused opens by day');
    if (process.argv.includes('--crowded')) {
        const { crowdedTable } = await import('./crowded-table.mjs');
        await crowdedTable({ loadService, projectId, host, port });
    }
} finally {
    listeners.forEach(unsubscribe => unsubscribe());
    await Promise.all(clients.map(c => deleteApp(c.app)));
    emulator.kill();
}
