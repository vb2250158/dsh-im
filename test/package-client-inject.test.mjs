import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import test from 'node:test';
import satisfies from 'semver/functions/satisfies.js';

const root = resolve(import.meta.dirname, '..');
const manifest = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8'));

// The maintained DSH Web profile composes these client rows. The
// client loader only waits for inject names that exist as rows, so an obsolete
// name costs ordering without ordering anything, and a renamed service package
// silently loses the wait it was meant to express. Re-derive this list from the
// running Host before changing it.
const EXPECTED_CLIENT_INJECT = Object.freeze([
  '@deepseek-ai/dsh-client-connection',
  '@deepseek-ai/dsh-client-locale',
  '@deepseek-ai/dsh-client-ui-renderer',
  '@deepseek-ai/dsh-client-ui-settings',
  '@deepseek-ai/dsh-client-ui-slots',
  '@deepseek-ai/dsh-client-ui-workspace',
]);

test('client inject list names the DSH Web rows this plugin uses', () => {
  assert.deepEqual(manifest.dsh.client.inject, [...EXPECTED_CLIENT_INJECT]);
  assert.ok(!manifest.dsh.client.inject.includes('@deepseek-ai/dsh-client-runtime'));
  assert.equal(new Set(manifest.dsh.client.inject).size, manifest.dsh.client.inject.length);
  assert.equal(manifest.dsh.client.platform, 'web');
});

test('only the declared DSH releases satisfy the host requirement', () => {
  const { compatibility } = manifest.dsh;
  assert.equal(compatibility.dsh, manifest.engines.dsh);
  assert.deepEqual(compatibility.dshReleases, {
    '0.4.0-alpha.2': 'compatible',
    '0.4.0-rc.1': 'compatible',
    '0.4.1-alpha.1': 'compatible',
  });
  for (const release of Object.keys(compatibility.dshReleases)) {
    assert.ok(satisfies(release, manifest.engines.dsh), release);
  }
  for (const release of ['0.4.0-alpha.1', '0.4.0-alpha.3', '0.4.0-rc.2', '0.4.0', '0.4.1-alpha.2', '0.4.1']) {
    assert.ok(!satisfies(release, manifest.engines.dsh), release);
  }
  assert.deepEqual(compatibility.profiles, ['web']);
});

test('the update panel documents the current compatibility baseline', async () => {
  const panel = await readFile(resolve(root, 'plugin-src/client/update-panel.js'), 'utf8');
  assert.match(panel, /versions: Object\.keys\(manifest\.dsh\.compatibility\.dshReleases\)/u);
  for (const file of ['plugin-src/client/i18n.js', 'plugin-src/client/i18n-ru.js']) {
    const source = await readFile(resolve(root, file), 'utf8');
    assert.match(
      source,
      /'支持的 DSH 版本：\{versions\}。': '[^']*\{versions\}[^']*'/u,
      `${file} must translate the compatibility hint`,
    );
  }
});
