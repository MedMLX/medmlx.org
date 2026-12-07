import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import test from 'node:test';
import { additionalRuntimes } from '../site/models.js';
import { mcpExamples } from '../site/mcp.js';
import { medmlxExamples, releases, uvInstallCommand } from '../site/releases.js';

test('published install, download and run examples are valid shell text', () => {
  const commands = [
    uvInstallCommand, ...medmlxExamples.map(example => example.command),
    ...additionalRuntimes.map(runtime => runtime.install),
    ...mcpExamples.filter(example => example.kind !== 'json').map(example => example.command),
  ];
  for (const command of commands) {
    const result = spawnSync('/bin/sh', ['-n'], { input: command, encoding: 'utf8', timeout: 1000 });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, result.stderr);
  }
});

test('every catalog runtime has an install command for its reviewed release', () => {
  for (const runtime of additionalRuntimes) {
    const { version } = releases[runtime.distribution];
    assert.match(runtime.install, /^uv venv --python 3\.13\nsource \.venv\/bin\/activate\nuv pip install "/);
    assert.ok(runtime.install.includes(`"${runtime.distribution}>=${version}"`) || runtime.install.includes(`"${runtime.distribution}==${version}"`),
      `${runtime.distribution} install must name ${version}`);
  }
});

test('MCP tool arguments shown on the site are valid JSON', () => {
  const calls = mcpExamples.filter(example => example.kind === 'json');
  assert.ok(calls.length > 0);
  for (const { command } of calls) assert.doesNotThrow(() => JSON.parse(command), command);
});
