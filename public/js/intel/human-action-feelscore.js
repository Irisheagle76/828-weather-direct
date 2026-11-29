import { comfortPrecipAmount } from './precip-amount.js';
// ============================================================
// HUMAN ACTION — FEELSCORE (CLEAN + INTELLIGENCE MERGED)
// ============================================================

import { calculateComfort } from "./comfort.js?v=20260807-humid-heat";
import { assembleWithVoice } from "./synthesizer/assembleWithVoice.js?v=20261012-human-comfort-copy";
import { buildFullExplanation } from "../intel/explanations/buildFullExplanation.js";
import { calculatePeriodScoreTrend } from "./trend/scoreTrend.js";

// ============================================================
// HELPERS
// ============================================================

function avg(arr = []) {
  const valid = arr.filter(Number.isFinite);
  return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : null;
}

function getTs(h) {
  const ts = h?.timestamp ?? h?.ts ?? null;
  if (!ts) return null;
  return ts < 1e12 ? ts * 1000 : ts;
}

function cToF(value) {
  return Number.isFinite(value) ? (value * 9) / 5 + 32 : null;
}

function msToMph(value) {
  return Number.isFinite(value) ? value * 2.237 : null;
}

function buildCurrentFallbackHour(raw = {}) {
  const source =
    raw?.current ||
    raw?.tempest ||
    raw?.current_conditions ||
    null;

  if (!source) return null;

  const temperatureF =
    source.temperatureF ??
    source.temp ??
    source.temperature ??
    cToF(source.air_temperature);

  if (!Number.isFinite(temperatureF)) return null;

  const dewpointF =
    source.dewpointF ??
    source.dewPoint ??
    source.dew_point_f ??
    cToF(source.dew_point);

  const windSpeed =
    source.windSpeed ??
    source.wind ??
    source.wind_speed ??
    msToMph(source.wind_avg) ??
    0;

  const windGust =
    source.windGust ??
    source.wind_gust_mph ??
    msToMph(source.wind_gust) ??
    null;

  const precipAmount = comfortPrecipAmount(source);

  return {
    timestamp: Math.max(getTs(source) ?? 0, Date.now() + 1000),
    temperatureF,
    dewpointF,
    relativeHumidity:
      source.relativeHumidity ??
      source.relative_humidity ??
      source.humidity ??
      null,
    windSpeed,
    windGust,
    precipAmount,
    precipProbability:
      source.precipProbability ??
      source.precipitation_probability ??
      0,
    isRainingNow:
      source.isRainingNow ??
      (((source.precipRate ?? 0) > 0) || precipAmount >= 0.005)
  };
}

function buildObservationFallbackNarrative(ctx, label) {
  if (!ctx) return fallback(label);

  return {
    label,
    speaksFor: label,
    score: ctx.score,
    headline: label === "tomorrow"
      ? "Hourly forecast temporarily unavailable"
      : "Current observations backup",
    narrative: label === "tomorrow"
      ? "Using current observations as a comfort backup until the hourly forecast returns."
      : "Using current observations until the hourly forecast returns.",
    bullets: ["Current observations are available", "Hourly forecast data is temporarily unavailable"],
    emoji: resolveComfortIcon({
      score: ctx.score,
      temp: ctx.snapshot?.temp,
      dewPoint: ctx.snapshot?.dewPoint,
      wind: ctx.wind
    })
  };
}

// ============================================================
// ALIGN + SPLIT
// ============================================================

function alignHourly(hourlyRaw = [], now = Date.now()) {

  const sorted = hourlyRaw
    .map(h => ({ ...h, _ts: getTs(h) }))
    .filter(h => h._ts)
    .sort((a, b) => a._ts - b._ts);

  const startIndex = sorted.findIndex(h => h._ts >= now);
  return startIndex === -1 ? [] : sorted.slice(startIndex);
}

function splitDays(hourly, now, periodContext = null) {
  const d = new Date(now);

  const startToday = new Date(d);
  startToday.setHours(0, 0, 0, 0);

  const startTomorrow = new Date(startToday);
  startTomorrow.setDate(startTomorrow.getDate() + 1);

  const startNext = new Date(startTomorrow);
  startNext.setDate(startNext.getDate() + 1);

  const overnightEnd = new Date(startTomorrow);
  overnightEnd.setHours(8, 0, 0, 0);

  const currentPeriodEnd =
    periodContext?.key === "tonight"
      ? overnightEnd
      : startTomorrow;

  const today = [];
  const tomorrow = [];

  for (const h of hourly) {
    if (h._ts >= now && h._ts < currentPeriodEnd) today.push(h);
    if (h._ts >= startTomorrow && h._ts < startNext) tomorrow.push(h);
  }

  return { today, tomorrow };
}

function buildCurrentPeriodContext(now) {
  const hour = new Date(now).getHours();

  if (hour >= 17) {
    return {
      key: "tonight",
      label: "tonight",
      trendLead: "Later tonight",
      fallbackLabel: "tonight"
    };
  }

  if (hour >= 12) {
    return {
      key: "today",
      label: "rest of today",
      trendLead: "Through the rest of today",
      fallbackLabel: "today"
    };
  }

  return {
    key: "today",
    label: "today",
    trendLead: "Later today",
    fallbackLabel: "today"
  };
}

// ============================================================
// PRECIP + SNAPSHOT
// ============================================================

function getPrecipSignal({ precipProbability = 0, precipAmount = 0 }) {
  if (precipProbability >= 0.7) return "high";
  if (precipProbability >= 0.4) return "moderate";
  if (precipProbability >= 0.2) return "low";
  if (precipAmount >= 0.10) return "high";
  if (precipAmount >= 0.03) return "moderate";
  return "none";
}

function getPrecipType({ precipProbability = 0, precipAmount = 0, hours = [] }) {
  const maxRate = Math.max(...hours.map(h => h.precipAmount ?? 0), 0);
  const activeHours = hours.filter(h => (h.precipAmount ?? 0) > 0).length;

  if (maxRate >= 0.10) return "steady_rain";
  if (maxRate >= 0.03) return "light_rain";

  if (precipProbability >= 0.7 && activeHours >= 6) return "periods_of_rain";
  if (precipProbability >= 0.5) return "scattered_showers";
  if (precipProbability >= 0.2) return "isolated_showers";

  return "none";
}

function describeDaypart(ts) {
  if (!Number.isFinite(ts)) return "later today";

  const hour = new Date(ts).getHours();

  if (hour < 6) return "overnight";
  if (hour < 10) return "early this morning";
  if (hour < 12) return "later this morning";
  if (hour < 17) return "this afternoon";
  if (hour < 21) return "this evening";
  return "tonight";
}

function buildPrecipTiming(hours = []) {
  const wetHours = hours.filter(h => {
    const amount = h.precipAmount ?? 0;
    const probability = h.precipProbability ?? 0;
    return amount >= 0.005 || probability >= 0.25;
  });

  if (!wetHours.length) return null;

  const first = wetHours[0];
  const last = wetHours[wetHours.length - 1];

  return {
    firstTs: first._ts ?? first.timestamp ?? null,
    lastTs: last._ts ?? last.timestamp ?? null,
    starts: describeDaypart(first._ts ?? first.timestamp),
    ends: describeDaypart(last._ts ?? last.timestamp),
    activeHours: wetHours.length
  };
}

function buildSnapshot(hours = []) {
  if (!hours.length) return null;

  const first = hours[0];

  const maxProb = Math.max(...hours.map(h => h.precipProbability ?? 0), 0);
  const maxAmt = Math.max(...hours.map(h => h.precipAmount ?? 0), 0);
  const avgAmt = avg(hours.map(h => h.precipAmount ?? 0)) ?? 0;

  const snapshot = {
    temp: first.temperatureF,
    dewPoint: first.dewpointF,
    wind: first.windSpeed,
    gust: first.windGust,
    precipProbability: maxProb,
    precipAmount: maxAmt,
    precipAmountAvg: avgAmt,
    isRainingNow: (first.precipAmount ?? 0) > 0,
    precipTiming: buildPrecipTiming(hours)
  };

  snapshot.precipType = getPrecipType({
    precipProbability: snapshot.precipProbability,
    precipAmount: snapshot.precipAmount,
    hours
  });

  return snapshot;
}

// ============================================================
// 🆕 SHORT-TERM TREND
// ============================================================

function computeShortTermTrend(hours = []) {
  const [h0 = {}, h1 = {}, h2 = {}] = hours;

  const get = (v) => (Number.isFinite(v) ? v : null);

  return {
    tempTrend: (get(h2.temperatureF) ?? 0) - (get(h0.temperatureF) ?? 0),
    dewTrend:  (get(h2.dewpointF) ?? 0) - (get(h0.dewpointF) ?? 0),
    windTrend: (get(h2.windSpeed) ?? 0) - (get(h0.windSpeed) ?? 0)
  };
}

// ============================================================
// 🆕 TREND FLAVOR
// ============================================================

function applyTrendFlavor(text, shortTerm = {}, periodContext = {}) {
  if (!text) return text;

  const { tempTrend = 0, dewTrend = 0, windTrend = 0 } = shortTerm;
  const lead = periodContext?.trendLead || "Later on";

  let additions = [];

  if (tempTrend >= 2) additions.push("it warms up a little");
  if (tempTrend <= -2) additions.push("it cools down a little");

  if (dewTrend >= 2 && !/humidity|muggy|moisture/i.test(text)) additions.push("humidity edges up");
  if (dewTrend <= -2) additions.push("the air dries out");

  if (windTrend >= 3) additions.push("the breeze picks up");
  if (windTrend <= -3) additions.push("the breeze settles down");

  if (!additions.length) return text;

  const trendSentence =
    additions.length === 1
      ? `${lead}, ${additions[0]}.`
      : `${lead}, ${additions.slice(0, -1).join(", ")} and ${additions.at(-1)}.`;

  return `${text.replace(/\.$/, "")}. ${trendSentence}`;
}

// ============================================================
// INTEL
// ============================================================

function detectDominantFactor(s = {}) {
  const precipSignal = getPrecipSignal(s);
  if (precipSignal !== "none") return "rain";

  if (s.dewPoint >= 65) return "muggy";
  if (s.temp >= 85) return "heat";
  if (s.temp <= 45) return "cold";
  if (s.wind >= 12) return "wind";

  return "comfortable";
}

function buildIntel(snapshot, score, trend, windImpact, maxGust, label, shortTerm, periodContext) {
  return {
    signals: {
      temp: snapshot.temp,
      dewPoint: snapshot.dewPoint,
      wind: snapshot.wind,
      windGust: snapshot.gust,
      precipProbability: snapshot.precipProbability,
      precipAmount: snapshot.precipAmount,
      precipTiming: snapshot.precipTiming
    },
    pattern: { trend, avg: score },
    context: {
      label,
      period: periodContext?.key ?? label,
      speaksFor: periodContext?.label ?? label,
      remainingDay: label !== "tomorrow"
    },
    precipProbability: snapshot.precipProbability,
    precipAmount: snapshot.precipAmount,
    precipTiming: snapshot.precipTiming,
    dominantFactor: detectDominantFactor(snapshot),
    shortTerm
  };
}

// ============================================================
// BUILD PERIOD
// ============================================================

function buildFutureComfortOutlook(hours = [], scores = [], label = "today") {
  if (label !== "today" || hours.length !== scores.length) return null;

  const scoredHours = hours.map((hour, index) => ({
    ...hour,
    score: scores[index]
  }));
  const daytime = scoredHours.filter(hour => {
    const localHour = new Date(hour._ts ?? hour.timestamp).getHours();
    return localHour >= 10 && localHour < 20;
  });

  if (!daytime.length) return null;

  const worst = daytime.reduce((lowest, hour) =>
    hour.score < lowest.score ? hour : lowest
  );
  const currentScore = scoredHours[0]?.score;
  const maxTemp = Math.max(...daytime.map(hour => hour.temperatureF).filter(Number.isFinite));
  const maxDewPoint = Math.max(...daytime.map(hour => hour.dewpointF).filter(Number.isFinite));
  const recovery = scoredHours.find(hour =>
    (hour._ts ?? hour.timestamp) > (worst._ts ?? worst.timestamp) &&
    hour.score >= worst.score + 15
  );

  if (!Number.isFinite(currentScore) || !Number.isFinite(worst.score)) return null;

  return {
    currentScore,
    minScore: worst.score,
    minScoreTiming: describeDaypart(worst._ts ?? worst.timestamp),
    maxTemp: Number.isFinite(maxTemp) ? maxTemp : null,
    maxDewPoint: Number.isFinite(maxDewPoint) ? maxDewPoint : null,
    decline: currentScore - worst.score,
    recoveryTiming: recovery ? describeDaypart(recovery._ts ?? recovery.timestamp) : null
  };
}

function buildPeriod(hoursInput, label, periodContext = null) {
  if (!hoursInput?.length) return null;

  const hours = hoursInput.map(h => ({ ...h }));
  const snapshot = buildSnapshot(hours);

  const scores = hours
    .map(h => calculateComfort(h)?.score)
    .filter(Number.isFinite)
    .map(s => Math.round(s * 10));

  if (!scores.length) return null;

  const score = Math.round(avg(scores));
  const futureComfort = buildFutureComfortOutlook(hours, scores, label);
  // For the current-period headline, describe the hours immediately ahead.
  // Comparing "now" with the final hour near midnight can falsely claim
  // improvement when late-night cooling follows a worsening afternoon.
  const trend = calculatePeriodScoreTrend(scores, label);

  const windValues = hours.map(h => h.windSpeed ?? 0);
  const gustValues = hours.map(h => h.windGust ?? 0);

  const maxWind = Math.max(...windValues, 0);
  const maxGust = Math.max(...gustValues, 0);

  const windImpact = Math.max(...windValues, ...gustValues.map(g => g * 0.7));

  const shortTerm = computeShortTermTrend(hours.slice(0, 3));

  const intel = buildIntel(
    snapshot,
    score,
    trend,
    windImpact,
    maxGust,
    label,
    shortTerm,
    periodContext
  );

  return {
    label,
    periodContext,
    score,
    snapshot,
    trend,
    futureComfort,
    intel,
    wind: {
      maxWind,
      maxGust,
      avgWind: avg(windValues),
      breezyHours: windValues.filter(w => w >= 10).length
    }
  };
}

// ============================================================
// FINAL NARRATIVE
// ============================================================

function finalizeSentence(text = "") {
  if (!text) return "";

  const trimmed = text.trim();
  const capitalized = trimmed.charAt(0).toUpperCase() + trimmed.slice(1);

  return /[.!?]$/.test(capitalized)
    ? capitalized
    : capitalized + ".";
}

function buildBulletSentence(bullets = []) {
  if (!bullets.length) return "";

  if (bullets.length === 1) return bullets[0];
  if (bullets.length === 2) return `${bullets[0]} and ${bullets[1]}`;

  return (
    bullets.slice(0, -1).join(", ") +
    ", and " +
    bullets[bullets.length - 1]
  );
}

function describeCurrentTemperature(temp) {
  if (!Number.isFinite(temp)) return null;
  if (temp <= 50) return "temperatures are cool";
  if (temp <= 75) return "temperatures are mild";
  if (temp <= 84) return "it is already warm";
  return "it is already hot";
}

function describeCurrentHumidity(dewPoint) {
  if (!Number.isFinite(dewPoint)) return null;
  if (dewPoint < 60) return "the air is fairly comfortable";
  if (dewPoint < 67) return "humidity is noticeable";
  return "the air already feels muggy";
}

function formatTemperatureRange(temp) {
  if (!Number.isFinite(temp)) return null;
  const rounded = Math.round(temp);
  if (rounded >= 90) return "the lower 90s";
  if (rounded >= 87) return "the upper 80s";
  if (rounded >= 83) return "the mid-80s";
  if (rounded >= 80) return "the lower 80s";
  return `about ${rounded}°`;
}

function buildFutureComfortNarrative(ctx, periodContext) {
  const outlook = ctx?.futureComfort;
  const snapshot = ctx?.snapshot;
  if (!outlook || !snapshot || periodContext?.key !== "today") return null;

  const precipSignal = getPrecipSignal(snapshot);
  const meaningfulDrop = outlook.decline >= 10;
  const uncomfortableNow = outlook.currentScore <= 54;
  const uncomfortableLater = outlook.minScore <= 54;
  if ((!meaningfulDrop && !uncomfortableNow) || !uncomfortableLater || precipSignal === "moderate" || precipSignal === "high") {
    return null;
  }

  const currentConditions = [
    describeCurrentTemperature(snapshot.temp),
    describeCurrentHumidity(snapshot.dewPoint)
  ].filter(Boolean);
  const currentSentence = currentConditions.length
    ? `Right now, ${joinCurrentConditions(currentConditions)}.`
    : "Conditions are easier right now.";

  const tempRange = formatTemperatureRange(outlook.maxTemp);
  const hot = outlook.maxTemp >= 84;
  const muggy = outlook.maxDewPoint >= 67;
  let afternoonLead = "Comfort becomes more difficult this afternoon";
  if (hot && muggy) afternoonLead = "Heat and humidity become the main story this afternoon";
  else if (hot) afternoonLead = "Heat becomes the main story this afternoon";
  else if (muggy) afternoonLead = "Humidity becomes more oppressive this afternoon";
  if (uncomfortableNow) {
    afternoonLead = afternoonLead
      .replace("become the main story", "are the main story")
      .replace("becomes more difficult", "is difficult")
      .replace("becomes more oppressive", "is oppressive");
  }

  const weatherDetails = [];
  if (tempRange) weatherDetails.push(`temperatures reaching ${tempRange}`);
  if (Number.isFinite(outlook.maxDewPoint) && outlook.maxDewPoint >= 65) {
    weatherDetails.push(`dew points near ${Math.round(outlook.maxDewPoint)}°`);
  }
  const detailSentence = weatherDetails.length
    ? `${afternoonLead}, with ${joinClauses(weatherDetails)}.`
    : `${afternoonLead}.`;

  const recovery = outlook.recoveryTiming
    ? ` before improving ${outlook.recoveryTiming}`
    : "";
  const scoreSentence = uncomfortableNow
    ? `FEELSCORE is already around ${Math.round(outlook.currentScore)}, leaving extended time outside uncomfortable${recovery}.`
    : `FEELSCORE falls to around ${Math.round(outlook.minScore)}, making extended time outside uncomfortable${recovery}.`;

  return `${currentSentence} ${detailSentence} ${scoreSentence}`;
}

function joinCurrentConditions(conditions) {
  if (conditions.length === 1) return conditions[0];
  return `${conditions[0]}, while ${conditions[1]}`;
}

function joinClauses(clauses) {
  if (clauses.length === 1) return clauses[0];
  if (clauses.length === 2) return `${clauses[0]} and ${clauses[1]}`;
  return `${clauses.slice(0, -1).join(", ")}, and ${clauses.at(-1)}`;
}

function buildFinalNarrative(ctx, label, periodContext = null) {
  if (!ctx) return fallback(periodContext?.fallbackLabel ?? label);

  const narrativePeriod = periodContext?.key ?? label;

  const narrativeObj = assembleWithVoice(
    ctx.intel,
    narrativePeriod,
    mapScoreToCategory(ctx.score),
    ctx.score >= 85
  );

  const bullets = narrativeObj?.bullets || [];

  let narrative =
    narrativeObj?.notes ||
    buildBulletSentence(bullets);

  const futureComfortNarrative = buildFutureComfortNarrative(ctx, periodContext);
  if (futureComfortNarrative) narrative = futureComfortNarrative;

  // 🔥 APPLY TREND INTELLIGENCE
  if (!futureComfortNarrative) {
    narrative = applyTrendFlavor(narrative, ctx.intel?.shortTerm, periodContext);
  }

  narrative = finalizeSentence(narrative);

  return {
    label: periodContext?.fallbackLabel ?? label,
    speaksFor: periodContext?.label ?? label,
    score: ctx.score,
    headline: narrativeObj?.headline || "Conditions are steady",
    narrative,
    bullets,
    emoji: resolveComfortIcon({
      score: ctx.score,
      temp: ctx.snapshot?.temp,
      dewPoint: ctx.snapshot?.dewPoint,
      wind: ctx.wind
    })
  };
}

function normalizeCopyKey(text = "") {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

function pickDistinct(options = [], avoid = "") {
  const avoidKey = normalizeCopyKey(avoid);
  return options.find(option => normalizeCopyKey(option) !== avoidKey) || options[0] || "";
}

function describeComfortHeadline(ctx, label, avoid = "") {
  const score = ctx?.score ?? 0;
  const temp = ctx?.snapshot?.temp;
  const dew = ctx?.snapshot?.dewPoint;
  const wind = ctx?.wind?.avgWind ?? ctx?.wind?.maxWind ?? 0;
  const isTomorrow = label === "tomorrow";

  if (temp <= 48 && score >= 75) {
    return pickDistinct(
      isTomorrow
        ? ["Cool start, pleasant finish", "A crisp start, then pleasant", "Chilly early, pleasant later"]
        : ["A cool start, then pleasant", "Crisp early, pleasant later", "The cool air relaxes a bit"],
      avoid
    );
  }

  if (dew != null && dew < 52 && score >= 75) {
    return pickDistinct(
      isTomorrow
        ? ["Dry air keeps it pleasant", "Low humidity does the heavy lifting", "A clean, pleasant feel outside"]
        : ["Dry air keeps things pleasant", "Low humidity helps a lot", "A clean feel outside"],
      avoid
    );
  }

  if (wind >= 10) {
    return pickDistinct(
      isTomorrow
        ? ["A little breeze in the mix", "Pleasant, with some breeze", "Great overall, just breezy at times"]
        : ["A light breeze in the mix", "Pleasant, with a breeze", "Great overall, just a bit breezy"],
      avoid
    );
  }

  if (score >= 85) {
    return pickDistinct(
      isTomorrow
        ? ["Tomorrow looks great outside", "A great FeelScore day", "Comfort holds up well"]
        : ["A great day to be outside", "Comfort holds up well", "A great FeelScore stretch"],
      avoid
    );
  }

  return pickDistinct(
    isTomorrow
      ? ["Tomorrow looks noticeable but workable", "A noticeable setup for tomorrow", "Comfort looks steady tomorrow"]
      : ["Comfort looks steady", "A noticeable setup", "Not much fighting comfort"],
    avoid
  );
}

function diversifyNarratives(feelscore, tomorrow, todayCtx, tomorrowCtx) {
  if (!feelscore || !tomorrow) return { feelscore, tomorrow };

  let nextTomorrow = { ...tomorrow };

  if (normalizeCopyKey(feelscore.headline) === normalizeCopyKey(nextTomorrow.headline)) {
    nextTomorrow.headline = describeComfortHeadline(tomorrowCtx, "tomorrow", feelscore.headline);
  }

  if (normalizeCopyKey(feelscore.narrative) === normalizeCopyKey(nextTomorrow.narrative)) {
    const detail = describeComfortHeadline(tomorrowCtx, "tomorrow", feelscore.headline).toLowerCase();
    nextTomorrow.narrative = finalizeSentence(`Tomorrow keeps a similar feel, but the main story is ${detail}`);
  }

  const todayBulletKeys = new Set((feelscore.bullets || []).map(normalizeCopyKey));
  const filteredBullets = (nextTomorrow.bullets || []).filter(b => !todayBulletKeys.has(normalizeCopyKey(b)));
  if (filteredBullets.length) {
    nextTomorrow.bullets = filteredBullets.slice(0, 3);
  }

  return { feelscore, tomorrow: nextTomorrow };
}

// ============================================================
// ICON
// ============================================================

function resolveComfortIcon({ score, temp, dewPoint, wind = {} }) {
  const maxWind = wind.maxWind ?? 0;
  const maxGust = wind.maxGust ?? 0;
  const avgWind = wind.avgWind ?? 0;

  if (temp <= 40) return "🥶";
  if (temp <= 50) return "🧥";
  if (temp >= 90) return "🥵";
  if (temp >= 80 && dewPoint >= 65) return "😓";
  if (dewPoint >= 68) return "😫";
  if (dewPoint >= 62) return "😅";
  if (maxGust >= 25) return "💨";
  if (maxWind >= 15 || avgWind >= 12) return "🌬️";

  if (score >= 85) return "😄";
  if (score >= 70) return "🙂";
  if (score >= 55) return "😐";
  if (score >= 40) return "😕";

  return "🥵";
}

// ============================================================
// MAIN ENTRY
// ============================================================

export function buildHumanActionIntelFS(raw) {
  const currentFallbackHour = buildCurrentFallbackHour(raw);
  const rawHourly = raw?.hourly?.length
    ? raw.hourly
    : currentFallbackHour
      ? [currentFallbackHour]
      : [];

  if (!rawHourly.length) return fallbackAll();

  const now = Number.isFinite(raw?.now) ? raw.now : Date.now();

  const hourly = alignHourly(rawHourly, now);
  if (!hourly.length) return fallbackAll();

  const currentPeriod = buildCurrentPeriodContext(now);
  const { today, tomorrow } = splitDays(hourly, now, currentPeriod);

  const todayCtx = buildPeriod(today, "today", currentPeriod);
  const tomorrowCtx = buildPeriod(tomorrow, "tomorrow");
  const feelscore = buildFinalNarrative(todayCtx, "today", currentPeriod);
  const tomorrowNarrative = tomorrowCtx
    ? buildFinalNarrative(tomorrowCtx, "tomorrow")
    : buildObservationFallbackNarrative(todayCtx, "tomorrow");

  return diversifyNarratives(feelscore, tomorrowNarrative, todayCtx, tomorrowCtx);
}

// ============================================================
// MISC
// ============================================================

function mapScoreToCategory(score) {
  if (score >= 85) return "veryComfortable";
  if (score >= 70) return "comfortable";
  if (score >= 55) return "slightlyUncomfortable";
  if (score >= 40) return "uncomfortable";
  return "harsh";
}

function fallback(label) {
  return {
    label,
    score: 50,
    headline: "Conditions are steady",
    narrative: "",
    bullets: [],
    emoji: "😐"
  };
}

function fallbackAll() {
  return {
    feelscore: fallback("today"),
    tomorrow: fallback("tomorrow")
  };
}
