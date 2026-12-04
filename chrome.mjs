// Headless Chrome over the DevTools protocol, with no dependencies. sheet.mjs and test.mjs use it.
// By default Chrome gets no network at all: every request goes to a dead proxy and every host name
// fails to resolve. A page can still be given content through intercept(), which answers requests
// from memory before they reach the network.
import { spawn, execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const sleep = ms => new Promise(r => setTimeout(r, ms));

const NO_NETWORK = [
  '--proxy-server=127.0.0.1:9', '--proxy-bypass-list=<-loopback>',
  '--host-resolver-rules=MAP * ~NOTFOUND',
  '--force-webrtc-ip-handling-policy=disable_non_proxied_udp',
];
const QUIET = [
  '--no-first-run', '--no-default-browser-check', '--disable-background-networking',
  '--disable-component-update', '--disable-sync', '--disable-default-apps', '--no-pings',
  '--disable-domain-reliability', '--disable-features=Translate,OptimizationHints,MediaRouter',
];

function findChrome() {
  for (const n of [process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean)) {
    try { return execFileSync('sh', ['-c', `command -v "${n}"`]).toString().trim(); } catch {}
  }
  throw new Error('no Chrome or Chromium found (set CHROME)');
}

// Start Chrome. With network: true it may reach the network; only the sandbox test wants that.
export async function launch({ network = false } = {}) {
  const bin = findChrome();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'svg-sheet-chrome-'));
  const args = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, ...QUIET,
                ...(network ? [] : NO_NETWORK), 'about:blank'];
  const proc = spawn(bin, args, { stdio: 'ignore' });
  proc.on('error', () => {});
  let line;
  for (let i = 0; i < 150 && !line; i++) {
    try { line = fs.readFileSync(path.join(dir, 'DevToolsActivePort'), 'utf8').split('\n'); } catch { await sleep(100); }
  }
  if (!line) { proc.kill(); throw new Error(`${bin} didn't open its debugging port`); }
  const ws = new WebSocket(`ws://127.0.0.1:${line[0]}${line[1]}`);
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error('cannot connect to Chrome')); });

  let id = 0;
  const pending = new Map(), handlers = new Map();
  ws.onmessage = e => {
    const m = JSON.parse(e.data);
    if (m.id !== undefined) {
      const p = pending.get(m.id);
      if (!p) return;
      pending.delete(m.id);
      if (m.error) p.no(new Error(`${p.method}: ${m.error.message}`)); else p.ok(m.result);
    } else {
      for (const h of handlers.get(`${m.sessionId ?? ''} ${m.method}`) ?? []) h(m.params);
    }
  };
  const send = (method, params = {}, sessionId) => new Promise((ok, no) => {
    pending.set(++id, { ok, no, method });
    ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
  });
  // Listen for an event; returns a function that stops listening.
  const on = (method, fn, sessionId) => {
    const k = `${sessionId ?? ''} ${method}`;
    handlers.set(k, [...(handlers.get(k) ?? []), fn]);
    return () => handlers.set(k, handlers.get(k).filter(h => h !== fn));
  };

  return {
    send, on,
    // A new tab. intercept(url) returns {body, type, headers} to answer a request, or null to fail it.
    // Without intercept, requests go to the (absent) network.
    async newPage({ width = 1200, height = 800, intercept } = {}) {
      const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const s = (method, params) => send(method, params, sessionId);
      const blocked = [];
      await s('Page.enable');
      await s('Runtime.enable');
      await s('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
      if (intercept) {
        on('Fetch.requestPaused', async p => {
          const r = intercept(p.request.url);
          if (!r) { blocked.push(p.request.url); await s('Fetch.failRequest', { requestId: p.requestId, errorReason: 'BlockedByClient' }); return; }
          const headers = Object.entries({ 'Content-Type': r.type, ...r.headers }).map(([name, value]) => ({ name, value }));
          await s('Fetch.fulfillRequest', { requestId: p.requestId, responseCode: 200, responseHeaders: headers,
                                            body: Buffer.from(r.body).toString('base64') });
        }, sessionId);
        await s('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
      }
      const page = {
        sessionId, blocked,
        send: s,
        on: (method, fn) => on(method, fn, sessionId),
        async goto(url) {
          let off;
          const loaded = new Promise(ok => { off = on('Page.loadEventFired', ok, sessionId); }).then(() => off());
          const r = await s('Page.navigate', { url });
          if (r.errorText) throw new Error(`${url}: ${r.errorText}`);
          await loaded;
        },
        // Run an expression in the page and return its value; a rejected promise throws.
        async eval(expression) {
          const r = await s('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
          if (r.exceptionDetails) {
            throw new Error(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text);
          }
          return r.result.value;
        },
        close: () => send('Target.closeTarget', { targetId }),
      };
      return page;
    },
    async close() {
      try { await send('Browser.close'); } catch {}
      ws.close();
      try { proc.kill(); } catch {}
      await sleep(200);
      fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
    },
  };
}
