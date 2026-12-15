// Run via node dev-scripts/emulator-room.mjs --crowded. Reuse its isolated
// emulator and compiled application services, but create fresh clients per table.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { setTimeout as sleep } from 'node:timers/promises';

const require = createRequire(import.meta.url);
const { initializeApp, deleteApp } = require('firebase/app');
const { getFirestore, connectFirestoreEmulator, doc, getDocFromServer,
    disableNetwork, enableNetwork, updateDoc } = require('firebase/firestore');

async function burst(label, players, submit) {
    const start = Date.now();
    const results = await Promise.allSettled(players.map(submit));
    const failed = results.filter(r => r.status === 'rejected');
    console.log(label, results.length - failed.length, '/', results.length, 'in', Date.now() - start, 'ms');
    if (failed.length) throw new AggregateError(failed.map(r => r.reason), label);
}

export async function crowdedTable({ loadService, projectId, host, port }) {
    assert.equal(host, '127.0.0.1');
    assert.ok(projectId.startsWith('demo-'));
    for (const size of [8, 20]) {
        const clients = [];
        const listeners = [];
        try {
            for (let n = 0; n < size; n++) {
                const id = 'player_' + n;
                const name = 'Überraschungsspielerin' + String(n).padStart(2, '0');
                assert.equal(name.length, 24);
                const app = initializeApp({ projectId }, 'table' + size + id);
                const db = getFirestore(app);
                connectFirestoreEmulator(db, host, port);
                const module = { exports: {} };
                loadService(module, require, db);
                clients.push({ app, db, id, name, service: module.exports });
            }
            const [owner, ...guests] = clients;
            const code = await owner.service.createGame(owner.id, owner.name, '🦊', 'CLASSIC');
            const ref = doc(guests[0].db, 'games', code);
            const read = async () => (await getDocFromServer(ref)).data();
            for (const c of clients) {
                listeners.push(c.service.subscribeToGame(code, room => { c.sync = room; }, () => {}));
            }
            async function synced(condition) {
                const deadline = Date.now() + 15000;
                while (!clients.every(c => c.sync && condition(c.sync))) {
                    assert.ok(Date.now() < deadline, 'Not every client saw the same table');
                    await sleep(100);
                }
            }

            await burst(size + ' seats, parallel join', guests,
                c => c.service.joinGame(code, c.id, c.name, ''));
            await synced(room => Object.keys(room.players).length === size);
            if (size === 20) {
                await assert.rejects(owner.service.joinGame(code, 'extra', 'Extra', ''), /Room full/);
            }
            await owner.service.startGame(await read(), owner.id);
            await synced(room => room.status === 'NIGHT');
            const deal = await read();
            const role = name => clients.filter(c => deal.players[c.id].role === name);
            const wolves = role('WOLF');
            const [witch] = role('WITCH');
            const [seer] = role('SEER');
            const [hunter] = role('HUNTER');
            const villagers = role('VILLAGER');
            assert.equal(wolves.length, size / 4);
            assert.equal(new Set(Object.values(deal.players).map(p => p.avatar)).size, size);
            for (const c of clients) assert.equal(deal.players[c.id].name, c.name);
            await burst(size + ' seats, ready', clients, c => c.service.changeRound(deal, c.id, 'ready'));
            await synced(room => room.phaseEndTime > 0 && Object.keys(room.nightActions.ready).length === size);
            const night = await read();

            // At eight, the pack splits and only poison eliminates the Hunter.
            // At twenty, both the pack and the Witch pick the same Hunter.
            await burst(size + ' seats, simultaneous night actions', clients, c => {
                if (c === witch) return c.service.play(night, c.id, 'poison', hunter.id);
                if (c === seer) return c.service.play(night, c.id, 'inspect', wolves[0].id);
                if (wolves.includes(c)) {
                    const target = size === 8 ? villagers[wolves.indexOf(c)] : hunter;
                    return c.service.play(night, c.id, 'hunt', target.id);
                }
                return c.service.play(night, c.id, 'predict', wolves[0].id);
            });
            assert.equal(Object.keys((await read()).nightActions.wolfVotes).length, wolves.length);
            await disableNetwork(owner.db);
            // Compress only the deadline in the local test fixture. Actions and
            // phase resolution still go through the unmodified transaction path.
            await updateDoc(ref, { phaseEndTime: Date.now() - 1 });
            const expired = await read();
            await assert.rejects(guests[0].service.play(expired, guests[0].id, 'predict', owner.id), /Voting closed/);
            await burst(size + ' seats, competing timeout resolvers', guests, c => c.service.play(expired, c.id));
            const reply = await read();
            assert.equal(reply.status, 'HUNTER_REVENGE');
            assert.deepEqual(reply.nightActions.history[0].eliminated, [hunter.id]);
            assert.ok(villagers.every(c => reply.players[c.id].isAlive));
            await enableNetwork(owner.db);
            await synced(room => room.status === 'HUNTER_REVENGE');
            if (size === 8) {
                await hunter.service.play(reply, hunter.id, 'revenge', wolves[0].id);
            } else {
                await updateDoc(ref, { phaseEndTime: Date.now() - 1 });
                await guests[0].service.play(await read(), guests[0].id);
            }
            await synced(room => room.status === 'DAY');
            const dawn = await read();
            assert.equal(dawn.nightActions.history.length, 1);
            assert.deepEqual(dawn.nightActions.history[0].eliminated,
                size === 8 ? [hunter.id, wolves[0].id] : [hunter.id]);
            assert.equal(dawn.nightActions.checks[seer.id][0].wolf, true);
            assert.equal(dawn.hostId, owner.id);
            const alive = clients.filter(c => dawn.players[c.id].isAlive);
            const selected = wolves[1];
            await updateDoc(ref, { phaseEndTime: Date.now() + 60000 });
            const day = await read();
            await burst(size + ' seats, concurrent votes', alive, c =>
                c.service.play(day, c.id, 'vote', c === selected ? villagers[0].id : selected.id));
            await synced(room => Object.keys(room.dayVotes).length === alive.length);
            await guests[0].service.play(day, guests[0].id);
            const expected = size === 8 ? 'GAMEOVER' : 'NIGHT';
            await synced(room => room.status === expected);
            const finished = await read();
            assert.equal(finished.nightActions.history.length, 2);
            assert.equal(finished.nightActions.history[1].tally[selected.id], alive.length - 1);
            assert.equal(finished.winner, size === 8 ? 'VILLAGERS' : null);
            console.log('PASS', size, 'seats, long names, host loss, exactly one night record, Hunter reply, next status', expected);
        } finally {
            listeners.forEach(unsubscribe => unsubscribe());
            await Promise.all(clients.map(c => deleteApp(c.app)));
        }
    }
}
