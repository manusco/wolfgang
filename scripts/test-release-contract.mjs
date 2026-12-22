import process from 'node:process';
import console from 'node:console';
import assert from 'node:assert/strict';
import { readFile, readdir, access } from 'node:fs/promises';
import { resolve } from 'node:path';

const localOnly = process.argv.includes('--allow-unconfigured');
const expectedProject = process.env.WOLFGANG_EXPECTED_FIREBASE_PROJECT_ID;
if (!localOnly) assert.ok(expectedProject, 'Provide the original Firebase project ID for release verification');

for (const [directory, prefix, canonical] of [
    ['dist', '/', 'https://wolfgang.23moments.com/'],
    ['dist-studio', '/play/wolfgang/', 'https://23moments.com/play/wolfgang/'],
]) {
    const root = resolve(directory);
    const html = await readFile(resolve(root, 'index.html'), 'utf8');
    const marker = html.match(/name="wolfgang-build" content="([^"]+)"/)?.[1];
    assert.ok(marker === 'release' || (localOnly && marker === 'unconfigured'), `${directory} release configuration`);
    if (expectedProject) assert.ok(html.includes(`name="wolfgang-project" content="${expectedProject}"`), `${directory} original Firebase project`);
    assert.ok(html.includes(`href="${canonical}"`), `${directory} canonical`);
    const references = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(match => match[1]);
    assert.ok(references.length >= 2);
    for (const reference of references) {
        assert.ok(reference.startsWith(prefix + 'assets/'), `${directory}: ${reference}`);
        await access(resolve(root, reference.slice(prefix.length)));
    }
    const files = await readdir(resolve(root, 'assets'));
    const css = (await Promise.all(files.filter(file => file.endsWith('.css')).map(file => readFile(resolve(root, 'assets', file), 'utf8')))).join('');
    assert.ok(!css.includes('url(/village.svg)') || prefix === '/');
    assert.ok(css.includes(`${prefix}village.svg`));
    for (const image of ['favicon.png', 'logo-small.PNG', 'village.svg']) await access(resolve(root, image));
    const rules = await readFile(resolve(root, '.htaccess'), 'utf8');
    assert.match(rules, /create\|join\|legal\|recovery\|game/);
    assert.match(rules, /!-f/);
    assert.match(rules, /!-d/);
    assert.match(rules, /no-store/);
    assert.ok(!files.some(file => /(?:^sw\.|service-worker)/.test(file)), 'No new service worker');
    console.log(`PASS ${directory}: canonical, asset prefixes, local images, scoped routes and cache rules`);
}
