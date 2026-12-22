import { URL } from 'node:url';
import process from 'node:process';
import console from 'node:console';
import assert from 'node:assert/strict';
import { readFile, readdir, access, lstat } from 'node:fs/promises';
import { resolve } from 'node:path';

const args = process.argv.slice(2);
const planning = args[0] === '--plan-studio';
const base = args[1];
if (planning) {
    assert.ok(args.length === 2 && /^(?:\/[A-Za-z0-9_][A-Za-z0-9_-]*(?:\.[A-Za-z0-9_-]+)*)+\/?$/.test(base),
        'Provide exactly one confirmed absolute non-root FTP base');
} else {
    assert.ok(!args.length || (args.length === 1 && args[0] === '--allow-unconfigured'));
}
const localOnly = args[0] === '--allow-unconfigured';

async function studioFiles(root) {
    const fixed = ['.htaccess', 'crest.svg', 'favicon.png', 'logo-small.PNG', 'logo.png',
        'village.svg', 'wolfgang-logo-clean.png', 'wolfgang-logo.png', 'wolfgang.jpg', 'index.html'];
    assert.ok((await lstat(root)).isDirectory());
    assert.deepEqual((await readdir(root)).sort(), [...fixed, 'assets'].sort());
    const assets = resolve(root, 'assets');
    assert.ok((await lstat(assets)).isDirectory());
    const names = (await readdir(assets)).sort();
    for (const name of names) {
        assert.match(name, /^(?:(?:Game|Lobby|index)-[\w-]{8}\.js|index-[\w-]{8}\.css|(?:cinzel|inter)-latin(?:-ext)?-\d{3}-normal-[\w-]{8}\.woff2?)$/);
    }
    for (const prefix of ['Game-', 'Lobby-', 'cinzel-', 'inter-']) assert.ok(names.some(name => name.startsWith(prefix)));
    const files = [...names.map(name => 'assets/' + name), ...fixed];
    for (const file of files) {
        const info = await lstat(resolve(root, file));
        assert.ok(info.isFile() && info.nlink === 1 && info.size > 0, 'Invalid release file: ' + file);
    }
    assert.deepEqual(await readFile(resolve(root, '.htaccess')), await readFile(new URL('../public/.htaccess', import.meta.url)));
    return files;
}

const expectedProject = process.env.WOLFGANG_EXPECTED_FIREBASE_PROJECT_ID;
if (!localOnly) assert.ok(expectedProject, 'Provide the original Firebase project ID for release verification');

for (const [directory, prefix, canonical] of [
    ['dist', '/', 'https://wolfgang.23moments.com/'],
    ['dist-studio', '/play/wolfgang/', 'https://23moments.com/play/wolfgang/'],
]) {
    if (planning && directory !== 'dist-studio') continue;
    const root = resolve(directory);
    const manifest = planning ? await studioFiles(root) : null;
    const html = await readFile(resolve(root, 'index.html'), 'utf8');
    if (planning) {
        assert.match(expectedProject, /^(?!demo-)[a-z][a-z0-9-]*[a-z0-9]$/);
        assert.equal(html.match(/name="wolfgang-(?:build|project)"/g)?.length, 2);
        assert.ok(html.includes('rel="canonical" href="' + canonical + '"'));
    }
    const marker = html.match(/name="wolfgang-build" content="([^"]+)"/)?.[1];
    assert.ok(marker === 'release' || (localOnly && marker === 'unconfigured'), `${directory} release configuration`);
    if (expectedProject) assert.ok(html.includes(`name="wolfgang-project" content="${expectedProject}"`), `${directory} original Firebase project`);
    assert.ok(html.includes(`href="${canonical}"`), `${directory} canonical`);
    const references = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map(match => match[1]);
    assert.ok(references.length >= 2);
    for (const reference of references) {
        assert.ok(reference.startsWith(prefix + 'assets/'), `${directory}: ${reference}`);
        if (manifest) assert.ok(manifest.includes(reference.slice(prefix.length)));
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
    if (manifest) {
        for (const ext of ['.js', '.css']) assert.ok(references.some(ref => ref.endsWith(ext)));
        const target = base.replace(/\/$/, '') + '/';
        console.log(JSON.stringify(manifest.map(file => ({ source: directory + '/' + file, target: target + file })), null, 2));
        continue;
    }
    console.log(`PASS ${directory}: canonical, asset prefixes, local images, scoped routes and cache rules`);
}
