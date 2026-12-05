// Local-only test harness. Never imported by a production route; never writes to KV.
import http from 'node:http';
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHandler } from '../lib/api-routes/white-christmas.js';
import { EMPTY_STATE } from '../lib/white-christmas/store.js';
import adminPage from '../api/admin/page.js';
let state = structuredClone(EMPTY_STATE);
const records = new Map(), images = new Map();
const store = { state: async () => structuredClone(state), record: async v => records.get(Number(v)), png: async v => images.get(Number(v)), history: async () => [...records.values()], commit: async (revision, next, record, png) => { if (state.revision !== revision) throw Object.assign(new Error('Conflict'), { status: 409 }); state = next; if (record) { records.set(record.version, record); images.set(record.version, png.toString('base64')); } } };
process.env.ADMIN_SESSION_SECRET = 'local-white-christmas-test-session';
const api = createHandler(store);
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webp': 'image/webp', '.png': 'image/png' };
http.createServer(async (req, res) => {
  res.status = code => { res.statusCode = code; return res; }; res.json = data => { res.setHeader('Content-Type', 'application/json'); res.end(JSON.stringify(data)); }; res.send = data => res.end(data);
  const url = new URL(req.url, 'http://127.0.0.1:4188'); req.query = Object.fromEntries(url.searchParams);
  try {
    if (url.pathname.startsWith('/api/white-christmas')) {
      req.query.route = url.pathname.slice(5); let body = ''; for await (const chunk of req) body += chunk; req.body = body ? JSON.parse(body) : undefined; return api(req, res);
    }
    if (url.pathname.startsWith('/admin/')) { req.query.path = url.pathname.slice(7); return adminPage(req, res); }
    const file = path.resolve('public', '.' + (url.pathname === '/' ? '/index.html' : url.pathname === '/white-christmas' ? '/white-christmas.html' : url.pathname));
    if (!file.startsWith(path.resolve('public') + path.sep)) return res.status(404).end();
    res.setHeader('Content-Type', types[path.extname(file)] || 'application/octet-stream'); res.end(await fs.readFile(file));
  } catch { res.status(404).end(); }
}).listen(4188, '127.0.0.1', () => console.log('Local isolated tracker preview: http://127.0.0.1:4188/white-christmas'));
