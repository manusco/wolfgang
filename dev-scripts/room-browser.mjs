// node dev-scripts/room-browser.mjs (install Playwright and its Chromium binary first).
// Build the real routes and game logic with a memory-only Firestore adapter.
// No production credentials, app writes or Firebase connections are needed.
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mkdtemp, readFile } from 'node:fs/promises';
import { build } from 'vite';

const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT_PATH || 'playwright');
const rules = JSON.parse(await readFile('vercel.json', 'utf8')).rewrites;
const firestore = `
export const db = {};
export const doc = (_db, _collection, id) => id;
export const deleteField = () => null;
export const increment = n => n;
const snapshot = data => ({ data: () => data, exists: () => !!data, metadata: { fromCache: false } });
export async function runTransaction(_db, run) {
    let save;
    const result = await run({
        get: async id => snapshot(await window.readRoom(id)),
        set: (id, data) => save = { id, data, replace: true },
        update: (id, data) => save = { id, data },
    });
    if (save) await window.saveRoom(save);
    return result;
}
export function onSnapshot(id, options, receive) {
    let last, live = true;
    const refresh = async () => {
        if (!navigator.onLine || !live) return;
        const data = await window.readRoom(id);
        const key = JSON.stringify(data);
        if (live && last !== key) receive(snapshot(data));
        last = key;
    };
    refresh();
    const timer = setInterval(refresh, 150);
    return () => { live = false; clearInterval(timer); };
}
export const updateDoc = (id, data) => window.saveRoom({id, data});
`;
const bundle = await build({
    logLevel: 'error',
    build: { write: false },
    plugins: [{
        name: 'memory-only-room',
        enforce: 'pre',
        resolveId(source) {
            if (source === 'firebase/firestore' || source === './firebase') return '\0room-fixture';
        },
        load(id) { if (id === '\0room-fixture') return firestore; },
    }],
});
const files = new Map(bundle.output.map(file => ['/' + file.fileName, file.code ?? file.source]));
const origin = 'http://localhost:5173';
const rooms = new Map();
const errors = [];
const browser = await chromium.launch();
const button = (page, name) => page.getByRole('button', { name, exact: true });
const checkWidth = async page => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), page.url());
async function phone(locale) {
    const page = await browser.newPage({ locale, viewport: { width: 360, height: 740 }, isMobile: true, hasTouch: true });
    page.setDefaultTimeout(10000);
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        const path = url.pathname;
        const spa = path === '/' || rules.some(rule => rule.destination === '/index.html' &&
            new RegExp('^' + rule.source.replace(':room', '') + '$').test(path));
        const key = spa ? '/index.html' : path;
        const body = files.get(key);
        if (!body && ['/logo.png', '/favicon.png'].includes(key)) return route.fulfill({ path: 'public' + key });
        if (!body) return route.fulfill({ status: 404, body: '' });
        const contentType = { html: 'text/html', js: 'application/javascript', css: 'text/css', woff2: 'font/woff2' }[key.split('.').pop()];
        await route.fulfill({ body: typeof body === 'string' ? body : Buffer.from(body), contentType });
    });
    await page.exposeFunction('readRoom', id => rooms.get(id) || null);
    await page.exposeFunction('saveRoom', ({ id, data, replace }) => {
        if (replace) return void rooms.set(id, data);
        const game = rooms.get(id);
        for (const [path, value] of Object.entries(data)) {
            const keys = path.split('.');
            const key = keys.pop();
            const parent = keys.reduce((obj, field) => obj[field] ??= {}, game);
            parent[key] = value;
        }
    });
    await page.goto(origin);
    await checkWidth(page);
    return page;
}

const output = await mkdtemp(join(process.env.WOLFGANG_SCREENSHOT_DIR || tmpdir(), 'wolfgang-'));
console.log('360px screenshots:', output);
async function shot(page, name) {
    await checkWidth(page);
    await page.screenshot({ path: join(output, name + '.png'), fullPage: true });
}

async function revealRole(page, en, name) {
    await button(page, en ? 'See my role' : 'Meine Rolle ansehen').click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    const reveal = button(page, en ? 'Reveal my role' : 'Meine Rolle aufdecken');
    if (await reveal.isVisible()) await reveal.click();
    await dialog.locator('h3').waitFor();
    if (name) await shot(page, name);
    await button(page, en ? 'Hide role and continue' : 'Rolle verbergen und weiter').click();
}

async function checkSecondaryScreens() {
    const page = await phone('en-US');
    await button(page, 'How do we play Classic?').click();
    await shot(page, 'rules');
    await page.getByRole('link', { name: 'Imprint & Privacy' }).click();
    await page.getByRole('heading', { name: 'Imprint & Privacy' }).waitFor();
    await shot(page, 'legal');
    await button(page, 'Back').click();
    await button(page, 'Enter room code').click();
    await page.getByRole('textbox').first().fill('ABCD');
    await page.getByRole('textbox').last().fill('Guest');
    await button(page, 'Join').click();
    await page.getByRole('alert').waitFor();
    await shot(page, 'join-missing');
    await page.goto(origin + '/game/ZZZZ');
    await page.getByText(/Room not found/).waitFor();
    await shot(page, 'room-missing');
    const fresh = await phone('en-US');
    await fresh.goto(origin + '/game/ZZZZ');
    await fresh.getByText(/No seat found/).waitFor();
    await shot(fresh, 'unknown-seat');
    await fresh.context().close();
    await page.context().close();
    console.log('PASS rules, legal, missing room and unknown seat');
}

async function checkRarePhases(host, next, pages) {
    // Inject explicit edge states only after a normal game and independent redeal.
    const id = next.hostId;
    const player = next.players[id];
    player.role = 'HUNTER';
    player.isAlive = false;
    next.phaseEndTime = Date.now() + 30000;
    next.status = 'HUNTER_REVENGE';
    next.hunterDeath = { hunterId: id, targetId: null, from: 'NIGHT' };
    await host.getByText('The Hunter shoots back!').waitFor();
    await shot(host, 'hunter-turn');
    await pages[1].getByText(/Warte auf die Wahl/).waitFor();
    await shot(pages[1], 'hunter-wait');
    next.status = 'DAY';
    next.dayCount = 1;
    next.hunterDeath = null;
    await host.getByRole('heading', { name: /Ghost Mode/ }).waitFor();
    await shot(host, 'ghost');
    await button(host, 'Leave Game').click();
    await host.getByRole('dialog').waitFor();
    await shot(host, 'leave');
    await host.keyboard.press('Escape');
    await host.getByRole('dialog').waitFor({ state: 'hidden' });
    console.log('PASS Hunter, waiting, ghost and cancel leave');
}

async function runTable(mode) {
    const sprint = mode === 'SURVIVAL_SPRINT';
    const host = await phone('en-US');
    if (mode === 'CLASSIC') await shot(host, 'home');
    await button(host, 'Create a room').click();
    await host.getByRole('combobox').selectOption(mode);
    await host.getByRole('textbox').fill('Alex');
    await shot(host, mode + '-create');
    await button(host, 'Open Lobby').click();
    await host.waitForURL('**/game/*');
    const code = host.url().split('/').pop();
    const game = rooms.get(code);
    const seat = game.hostId;
    await host.reload();
    await button(host, 'Start Game').waitFor();
    assert.ok(await button(host, 'Start Game').isDisabled());
    await checkWidth(host);
    console.log('PASS host creation, mobile width and hard reload');
    const pages = [host];
    for (const name of ['Bea', 'Chris', 'Dani']) {
        const guest = await phone('de-DE');
        pages.push(guest);
        await button(guest, 'Code eingeben').click();
        await guest.getByRole('textbox').nth(0).fill(code.toLowerCase());
        await guest.getByRole('textbox').nth(1).fill(name);
        await button(guest, 'Beitreten').click();
        await guest.getByText(name, { exact: true }).waitFor();
        await checkWidth(guest);
    }
    await shot(host, mode + '-lobby');
    await button(host, 'Home').click();
    await button(host, 'Rejoin Game').click();
    await button(host, 'Start Game').click();
    assert.equal(game.hostId, seat);
    assert.equal(Object.keys(game.players).length, 4);
    console.log('PASS German guest join, host return and start with four seats');
    await host.getByRole('progressbar').waitFor();
    await shot(host, mode + '-setup');
    for (const page of pages) {
        const en = page === host;
        if (!sprint) await revealRole(page, en, en ? mode + '-role' : undefined);
        else assert.equal(await page.getByRole('dialog').count(), 0);
        await button(page, en ? 'I’m ready' : 'Ich bin bereit').click();
        if (en) {
            await host.getByText(/Option to start without everyone in/).waitFor();
            await shot(host, mode + '-waiting');
        }
    }
    const phase = host.getByRole('heading', { name: sprint ? 'Day' : 'Night', exact: true });
    await phase.waitFor();
    assert.equal(game.mode, mode);
    assert.equal(Object.keys(game.nightActions.ready).length, 4);
    const previousDeal = game.nightActions.readySince;
    await host.context().setOffline(true);
    await host.getByText(/Connection interrupted/).waitFor();
    if (mode === 'CLASSIC') await shot(host, 'host-offline');
    await host.context().setOffline(false);
    await phase.waitFor();
    await host.reload();
    await phase.waitFor();
    assert.equal(Object.keys(game.players).length, 4);
    assert.equal(game.hostId, seat);
    console.log('PASS role privacy, readiness, host offline/online and active-game reload');
    const names = ['Alex', 'Bea', 'Chris', 'Dani'];
    assert.equal(new Set(Object.values(game.players).map(p => p.avatar)).size, 4);
    if (!sprint) {
        await shot(host, mode + '-night');
        for (const actor of Object.values(game.players)) {
            const page = pages[names.indexOf(actor.name)];
            const target = Object.values(game.players).find(p => p.id !== actor.id);
            if (actor.role === 'WITCH') {
                await page.getByRole('button', { name: /^(Protect the village tonight|Dorf heute Nacht schützen)$/ }).click();
            } else {
                await page.locator('button[aria-pressed]').filter({ hasText: target.name }).click();
            }
            const confirm = page.locator('.sticky button');
            if (actor.role !== 'WITCH') assert.ok((await confirm.innerText()).includes(target.name));
            await confirm.click();
            await page.getByText(/Wait for the result|Warte auf das Ergebnis/).waitFor();
        }
        if (mode === 'CLASSIC') {
            assert.ok(game.nightActions.seerCheck);
            assert.ok(game.nightActions.witchSaved);
            assert.equal(Object.keys(game.nightActions.predictions).length, 1);
        }
        console.log('PASS private night choices and saved receipts');
        const end = button(host, 'End night');
        await host.getByText('Host options', { exact: true }).click();
        await end.first().click();
        await host.getByRole('heading', { name: 'End night' }).waitFor();
        await end.last().click();
    }
    await host.getByRole('heading', { name: 'Day', exact: true }).waitFor();
    const roster = Object.values(game.players);
    const wolf = roster.find(p => p.role === 'WOLF');
    const living = roster.filter(p => p.isAlive);

    const speaker = pages[names.indexOf(living[0].name)];
    await speaker.getByRole('heading', { name: /speaks first|spricht zuerst/ }).waitFor();
    assert.equal(await speaker.locator('button[aria-pressed]').count(), 0);
    await shot(speaker, mode + '-discussion');
    for (const voter of living) {
        const page = pages[names.indexOf(voter.name)];
        const target = voter === wolf ? living.find(p => p !== wolf) : wolf;
        const choice = page.locator('button[aria-pressed]').filter({ hasText: target.name });
        await choice.waitFor({ timeout: 18000 });
        if (voter === living[0]) await shot(page, mode + '-ballot');
        await choice.click();
        await button(page, (page === host ? 'Vote out ' : 'Abwählen ') + target.name).click();
        await page.getByRole('heading', { name: page === host ? 'Vote recorded' : 'Stimme abgegeben' }).waitFor();
    }
    const replay = button(host, 'Bring everyone back to the lobby');
    await replay.waitFor();
    for (const page of pages) {
        await page.getByRole('heading', { name: page === host ? /Villagers Win/i : /Dorf gewinnt/i }).waitFor();
        await checkWidth(page);
    }
    assert.equal(game.winner, 'VILLAGERS');
    await shot(host, mode + '-results');
    await pages[1].getByRole('button', { name: /neuen Raum erstellen/i }).waitFor();
    await shot(pages[1], mode + '-guest-results');
    await replay.click();
    await button(host, 'Start Game').waitFor();
    for (const page of pages.slice(1)) await page.getByText(code, { exact: true }).waitFor();
    const next = rooms.get(code);
    assert.equal(next.status, 'LOBBY');
    assert.equal(next.hostId, seat);
    assert.deepEqual(Object.keys(next.players).sort(), Object.keys(game.players).sort());
    assert.ok(Object.values(next.players).every(p => p.isAlive));
    assert.deepEqual(next.dayVotes, {});
    await button(host, 'Start Game').click();
    await host.getByRole('progressbar').waitFor();
    assert.ok(next.nightActions.readySince > previousDeal);
    assert.deepEqual(next.nightActions.ready, {});
    if (sprint) {
        await button(host, 'I’m ready').waitFor();
        assert.equal(await button(host, 'See my role').count(), 0);
    } else {
        assert.equal(await button(host, 'I’m ready').count(), 0);
        await revealRole(host, true, mode + '-redeal');
        await button(host, 'I’m ready').waitFor();
    }
    if (mode === 'CLASSIC') await checkRarePhases(host, next, pages);
    assert.deepEqual(errors, []);
    console.log('PASS', mode, 'day votes, shared result, replay, roster retention, fresh deal');
    await Promise.all(pages.map(page => page.context().close()));
}

try {
    await checkSecondaryScreens();
    const modes = process.argv.slice(2);
    for (const mode of modes.length ? modes : ['CLASSIC', 'BLITZ_WOLF', 'ONE_SHOT_SEER', 'THE_ACCUSED', 'SURVIVAL_SPRINT']) {
        console.log('Testing', mode);
        await runTable(mode);
    }
} finally {
    await browser.close();
}
