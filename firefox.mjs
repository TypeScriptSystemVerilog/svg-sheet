// Headless Firefox over WebDriver BiDi, with no dependencies. test.mjs uses it.
import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const sleep = ms => new Promise(r => setTimeout(r, ms));

// Start Firefox, or return null if there is none. base is a folder Firefox can read: a snap
// Firefox reads neither /tmp nor hidden folders, so put files it must open there.
export async function launch({ width = 1000, height = 700 } = {}) {
  const bin = process.env.FIREFOX || spawnSync('sh', ['-c', 'command -v firefox'], { encoding: 'utf8' }).stdout.trim();
  if (!bin) return null;
  const snap = path.join(os.homedir(), 'snap/firefox/common');
  const base = fs.mkdtempSync(path.join(fs.existsSync(snap) ? snap : os.tmpdir(), 'svg-sheet-firefox-'));
  fs.mkdirSync(path.join(base, 'profile'));
  // Firefox asks before a page reads the clipboard; this testing pref answers yes, so the menu's
  // Paste can run headless. The prompt itself is not tested.
  fs.writeFileSync(path.join(base, 'profile', 'user.js'), 'user_pref("dom.events.testing.asyncClipboard", true);\n');
  const port = 9300 + Math.floor(Math.random() * 600);
  const proc = spawn(bin, ['--headless', '--new-instance', '--profile', path.join(base, 'profile'),
                           `--remote-debugging-port=${port}`, `--window-size=${width},${height}`], { stdio: 'ignore' });
  proc.on('error', () => {});
  let ws;
  for (let i = 0; i < 150 && !ws; i++) {
    try { ws = new WebSocket(`ws://127.0.0.1:${port}/session`); await new Promise((y, n) => { ws.onopen = y; ws.onerror = n; }); }
    catch { ws = null; await sleep(200); }
  }
  if (!ws) { try { proc.kill(); } catch {} throw new Error('Firefox did not open its WebDriver BiDi port'); }
  let id = 0;
  const pending = new Map();
  ws.onmessage = e => { const m = JSON.parse(e.data); if (m.id && pending.has(m.id)) { pending.get(m.id)(m); pending.delete(m.id); } };
  const send = (method, params = {}) => new Promise((y, n) => {
    pending.set(++id, m => m.error ? n(new Error(`${method}: ${m.message}`)) : y(m.result));
    ws.send(JSON.stringify({ id, method, params }));
  });
  await send('session.new', { capabilities: {} });
  const context = (await send('browsingContext.getTree', {})).contexts[0].context;
  const plain = x => x.type === 'object' ? Object.fromEntries(x.value.map(([k, w]) => [k, plain(w)]))
    : x.type === 'array' ? x.value.map(plain) : x.type === 'null' || x.type === 'undefined' ? null : x.value;
  return {
    base,
    goto: url => send('browsingContext.navigate', { context, url, wait: 'complete' }),
    async eval(expression) {
      const r = await send('script.evaluate', { expression, target: { context }, awaitPromise: true, serializationOptions: { maxObjectDepth: 4 } });
      if (r.type === 'exception') throw new Error(r.exceptionDetails.text);
      return plain(r.result);
    },
    pointer: steps => send('input.performActions', { context, actions: [{ type: 'pointer', id: 'mouse', parameters: { pointerType: 'mouse' }, actions: steps }] }),
    keys: steps => send('input.performActions', { context, actions: [{ type: 'key', id: 'kb', actions: steps }] }),
    viewport: (width, height) => send('browsingContext.setViewport', { context, viewport: width ? { width, height } : null }),
    wheel: (x, y, deltaY) => send('input.performActions', { context, actions: [{ type: 'wheel', id: 'wheel', actions: [{ type: 'scroll', x, y, deltaX: 0, deltaY }] }] }),
    shot: async () => Buffer.from((await send('browsingContext.captureScreenshot', { context })).data, 'base64'),
    async close() {
      try { await send('browser.close', {}); } catch {}
      ws.close();
      try { proc.kill(); } catch {}
      await sleep(1000);
      fs.rmSync(base, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}
