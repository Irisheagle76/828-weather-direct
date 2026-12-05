import { DESIGN_REVISION } from '../../public/js/white-christmas/presentation.js';
import { requireAdminSession } from '../adminAuth.js';
import { createStore } from '../white-christmas/store.js';
import { saveUpdate } from '../white-christmas/service.js';
import { renderPng } from '../white-christmas/image.js';

export function createHandler(store = createStore(), render = renderPng) {
  return async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    const route = String(req.query?.route || 'white-christmas');
    const admin = route === 'white-christmas/admin';
    if (!['GET', ...(admin ? ['POST'] : [])].includes(req.method)) return res.status(405).json({ error: 'Method not allowed' });
    if (admin && !requireAdminSession(req, res)) return;
    if (req.method === 'POST') {
      // JSON + a custom header blocks cross-site form submissions; never enable CORS here.
      if (!String(req.headers['content-type'] || '').startsWith('application/json') || req.headers['x-white-christmas-editor'] !== '1' || req.headers['sec-fetch-site'] === 'cross-site') return res.status(403).json({ error: 'Use the forecast editor to save updates.' });
      if (JSON.stringify(req.body || '').length > 10000) return res.status(413).json({ error: 'Update too large.' });
    }
    try {
      if (req.method === 'POST') return res.status(200).json(await saveUpdate(store, render, req.body));
      if (admin) return res.status(200).json({ ...await store.state(), history: await store.history() });
      const requested = req.query?.v;
      if (requested != null && !/^[1-9]\d{0,8}$/.test(String(requested))) return res.status(400).json({ error: 'Invalid version.' });
      const published = requested ? await store.record(requested) : (await store.state()).published;
      if (route === 'white-christmas/gauge.png') {
        if (!published) return res.status(404).json({ error: 'No outlook published.' });
        const design = req.query?.design;
        if (design && design !== DESIGN_REVISION) return res.status(400).json({ error: 'Unknown graphic design.' });
        // Keep original versioned images archival. The current design renders from
        // the same immutable forecast record without editing data or history.
        const png = !requested || design === DESIGN_REVISION
          ? (await render(published)).toString('base64')
          : await store.png(published.version);
        if (!png) throw new Error('Published image unavailable');
        if (requested) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
        res.setHeader('Content-Type', 'image/png');
        res.setHeader('X-Forecast-Version', String(published.version));
        res.setHeader('Content-Disposition', `inline; filename="828-white-christmas-${published.year}-v${published.version}.png"`);
        return res.status(200).send(Buffer.from(png, 'base64'));
      }
      if (requested && !published) return res.status(404).json({ error: 'Version not found.' });
      return res.status(200).json({ forecast: published || null, imageUrl: published ? `/api/white-christmas/gauge.png?v=${published.version}&design=${DESIGN_REVISION}` : null });
    } catch (error) {
      return res.status(error.status || 503).json({ error: error.status ? error.message : 'Forecast service temporarily unavailable. Please try again.' });
    }
  };
}
export default createHandler();
