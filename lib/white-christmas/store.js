import { kv } from '@vercel/kv';

// Preview deployments never read or write the production forecast, even with shared KV credentials.
export const namespace = () => `white-christmas:${process.env.VERCEL_ENV === 'production' ? 'production' : 'preview'}:v1`;
export const EMPTY_STATE = { revision: 0, version: 0, draft: null, published: null };
export const COMMIT_SCRIPT = `
local raw = redis.call('GET', KEYS[1])
local state = raw and cjson.decode(raw) or {revision=0, version=0}
if tonumber(state.revision) ~= tonumber(ARGV[1]) then return 0 end
redis.call('SET', KEYS[1], ARGV[2])
if ARGV[3] ~= '' then
  redis.call('HSET', KEYS[2], ARGV[3], ARGV[4])
  redis.call('HSET', KEYS[3], ARGV[3], ARGV[5])
end
return 1`;
export function createStore(client = kv, prefix = namespace()) {
  return {
    async state() { return await client.get(`${prefix}:state`) || structuredClone(EMPTY_STATE); },
    async record(version) { return client.hget(`${prefix}:history`, String(version)); },
    async png(version) { return client.hget(`${prefix}:images`, String(version)); },
    async history() {
      const records = await client.hgetall(`${prefix}:history`) || {};
      return Object.values(records).map(r => typeof r === 'string' ? JSON.parse(r) : r).sort((a, b) => b.version - a.version);
    },
    async commit(revision, state, published, png) {
      const ok = await client.eval(COMMIT_SCRIPT, [`${prefix}:state`, `${prefix}:history`, `${prefix}:images`], [revision, JSON.stringify(state), published?.version || '', published ? JSON.stringify(published) : '', png ? png.toString('base64') : '']);
      if (!ok) { const error = new Error('Another update was saved. Reload before saving again.'); error.status = 409; throw error; }
    }
  };
}
