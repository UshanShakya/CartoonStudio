import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

// The server is imported against a throwaway workspace and a fake CLI, so no
// real Codex request, user project or running dashboard is touched.
test('generation passes the exact prompt to Codex and keeps the response open', async () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cartoon-generation-'));
  const bin = path.join(root, 'bin');
  fs.mkdirSync(bin);
  const capture = path.join(root, 'received.txt');
  fs.writeFileSync(path.join(bin, 'codex'), `#!/bin/sh\n[ "$1" = "exec" ] && [ "$2" = "--sandbox" ] || exit 9\nif [ "$4" = "--output-schema" ]; then\n  [ "$3" = "read-only" ] && [ "$6" = "--output-last-message" ] && [ "$8" = "-" ] || exit 9\n  cat > '${capture}'\n  printf '%s' '{"caption":"New caption","hashtags":"#new"}' > "$7"\nelse\n  [ "$3" = "workspace-write" ] && [ "$4" = "-" ] || exit 9\n  cat > '${capture}'\nfi\nsleep 0.2\nprintf 'fake generation finished\\n'\n`, { mode: 0o755 });
  const originalCwd = process.cwd();
  const originalPath = process.env.PATH;
  process.chdir(root);
  process.env.PATH = `${bin}${path.delimiter}${originalPath}`;
  const { server } = await import(pathToFileURL(path.join(originalCwd, 'scripts/studio-api.mjs')));
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  try {
    const address = server.address();
    const url = `http://127.0.0.1:${address.port}/api/agent/generate/demo`;
    const prompt = 'Make "a pirate\'s wish"; $(do not run)\nLine two.';
    const response = await fetch(url, { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({prompt}) });
    const events = await response.text();
    assert.equal(response.status, 200);
    assert.match(events, /fake generation finished/);
    assert.match(events, /"phase":"done"/);
    assert.equal(fs.readFileSync(capture, 'utf8'), prompt);
    const socialResponse = await fetch(url, { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({prompt:'Suggest social copy', mode:'social'}) });
    const socialEvents = await socialResponse.text();
    assert.match(socialEvents, /"phase":"social","caption":"New caption","hashtags":"#new"/);
    assert.match(socialEvents, /"phase":"done"/);
    assert.equal(fs.existsSync(path.join(root, 'projects.json')), false);
    const invalid = await fetch(url, { method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({prompt:''}) });
    assert.equal(invalid.status, 400);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    process.chdir(originalCwd);
    process.env.PATH = originalPath;
  }
});
