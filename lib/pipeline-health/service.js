// Read-only probes of the real public production responses. Never forward cookies,
// credentials, user-supplied URLs, raw response payloads or upstream error text.
import { getForecastPeriod } from "../../public/js/se-feelscore-period.js";

export const PRODUCTION = "https://avlweather.com";
const MIN = 60_000;
const HOUR = 60 * MIN;
const route = (name, query = "") => `${PRODUCTION}/api/router?route=${name}${query}`;
const probes = {
  tempest: route("tempest/device"),
  biltmore: route("biltmore/current"),
  weather: route("weather", "&type=hourly&lat=35.5951&lon=-82.5515"),
  hiking: route("hiking/current"),
  feelscore: route("se-feelscore"),
  sky: route("sky/current")
};
const finite = Number.isFinite;
const list = x => Array.isArray(x) ? x : [];
const stamp = x => {
  if (typeof x === "number" && finite(x) && x > 0) return x < 1e12 ? x * 1000 : x;
  if (typeof x !== "string" || !x.trim()) return null;
  const t = Date.parse(x);
  return finite(t) ? t : null;
};
const iso = x => { const t = stamp(x); return t == null || !finite(new Date(t).getTime()) ? null : new Date(t).toISOString(); };
const age = (x, now) => { const t = stamp(x); return t == null ? null : (now - t) / MIN; };
const safeText = x => typeof x === "string" ? x.slice(0, 100) : "";
const states = ["failed", "stale", "degraded", "unknown", "healthy", "expected"];
const definitions = [
  ["tempest-home", "Tempest · North Haw Creek", "Current weather", "tempest", 5, 15, "Check station observations, hub connectivity and primary station token."],
  ["tempest-downtown", "Tempest · North Downtown", "Current weather", "tempest", 5, 15, "Check the downtown station feed and supplemental token."],
  ["weather", "Hourly forecast", "Forecasts", "weather", null, null, "Check Open-Meteo and upstream issue-time instrumentation."],
  ["biltmore-primary", "Tempest · Biltmore Village", "Biltmore Village", "biltmore", 5, 15, "Check the owned Biltmore station and credentials."],
  ["rain", "Biltmore rainfall", "Biltmore Village", "biltmore", 10, 30, "Check the raw Tempest interval feed and rainfall coverage."],
  ["river", "River stage & flow", "Biltmore Village", "biltmore", 45, 120, "Check USGS gauge 03451000 and NOAA observed fallback."],
  ["river-forecast", "NOAA river forecast", "Biltmore Village", "biltmore", 720, 1440, "Check NOAA BLTN7 forecast availability and issuance time."],
  ["alerts", "NWS active alerts", "Biltmore Village", "biltmore", 10, 30, "Check the NWS point alert request; empty alerts are valid."],
  ["radar", "Watershed radar", "Biltmore Village", "biltmore", 15, 30, "Check the NOAA radar capabilities timestamp."],
  ["hiking", "Hiking observation network", "Regional products", "hiking", 35, 65, "Inspect individual station health and artifact fallback."],
  ["feelscore", "Southeast FEELSCORE", "Regional products", "feelscore", 1440, 2160, "Compare the active dated grid with the repository artifact and scheduled refresh."],
  ["sky", "Sky camera network", "Regional products", "sky", 5, 15, "Inspect camera freshness, timestamp provenance, and image quality."]
].map(([id, name, group, probe, warnMinutes, staleMinutes, action]) => ({ id, name, group, probe, warnMinutes, staleMinutes, action }));

function result(status, detail, options = {}) {
  return { status, detail, sourceAt: iso(options.sourceAt), generatedAt: iso(options.generatedAt),
    fetchedAt: iso(options.fetchedAt), clockLabel: options.clockLabel || "Source time", facts: options.facts || [],
    children: options.children || [] };
}
function freshness(def, now, value, detail, opts = {}) {
  const minutes = age(value, now);
  const options = { ...opts, ...(opts.generatedAt != null || opts.fetchedAt != null && opts.clockLabel === "Last upstream fetch" ? {} : { sourceAt: value }) };
  if (minutes == null) return result("unknown", "Timestamp missing; freshness cannot be verified.", options);
  if (minutes < -5) return result("failed", "Timestamp is unexpectedly in the future.", options);
  if (minutes > def.staleMinutes) return result("stale", detail + " Freshness limit exceeded.", options);
  if (minutes > def.warnMinutes) return result("degraded", detail + " Running behind expected cadence.", options);
  return result("healthy", detail, options);
}
function worsen(value, status, detail) {
  if (states.indexOf(status) < states.indexOf(value.status)) value.status = status;
  value.detail += " " + detail;
  return value;
}
function component(def, now, obj, value, detail, opts = {}) {
  const options = { ...opts, fetchedAt: obj?.fetchedAt };
  if (!obj || obj.unavailable) return result("failed", "Production reports this source unavailable.", options);
  const r = freshness(def, now, value, detail, options);
  if (obj.stale) worsen(r, "stale", "Production is serving cached fallback data.");
  return r;
}
function currentStation(def, now, obs, detail) {
  if (!obs || !finite(obs.air_temperature ?? obs.temperatureF)) return result("failed", "No usable station temperature returned.");
  return freshness(def, now, obs.timestamp ?? obs.observedAt, detail);
}
function latestValid(points) {
  const times = list(points).filter(p => finite(p?.v)).map(p => stamp(p.t)).filter(finite);
  return times.length ? Math.max(...times) : null;
}
function forecastCoverage(points, now) {
  return list(points).some(p => finite(p.temperatureF) && stamp(p.timestamp) != null && Math.abs(stamp(p.timestamp) - now) <= 2 * HOUR)
    && list(points).some(p => finite(p.temperatureF) && stamp(p.timestamp) >= now + 24 * HOUR);
}
function child(name, status, at, detail) {
  return { name: safeText(name) || "Unnamed source", status, sourceAt: iso(at), detail };
}
function analyze(def, data, now, source) {
  switch (def.id) {
    case "tempest-home": {
      if (data.station_observation) return currentStation(def, now, data.station_observation, "Raw primary station observation is present.");
      if (data.current_conditions) return worsen(currentStation(def, now, data.current_conditions, "Merged current conditions only."), "degraded", "Raw primary observation unavailable; provenance not confirmed.");
      return result("failed", "No primary observation or merged conditions returned.");
    }
    case "tempest-downtown": return currentStation(def, now, data.downtown_station, "Supplemental downtown observation is present.");
    case "weather":
      if (data._fallback || !forecastCoverage(data.hourly, now)) return result("failed", "Incomplete hourly coverage or explicit fallback.", { facts: [`${list(data.hourly).length} hourly entries`] });
      return result("unknown", "Hourly coverage reaches 24 hours ahead, but model issue/fetch time is not exposed; cached fallback cannot be ruled out.", { facts: [`${list(data.hourly).length} hourly entries`] });
    case "biltmore-primary": {
      const p = data.primary;
      if (!p?.observation || !finite(p.observation.temperatureF)) return result("failed", "Biltmore station observation missing.", { fetchedAt: p?.fetchedAt });
      return component(def, now, p, p.observation.observedAt, "Biltmore temperature observation available.");
    }
    case "rain": {
      const p = data.rainfall;
      if (p?.demo) return result("failed", "Demo rainfall is not live Biltmore data.", { fetchedAt: p.fetchedAt });
      const r = component(def, now, p, p?.observedAt, "Raw interval rainfall reported.");
      if (!p?.unavailable && p) {
        if (!finite(p.rainRateInHr)) worsen(r, "failed", "Rain rate is missing.");
        const windows = [1,3,6].map(h => [h,p.rolling?.[h]]);
        const incomplete = windows.filter(([,v]) => !v || !finite(v.inches) || !finite(v.coverage) || v.coverage < .999);
        r.facts = windows.map(([h,v]) => `${h}h coverage: ${finite(v?.coverage) ? Math.round(v.coverage * 100) + "%" : "unknown"}`);
        if (incomplete.length) worsen(r, "degraded", "One or more rainfall accumulation windows are incomplete.");
      }
      return r;
    }
    case "river": {
      const p = data.river;
      const stage = latestValid(p?.stage), flow = latestValid(p?.flow);
      if (stage == null || flow == null) return result("failed", "Stage or discharge observations missing.", { fetchedAt: p?.fetchedAt });
      const r = component(def, now, p, Math.min(stage, flow), "Both stage and flow reported; age uses the older series.", { children: [
        child("Stage", freshness(def, now, stage, "").status, stage, "Latest valid sample"),
        child("Flow", freshness(def, now, flow, "").status, flow, "Latest valid sample")
      ] });
      if (p.fallback) worsen(r, "degraded", "NOAA observed fallback is active instead of USGS.");
      return r;
    }
    case "river-forecast": {
      const p = data.forecast;
      if (!list(p?.points).some(x => finite(x.v) && stamp(x.t) >= now)) return result("failed", "No remaining valid forecast points.", { sourceAt: p?.issuedTime, fetchedAt: p?.fetchedAt, clockLabel: "Issued time" });
      return component(def, now, p, p.issuedTime, "Official NOAA stage forecast available.", { clockLabel: "Issued time" });
    }
    case "alerts": {
      const p = data.alerts;
      if (!Array.isArray(p?.items)) return result("failed", "Alert list unavailable.", { fetchedAt: p?.fetchedAt, clockLabel: "Last upstream fetch" });
      return component(def, now, p, p.fetchedAt, `${p.items.length} active alert(s); age describes fetch, not alert issuance.`, { clockLabel: "Last upstream fetch" });
    }
    case "radar": return component(def, now, data.radar, data.radar?.validTime, "Production reports a radar valid time; individual rendered tile not checked.");
    case "hiking": {
      const q = data.quality;
      const stations = list(data.stations);
      if (!q || !finite(q.requestedStations) || q.requestedStations <= 0 || !stations.length) return result("failed", "Station coverage metadata missing.");
      const children = stations.map(s => {
        const a = age(s.observedAt, now);
        const maxAge = finite(s.health?.maxAgeMinutes) ? s.health.maxAgeMinutes : 45;
        const usable = s.health?.usable === true && finite(s.temperatureF);
        const state = a != null && a > maxAge ? "stale" : !usable || a == null || a < -5 ? "failed" :
          s.retrievalMode !== "live" || s.health?.status === "suspect" ? "degraded" : "healthy";
        return child(s.name || s.id, state, s.observedAt, usable ? (s.retrievalMode === "live" ? "Live station read" : "Fallback or unverified retrieval") : "Unusable or unavailable");
      });
      const healthy = children.filter(c => c.status === "healthy").length;
      const usable = children.filter(c => c.status === "healthy" || c.status === "degraded").length;
      const r = freshness(def, now, data.generatedAt, `${healthy}/${q.requestedStations} healthy live stations.`, {
        generatedAt: data.generatedAt, clockLabel: "Dataset generated", children,
        facts: [`${usable}/${q.requestedStations} usable at check time`, `${q.fallbackStations ?? "?"} reported fallbacks`]
      });
      if (!usable) worsen(r, "failed", "No usable stations.");
      else if (healthy < q.requestedStations || q.status !== "fresh") worsen(r, "degraded", "Partial, delayed or fallback coverage.");
      return r;
    }
    case "feelscore": {
      const target = getForecastPeriod(new Date(now)).forecastDate;
      const opts = { generatedAt: data.generatedAt, clockLabel: "Dataset generated",
        facts: [`Forecast date: ${target}`, `${list(data.points).length} grid points`] };
      if (data.forecastDate !== target || list(data.points).length < 1000 || data.analysis?.missingPointCount !== 0
        || data.analysis?.landPointCount !== data.points.length || data.spacingDegrees !== .25) return result("failed", "Wrong period or incomplete forecast grid.", opts);
      const r = freshness(def, now, data.generatedAt, "Current dated regional grid returned by production.", opts);
      if (!source?.ok || source.data.forecastDate !== target || !iso(source.data.generatedAt)) {
        worsen(r, "unknown", "Repository artifact comparison unavailable.");
      } else {
        const sourceAt = iso(source.data.generatedAt);
        r.sourceAt = sourceAt;
        r.facts.push("Repository generation time compared");
        if (sourceAt !== r.generatedAt) worsen(r, "degraded", "Production and repository generation times differ.");
        else r.detail += " Generation time matches the repository artifact (not a byte-for-byte comparison).";
      }
      return r;
    }
    case "sky": {
      const cameras = list(data.cameraRegistry).filter(c => c.enabled);
      const children = cameras.map(c => {
        const o = list(data.observations).find(o => o.source === c.id);
        const at = o?.timestamp;
        if (!o || o.available === false || o.quality === "offline") return child(c.name, "failed", at, "Camera unavailable");
        const timed = freshness(def, now, at, "");
        if (o.quality === "stale" || timed.status === "stale") return child(c.name, "stale", at, "Frame stale or unchanged");
        if (timed.status === "failed" || timed.status === "unknown") return child(c.name, timed.status, at, "Frame time not verifiable");
        if (o.quality === "night") return child(c.name, "expected", at, "Nighttime: visual analysis not expected");
        if (o.quality !== "good" || o.timestampBasis === "received" || !o.timestampBasis) return child(c.name, "degraded", at, o.timestampBasis === "received" || !o.timestampBasis ? "Capture time not independently established" : "Visual quality limited");
        return child(c.name, timed.status, at, "Usable camera frame");
      });
      if (!children.length) return result("failed", "No enabled cameras reported.");
      const healthy = children.filter(c => c.status === "healthy").length;
      const expected = children.filter(c => c.status === "expected").length;
      const status = children.every(c => c.status === "expected") ? "expected"
        : children.every(c => c.status === "failed" || c.status === "stale") ? "failed"
        : healthy + expected === children.length ? "healthy" : "degraded";
      const times = children.map(c => stamp(c.sourceAt)).filter(finite);
      return result(status, `${healthy}/${children.length} cameras verified fresh; ${expected} in expected nighttime mode.`, { sourceAt: times.length ? Math.min(...times) : null, children, clockLabel: "Oldest reported frame" });
    }
    default: return result("unknown", "No freshness contract.");
  }
}

async function fetchProbe(url, fetcher, timeoutMs) {
  const started = Date.now();
  let http = null;
  try {
    const response = await fetcher(url, { signal: AbortSignal.timeout(timeoutMs), redirect: "error",
      headers: { Accept: "application/json", "User-Agent": "828WeatherDirect-PipelineHealth" }, cache: "no-store" });
    http = response.status;
    if (!response.ok) return { ok: false, http, latencyMs: Date.now() - started, reason: `HTTP ${http} from endpoint` };
    const data = await response.json();
    if (!data || typeof data !== "object" || Array.isArray(data)) throw new Error("invalid payload");
    return { ok: true, http, latencyMs: Date.now() - started, data };
  } catch (err) {
    return { ok: false, http, latencyMs: Date.now() - started, reason: err?.name === "TimeoutError" || err?.name === "AbortError" ? "Endpoint timed out" : "Request failed or response was not valid JSON" };
  }
}

export async function checkPipelineHealth({ fetcher = fetch, clock = Date.now, timeoutMs = 18000 } = {}) {
  const started = clock();
  const date = getForecastPeriod(new Date(started)).forecastDate;
  const urls = { ...probes, artifact: `https://raw.githubusercontent.com/Irisheagle76/828-weather-direct/main/public/data/feelscore/${date}.json` };
  const responses = Object.fromEntries(await Promise.all(Object.entries(urls).map(async ([id,url]) => [id, await fetchProbe(url, fetcher, timeoutMs)])));
  const now = clock();
  const rows = definitions.map(def => {
    const response = responses[def.probe];
    let outcome;
    try { outcome = response.ok ? analyze(def, response.data, now, responses.artifact) : result("failed", response.reason); }
    catch { outcome = result("unknown", "Unexpected response structure; freshness cannot be verified."); }
    return { ...def, ...outcome, endpoint: probes[def.probe], checkedAt: iso(now), httpStatus: response.http, latencyMs: response.latencyMs };
  });
  return { version: 1, target: PRODUCTION, checkedAt: iso(now), durationMs: Math.max(0, now - started), rows };
}
