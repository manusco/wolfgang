// Run from the repository root with FIRESTORE_EMULATOR_JAR set to the local
// Google Firestore emulator and JAVA_BIN set if Java isn't on PATH.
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
const port = 19261;

// Bundle the actual TypeScript services and replace only their Firebase
// configuration module. Each client owns a real, independent Firebase SDK.
const bundle = await build({
    stdin: {
        contents: "export * from './src/lib/gameService'; export * from './src/lib/phaseService'; export * from './src/lib/round';",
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
    await owner.service.startGame(code, owner.id);
    await until(() => clients.every(c => c.sync.status === 'NIGHT'), 'deal');
    const deal = await read();
    await Promise.all(clients.map(c => c.service.changeRound(deal, c.id, 'ready')));
    await until(() => clients.every(c => c.sync.phaseEndTime > 0), 'concurrent confirmations');
    console.log('PASS four independent SDKs joined, received the deal, confirmed concurrently');
    const night = await read();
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
    const wolf = clients.find(c => day.players[c.id].role === 'WOLF');
    const other = clients.find(c => c !== wolf);
    await sleep(Math.max(0, day.phaseEndTime - owner.service.getPhaseTimer(day.mode, 'DAY') + 10100 - Date.now()));
    await Promise.all(clients.map(c => c.service.play(day, c.id, 'vote', c === wolf ? other.id : wolf.id)));
    assert.equal(Object.keys((await read()).dayVotes).length, 4);
    await owner.service.play(day, owner.id);
    await until(() => clients.every(c => c.sync.status === 'GAMEOVER' && c.sync.winner === 'VILLAGERS'), 'shared result');
    await owner.service.changeRound(await read(), owner.id, 'rematch');
    await until(() => clients.every(c => c.sync.status === 'LOBBY'), 'rematch lobby');
    assert.deepEqual(Object.keys((await read()).players).sort(), clients.map(c => c.id).sort());
    await owner.service.startGame(code, owner.id);
    await until(() => clients.every(c => c.sync.status === 'NIGHT' && c.sync.nightActions.readySince > deal.nightActions.readySince), 'fresh deal');
    console.log('PASS concurrent voting, result, rematch with same roster, fresh deal');
} finally {
    listeners.forEach(unsubscribe => unsubscribe());
    await Promise.all(clients.map(c => deleteApp(c.app)));
    emulator.kill();
}
