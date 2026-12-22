import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import process from 'node:process';
import { test } from 'node:test';

const script = resolve('scripts/test-release-contract.mjs');
const base = '/fixture/private-app/';
const project = 'offline-fixture';

test('nested plan is offline, bounded and release-only', async t => {
    const cwd = await mkdtemp(join(tmpdir(), 'wolfgang-plan-'));
    t.after(() => rm(cwd, { recursive: true, force: true }));
    const root = join(cwd, 'dist-studio');
    const build = spawnSync(process.execPath, ['node_modules/vite/bin/vite.js', 'build', '--outDir', root], {
        encoding: 'utf8',
        env: {
            PATH: process.env.PATH, WOLFGANG_BASE_PATH: '/play/wolfgang/',
            VITE_FIREBASE_PROJECT_ID: project, WOLFGANG_EXPECTED_FIREBASE_PROJECT_ID: project,
            VITE_FIREBASE_API_KEY: 'fixture', VITE_FIREBASE_APP_ID: 'fixture',
        },
    });
    assert.equal(build.status, 0, build.stderr);
    const index = join(root, 'index.html');
    const html = await readFile(index, 'utf8');
    const run = (...args) => spawnSync(process.execPath, [script, '--plan-studio', ...args], {
        cwd, encoding: 'utf8', env: { WOLFGANG_EXPECTED_FIREBASE_PROJECT_ID: project },
    });
    const reject = (...args) => {
        const result = run(...args);
        assert.notEqual(result.status, 0);
        assert.equal(result.stdout, '');
    };
    const result = run(base);
    assert.equal(result.status, 0, result.stderr);
    const files = JSON.parse(result.stdout);
    assert.equal(files.at(-1).target, base + 'index.html');
    assert.ok(files.some(file => file.target === base + '.htaccess'));
    assert.ok(files.every(file => file.target === base + file.source.slice('dist-studio/'.length)));
    reject();
    for (const bad of ['/', '', 'relative', '/a//b', '/../escape', '/a%2fb', '/a\n']) reject(bad);
    reject(base, '/second');
    reject(base, '--allow-unconfigured');
    for (const bad of ['emulator', 'unconfigured', 'other-project', 'other-base']) {
        await writeFile(index, bad === 'other-project' ? html.replace(project, bad)
            : bad === 'other-base' ? html.replace('/play/wolfgang/', '/play/other/') : html.replace('content="release"', 'content="' + bad + '"'));
        reject(base);
    }
    await writeFile(index, html);
    for (const name of ['extra.php', 'assets/other.js']) {
        await writeFile(join(root, name), 'unexpected');
        reject(base);
        await rm(join(root, name));
    }
    await rm(index);
    await symlink('../outside', index);
    reject(base);
});
