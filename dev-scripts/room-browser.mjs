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
const contentTypes = {
    html: 'text/html', js: 'application/javascript', css: 'text/css',
    woff: 'font/woff', woff2: 'font/woff2', svg: 'image/svg+xml', png: 'image/png',
};
const publicAssets = new Set(['/logo-small.PNG', '/village.svg', '/logo.png', '/favicon.png']);
const origin = 'http://localhost:5173';
const rooms = new Map();
const errors = [];
const browser = await chromium.launch();
const button = (page, name) => page.getByRole('button', { name, exact: true });
const checkWidth = async page => assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), page.url());
async function phone(locale, width = 360) {
    const page = await browser.newPage({ locale, viewport: { width, height: 740 }, isMobile: true, hasTouch: true });
    page.setDefaultTimeout(10000);
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', message => { if (message.type() === 'error') errors.push(message.text()); });
    // Test the share link through the clipboard path, available without an OS share sheet.
    await page.context().addInitScript(() => Object.defineProperty(navigator, 'share', { value: undefined }));
    await page.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.origin !== origin) return route.abort();
        const path = url.pathname;
        const spa = path === '/' || rules.some(rule => rule.destination === '/index.html' &&
            new RegExp('^' + rule.source.replace(/:[\w]+(\([^)]*\))?/g, (_, pattern) => pattern || '([^/]+)') + '$').test(path));
        const key = spa ? '/index.html' : path;
        const body = files.get(key);
        const contentType = contentTypes[key.split('.').pop().toLowerCase()];
        if (!body && publicAssets.has(key)) return route.fulfill({ path: 'public' + key, contentType });
        if (!body) return route.fulfill({ status: 404, body: '' });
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
console.log('360px and 320px screenshots:', output);
async function shot(page, name) {
    await checkWidth(page);
    await page.screenshot({ path: join(output, name + '.png'), fullPage: true, animations: 'disabled' });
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

async function showSavedCheck(page, en, target) {
    const checks = page.getByRole('heading', { name: en ? 'My checks' : 'Meine Prüfungen' });
    assert.equal(await checks.count(), 0);
    await button(page, en ? 'My role' : 'Meine Rolle').click();
    const dialog = page.getByRole('dialog');
    await dialog.waitFor();
    const reveal = button(page, en ? 'Reveal my role' : 'Meine Rolle aufdecken');
    if (await reveal.isVisible()) await reveal.click();
    await checks.waitFor();
    await dialog.getByText(target.name, { exact: true }).waitFor();
    await shot(page, 'seer-saved-check');
    await button(page, en ? 'Hide role and continue' : 'Rolle verbergen und weiter').click();
    await checks.waitFor({ state: 'hidden' });
}

async function joinGuest(locale, code, name, invite) {
    const page = await phone(locale);
    if (invite) {
        await page.goto(invite);
        await page.locator('#player-name').waitFor();
        assert.equal(await page.getByRole('textbox').count(), 1);
    } else {
        await page.getByRole('textbox', { name: 'Code vom Host' }).fill(code.toLowerCase());
        await button(page, 'Beitreten').click();
    }
    await page.waitForURL('**/join?code=' + code);
    await page.locator('#player-name').fill(name);
    await button(page, 'Beitreten').click();
    await page.getByRole('heading', { name: 'Du bist dabei, ' + name }).waitFor();
    await checkWidth(page);
    return page;
}

async function checkSecondaryScreens() {
    const page = await phone('en-US', 320);
    assert.ok(await page.locator('img[src="/logo-small.PNG"]').evaluate(img => img.decode().then(() => img.naturalWidth > 0)));
    await shot(page, 'home-320');
    assert.ok(await page.locator('.landing-title').evaluate(el => {
        const moon = getComputedStyle(el, '::before');
        return parseFloat(moon.width) > 0 && parseFloat(moon.right) > 0;
    }));
    await page.setViewportSize({ width: 2016, height: 1299 });
    await shot(page, 'home-wide');
    assert.ok(await page.locator('.sun').evaluate(el => {
        const disc = el.getBoundingClientRect();
        const art = document.querySelector('.village').getBoundingClientRect();
        return disc.top > 0 && disc.right < innerWidth && art.height >= innerWidth * .35 - 1;
    }));
    await page.setViewportSize({ width: 320, height: 740 });
    await page.getByText('How do we play Classic?', { exact: true }).click();
    await shot(page, 'rules');
    await page.getByRole('link', { name: 'Imprint & Privacy' }).click();
    await page.getByRole('heading', { name: 'Imprint & Privacy' }).waitFor();
    await shot(page, 'legal');
    await button(page, 'Back').click();
    const code = page.getByRole('textbox', { name: 'Code from your host' });
    await code.fill('ioab');
    assert.ok(await button(page, 'Join').isDisabled());
    await page.getByRole('alert').getByText(/excluding I and O/).waitFor();
    await code.fill('abcd');
    await code.press('Enter');
    await page.waitForURL('**/join?code=ABCD');
    await page.locator('#player-name').fill('Guest');
    await button(page, 'Join').click();
    await page.getByRole('alert').waitFor();
    await shot(page, 'join-missing');
    await page.goto(origin + '/game/ZZZZ');
    await page.getByText(/Room not found/).waitFor();
    await shot(page, 'room-missing');
    const fresh = await phone('en-US');
    await fresh.goto(origin + '/game/zZzZ');
    await fresh.getByText(/No seat found/).waitFor();
    await shot(fresh, 'unknown-seat');
    await button(fresh, 'Join Game').click();
    await fresh.getByText('ZZZZ', { exact: true }).waitFor();
    await fresh.goto(origin + '/game/IOIO');
    await fresh.getByText(/Room not found/).waitFor();
    await fresh.context().close();
    await page.context().close();
    console.log('PASS 320px landing and logo, rules, legal, code validation, missing room and unknown seat');
}

async function checkRarePhases(host, next, pages) {
    // Inject explicit edge states only after a normal game and independent redeal.
    const id = next.hostId;
    const player = next.players[id];
    const wolf = Object.values(next.players).find(p => p.id !== id);
    for (const other of Object.values(next.players)) other.role = 'VILLAGER';
    wolf.role = 'WOLF';
    player.role = 'HUNTER';
    player.isAlive = false;
    next.phaseEndTime = Date.now() + 30000;
    next.status = 'HUNTER_REVENGE';
    next.hunterDeath = { hunterId: id, targetId: null, from: 'NIGHT' };
    await host.getByText('The Hunter shoots back!').waitFor();
    await shot(host, 'hunter-turn');
    await pages[1].getByText(/Warte auf die Wahl/).waitFor();
    await shot(pages[1], 'hunter-wait');
    await button(host, wolf.name).click();
    await button(host, 'Eliminate ' + wolf.name).click();
    await host.getByRole('heading', { name: /Villagers Win/i }).waitFor();
    assert.equal(next.players[wolf.id].isAlive, false);
    assert.equal(next.winner, 'VILLAGERS');
    next.players[wolf.id].isAlive = true;
    next.phaseEndTime = Date.now() + 30000;
    next.status = 'DAY';
    next.dayCount = 2;
    next.hunterDeath = null;
    await host.getByRole('heading', { name: /Ghost Mode/ }).waitFor();
    const prediction = host.getByRole('combobox', { name: /Who will the village vote out\?/ });
    await prediction.waitFor();
    const beforeGuess = structuredClone(next);
    await prediction.selectOption(wolf.id);
    await host.reload();
    await prediction.waitFor();
    assert.equal(await prediction.inputValue(), wolf.id);
    assert.deepEqual(next, beforeGuess);
    await shot(host, 'ghost');
    await button(host, 'Leave Game').click();
    await host.getByRole('dialog').waitFor();
    await shot(host, 'leave');
    await host.keyboard.press('Escape');
    await host.getByRole('dialog').waitFor({ state: 'hidden' });
    next.phaseEndTime = Date.now() + 30000;
    next.status = 'NIGHT';
    await host.getByRole('heading', { name: 'Night', exact: true }).waitFor();
    await prediction.waitFor({ state: 'hidden' });
    console.log('PASS Hunter choice and outcome, waiting, private day-only ghost prediction and cancel leave');
}

async function checkLastDefense(host, game, pages) {
    // Seed a legal four-vote tie. The real phase code opens the defense and
    // resolves both jury submissions. No test-only transition is called.
    const [first, second, third, fourth] = Object.values(game.players);
    Object.assign(game, {
        status: 'DAY', dayCount: 1, phaseEndTime: Date.now() + 60000,
        dayVotes: { [first.id]: second.id, [second.id]: first.id, [third.id]: first.id, [fourth.id]: second.id },
    });
    await host.getByRole('heading', { name: 'Last defense', exact: true }).waitFor();
    await shot(host, 'last-defense');
    assert.deepEqual(new Set(game.nightActions.defense.finalists), new Set([first.id, second.id]));
    assert.deepEqual(game.dayVotes, {});
    assert.equal(await button(host, 'Close voting').count(), 0);
    const pros = pages[2];
    const cons = pages[3];
    await button(pros, first.name).waitFor({ timeout: 20000 });
    assert.equal(await button(host, second.name).count(), 0);
    assert.equal(await button(pros, fourth.name).count(), 0);
    await shot(pros, 'last-defense-jury');
    await button(pros, first.name).click();
    await button(pros, 'Abwählen ' + first.name).click();
    await button(cons, second.name).click();
    await button(cons, 'Abwählen ' + second.name).click();
    await host.getByRole('heading', { name: 'Night', exact: true }).waitFor({ timeout: 20000 });
    const record = game.nightActions.history.at(-1);
    assert.deepEqual(record.tally, { [first.id]: 2, [second.id]: 2 });
    assert.deepEqual(record.juryTally, { [first.id]: 1, [second.id]: 1 });
    assert.deepEqual(record.eliminated, []);
    assert.equal(game.nightActions.defense, null);
    assert.ok(Object.values(game.players).every(p => p.isAlive));
    console.log('PASS Classic Last Defense: 2-2 tie, finalists cannot vote, split jury keeps everyone');
}

async function changeLobbyMode(host, guest, mode, hostTitle, announcement) {
    await button(host, 'Change mode').click();
    await host.locator('input[type="radio"][value="' + mode + '"]').check();
    await shot(host, 'compare-lobby-' + mode);
    await button(host, 'Apply mode').click();
    await Promise.all([
        host.getByRole('heading', { name: hostTitle, exact: true }).waitFor(),
        guest.getByRole('status').getByText(announcement).waitFor(),
    ]);
}

async function runTable(mode) {
    const sprint = mode === 'SURVIVAL_SPRINT';
    const classic = mode === 'CLASSIC';
    const startsByDay = sprint || mode === 'THE_ACCUSED';
    const host = await phone('en-US');
    if (mode === 'CLASSIC') await shot(host, 'home');
    await button(host, 'Create a room').click();
    await host.getByRole('heading', { name: 'Classic', exact: true }).waitFor();
    if (!classic) {
        await button(host, 'Compare modes').click();
        assert.equal(await host.getByRole('radio').count(), 5);
        const selected = host.locator('input[type="radio"][value="' + mode + '"]');
        await selected.check();
        assert.ok(await selected.isChecked());
        if (mode === 'BLITZ_WOLF') await shot(host, 'compare-create');
        await button(host, 'Done').click();
    }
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
    let invite;
    if (classic) {
        await host.context().grantPermissions(['clipboard-read', 'clipboard-write'], { origin });
        await button(host, 'Copy code').click();
        await host.getByText('Code copied', { exact: true }).waitFor();
        assert.equal(await host.evaluate(() => navigator.clipboard.readText()), code);
        await button(host, 'Share link').click();
        await host.getByText('Link copied', { exact: true }).waitFor();
        invite = await host.evaluate(() => navigator.clipboard.readText());
        assert.equal(invite, origin + '/join?code=' + code);
        await shot(host, 'invite-link-copied');
    }
    const pages = [host];
    for (const name of ['Bea', 'Chris', 'Dani']) {
        pages.push(await joinGuest('de-DE', code, name, name === 'Bea' ? invite : undefined));
    }
    await shot(host, mode + '-lobby');
    await button(host, 'Home').click();
    await button(host, 'Rejoin Game').click();
    await button(host, 'Start Game').click();
    assert.equal(game.hostId, seat);
    assert.equal(Object.keys(game.players).length, 4);
    console.log('PASS guest join, host return and start with four seats');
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
    const phase = host.getByRole('heading', { name: startsByDay ? 'Day' : 'Night', exact: true });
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
    let seerTarget;
    if (!startsByDay) {
        await shot(host, mode + '-night');
        for (const actor of Object.values(game.players)) {
            const page = pages[names.indexOf(actor.name)];
            const target = classic && actor.role === 'WOLF' ? actor : Object.values(game.players).find(p => p.id !== actor.id);
            if (actor.role === 'SEER') seerTarget = target;
            await button(page, target.name).click();
            const confirm = page.locator('.sticky button');
            assert.ok((await confirm.innerText()).includes(target.name));
            await confirm.click();
            await page.getByText(actor.role === 'SEER'
                ? /to see your result|um das Ergebnis zu sehen/
                : /Wait for the result|Warte auf das Ergebnis/).waitFor();
        }
        if (classic) {
            assert.equal(game.nightActions.protectedOpening, true);
            assert.equal(Object.values(game.players).filter(p => p.role === 'WITCH').length, 0);
            assert.equal(Object.keys(game.nightActions.predictions).length, 2);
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
    if (classic) {
        assert.equal(living.length, 4);
        assert.equal(game.nightActions.history[0].speakerId, wolf.id);
        const seer = roster.find(p => p.role === 'SEER');
        assert.deepEqual(game.nightActions.checks[seer.id][0], { round: 1, targetId: seerTarget.id, wolf: seerTarget.role === 'WOLF' });
    }
    if (mode === 'THE_ACCUSED') assert.equal(living.length, 4);

    const speaker = pages[names.indexOf(living[0].name)];
    const opener = classic ? wolf : mode === 'THE_ACCUSED' ? game.players[game.accusedPlayerId] : undefined;
    const cue = opener ? opener.name + (speaker === host ? ' speaks first' : ' spricht zuerst') : /speaks first|spricht zuerst/;
    await speaker.getByRole('heading', { name: cue }).waitFor();
    assert.equal(await speaker.locator('button[aria-pressed]').count(), 0);
    await shot(speaker, mode + '-discussion');
    if (classic) {
        const seer = roster.find(p => p.role === 'SEER');
        const seerPage = pages[names.indexOf(seer.name)];
        await seerPage.reload();
        await showSavedCheck(seerPage, seerPage === host, seerTarget);
        console.log('PASS protected Wolf self-mark, four alive at dawn and Seer record after reload');
    }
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
    if (classic) assert.equal(game.nightActions.history.at(-1).tally[wolf.id], 3);
    await shot(host, mode + '-results');
    if (classic) {
        const gameStory = host.getByText('Game story', { exact: true });
        await gameStory.click();
        const story = host.locator('details[open]').filter({ has: gameStory });
        await story.getByText('First speaker · ' + wolf.name, { exact: true }).waitFor();
        await story.getByText('Out · ' + wolf.name, { exact: true }).waitFor();
        await story.getByText('3', { exact: true }).waitFor();
        await pages[1].getByText('Spielverlauf', { exact: true }).waitFor();
        assert.equal(await story.getByRole('heading', { name: 'My checks' }).count(), 0);
        await shot(host, 'game-story');
    }
    const guest = pages[1];
    const rematch = button(guest, 'Neue Runde anfragen');
    await rematch.click();
    await Promise.all([
        host.getByText('Up for another game · Bea', { exact: true }).waitFor(),
        guest.getByRole('button', { name: 'Anfrage zurücknehmen', pressed: true }).waitFor(),
    ]);
    const guestSeat = roster.find(p => p.name === 'Bea').id;
    assert.equal(game.nightActions.rematch[guestSeat], true);
    assert.equal(await button(guest, 'Neuen Raum erstellen').isVisible(), false);
    await shot(guest, mode + '-guest-results');
    if (classic) {
        await guest.getByText('Host fehlt?', { exact: true }).click();
        await button(guest, 'Neuen Raum erstellen').waitFor();
        await guest.getByText('Host fehlt?', { exact: true }).click();
        await button(guest, 'Anfrage zurücknehmen').click();
        await Promise.all([
            host.getByText('Up for another game · Bea', { exact: true }).waitFor({ state: 'hidden' }),
            guest.getByRole('button', { name: 'Neue Runde anfragen', pressed: false }).waitFor(),
        ]);
    }
    await replay.click();
    if (classic) {
        const archive = guest.getByText('Letztes Ergebnis ansehen', { exact: true });
        await archive.click();
        await guest.getByRole('heading', { name: /Dorf gewinnt/i }).waitFor();
        assert.equal(await button(guest, 'Neue Runde anfragen').count(), 0);
        await archive.click();
    }
    await button(host, 'Start Game').waitFor();
    for (const page of pages.slice(1)) await page.getByText(code, { exact: true }).waitFor();
    const next = rooms.get(code);
    assert.equal(next.status, 'LOBBY');
    assert.equal(next.hostId, seat);
    assert.deepEqual(Object.keys(next.players).sort(), Object.keys(game.players).sort());
    assert.ok(Object.values(next.players).every(p => p.isAlive));
    assert.deepEqual(next.dayVotes, {});
    assert.equal(next.nightActions.rematch, undefined);
    if (classic) {
        await changeLobbyMode(host, guest, 'BLITZ_WOLF', 'Blitz Wolf', /Host hat den Modus geändert · Blitz[- ]Wolf/);
        assert.equal(next.mode, 'BLITZ_WOLF');
        await changeLobbyMode(host, guest, 'CLASSIC', 'Classic', /Host hat den Modus geändert · Klassisch/);
        assert.equal(next.mode, 'CLASSIC');
        assert.equal(Object.keys(next.players).length, 4);
        await shot(host, 'same-roster-mode-change');
    }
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
    if (classic) {
        await checkLastDefense(host, next, pages);
        await checkRarePhases(host, next, pages);
    }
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
