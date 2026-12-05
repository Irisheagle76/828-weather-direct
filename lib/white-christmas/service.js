import { validateForecast } from '../../public/js/white-christmas/model.js';
export async function saveUpdate(store, render, input, now = () => new Date().toISOString()) {
  if (!['draft', 'publish'].includes(input?.action)) throw Object.assign(new Error('Choose draft or publish.'), { status: 400 });
  let forecast;
  try { forecast = validateForecast(input.forecast); } catch (error) { error.status = 400; throw error; }
  const state = await store.state();
  if (!Number.isInteger(input.revision) || input.revision !== state.revision) throw Object.assign(new Error('Another update was saved. Reload before saving again.'), { status: 409 });
  const next = { ...state, revision: state.revision + 1, draft: forecast };
  let published, png;
  if (input.action === 'publish') {
    published = { ...forecast, publishedAt: now(), version: state.version + 1 };
    // Render first; a renderer failure leaves every public value untouched.
    png = await render(published);
    next.version = published.version;
    next.published = published;
  }
  await store.commit(state.revision, next, published, png);
  return next;
}
