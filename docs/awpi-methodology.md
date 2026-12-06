# Asheville Winter Pattern Index 1.2 Experimental

This release integrates a new `/awpi.html` page, `/api/router?route=awpi/current` and authenticated `/api/router?route=awpi/refresh` into the existing site. It uses NOAA GEFS ensemble forecasts delivered by Open-Meteo and NOAA CPC observations. It is not a reproduction of the historical teleconnection regression model.

## Calculations

All scores are explicit, uncalibrated heuristics. Per member and local calendar day:

- Cold: `100 * clamp((5 - dailyMeanTemperatureC) / 10, 0, 1)`.
- Storm: `100 * clamp(dailyPrecipitationMm / 10, 0, 1)`. A local wet-weather proxy, not a diagnosed jet or storm track.
- Snow: `100 * clamp(coincidentSnowCm / 2.54, 0, 1)`. Sum modeled snowfall only for hours where the same member has temperature <=2°C and precipitation >0 mm. Never combine cold from one member/time with moisture from another.

Average member scores only when at least 10 and 80% of all listed members have complete daily fields. Scores remain null on insufficient coverage. Missing, null, physically out-of-range values and unexpected units are rejected. Daily totals allow 23–25 hours for daylight-saving transitions. Fourteen local calendar days start today, including elapsed hours on today’s date. Cards and lead windows require complete constituent scores and show their maximum daily ensemble score, not a probability of any event in the window. Peak dates include ties; confidence is the lowest confidence among tied peak dates. A zero peak has no event date. Favorable stretches are consecutive days with scores >=60 (the existing favorable category), with duration and dates displayed. Each day is averaged across members before selecting a peak; member maxima from different dates are never combined. Cached assessments are re-summarized from their saved daily scores, preserving original forecast timestamps.

Confidence is Moderate at most during days 1–5, Low when daily mean member temperature range exceeds 8°C, and Low for days 6–14. These confidence categories are heuristic, not estimated forecast reliability. One model family is not independent multi-model agreement. No calibrated snow probabilities, climate-normal anomalies, upper-air storm diagnosis, ENSO-expression score or stratospheric disruption score is claimed.

## Sources and storage

- Ensemble documentation: https://open-meteo.com/en/docs/ensemble-api
- CPC AO/NAO/PNA: https://ftp.cpc.ncep.noaa.gov/cwlinks/
- RONI ERSSTv6: https://www.cpc.ncep.noaa.gov/products/analysis_monitoring/enso/roni/
- Monthly Niño 3.4 SST anomaly: https://www.cpc.ncep.noaa.gov/data/indices/sstoi.indices

Forecast retrieval is cached for 3 hours. Climate sources are cached for 24 hours. Source timestamps and stale status remain visible. AO/NAO/PNA older than 5 days, RONI older than 100 days and Niño 3.4 older than 75 days are marked stale. RONI seasons ending after retrieval time are excluded; classification uses five consecutive seasonal values beyond ±0.5°C and is explicitly an index criterion rather than an official ENSO advisory. Recent RONI values may be revised. The historical packages use transcribed RONI v5; do not silently substitute live v6 values for reproduction.

Existing KV storage is reused for snapshots, with a 45-day expiry and one saved assessment per local day. This requires existing `KV_REST_API_URL` and `KV_REST_API_TOKEN` in the deployment environment. Local memory fallback is disclosed and cannot claim durable history. The refresh route returns a failure if persistence is not durable. Snapshot changes compare matching valid dates, requiring at least five common days. No history or trends are fabricated before snapshots accumulate.

An authenticated Vercel cron calls refresh at 10:30 UTC (5:30 a.m. EST / 6:30 a.m. EDT). `CRON_SECRET` is required. Public reads can refresh an expired cache. A failed source refresh preserves the prior assessment, its dates and calculation timestamp, explicitly labeling it stale. The ensemble response does not expose initialization time, so only retrieval time is reported. No dates are shifted to make older predictions look current.

## Recovered research and audit

Original ZIPs and extracted files are preserved outside production source. `scripts/audit-awpi-hindcast.mjs` recomputes Brier scores from the original prediction tables with matched case dates and outcomes. This is score verification, not an independent model refit or bootstrap replication. No new 2015–2024 outcome evaluation is performed for model selection.

Important corrections to the ChatGPT handoff:

1. v0.4 evaluates 2000–2024 starting winters. Although v0.5 evaluates only 2000–2014, the late period is not untouched across the research history. Independent validation needs a clearly documented unexamined period or prospective forecasts.
2. The v0.5 report describes full-period thresholds for every horizon, but its imported v0.4 code actually uses 1 inch precipitation / 0.5 inch snowfall for seven days and 2 inches / 1 inch for fourteen days. The report wording is inconsistent with the implementation.
3. `awpi_hindcast_v03.read_station_wide` discards attributes and does not reject NOAA quality-flagged observations. Preserve the historical implementation for reproduction, but do not describe it as quality-controlled.
4. Retrospective index revisions and approximate RONI availability prevent a strict vintage-real-time evaluation.
5. The v0.5 +8.47% first-week cold result concerns a different regression model and cannot validate this dashboard's heuristics. No fixed weighting is inferred from those Brier skill scores.

## Release

Run the AWPI tests and the full repository suite, check actual upstream responses, and inspect desktop/mobile behavior and missing-source states. The repository's production gate remains in force: stage from current main, include required fixes, verify the staged build, then explicitly approve promotion. Keep custom-domain auto-assignment disabled. No unrelated local experiments belong in the AWPI release.

## Homepage release — November 10, 2026

The homepage introduces AWPI with a compact winter-pattern card and a link to the complete outlook. All three indicators refer to the same date: the highest daily snow-support score, breaking ties by cold support and then earliest date. This is a highlight, not a prediction of an event. Saved assessments retain their original timestamps; missing and stale guidance are explicitly labeled. The full page retains daily scores, timing, confidence, source freshness, and experimental-method limitations.

## Version 1.2 — measured atmospheric diagnostics

The former ENSO-expression and polar-stratosphere placeholders are replaced with calculated, dated observational context. These do not modify the local ensemble support scores.

### Tropical and North American expression

NOAA CPC equatorial SOI (https://www.cpc.ncep.noaa.gov/data/indices/reqsoi.for) and central-Pacific OLR anomalies (https://www.cpc.ncep.noaa.gov/data/indices/cpolr.mth.91-20.ascii) are compared only for the same completed month as Niño 3.4. Missing sentinels and unfinished months are excluded. Positive ocean anomalies, negative equatorial SOI and negative OLR anomalies support warm-phase alignment; opposite signs support cold-phase alignment. Display thresholds are ±0.5°C SST, ±0.5 standardized SOI units and ±5 W/m² OLR. They are explicit experimental interpretation rules, not an official ENSO determination. Two atmospheric fields cannot establish the complete ENSO circulation.

A continuous seven-day PNA mean provides separate North American context (±0.5 display threshold). Positive PNA is broadly associated with warm ENSO and negative PNA with cold ENSO, but this comparison does not prove attribution or diagnose a jet-stream map. Monthly tropical and daily PNA periods are separately labeled.

### Polar vortex and vertical response

NASA's documented request service (https://acd-ext.gsfc.nasa.gov/Data_services/met/ann_data.html; https://acd-ext.gsfc.nasa.gov/Data_services/met/ann_data_help.html) supplies daily analyzed zonal-mean winds at 60°N and polar-cap temperatures over 60–90°N at 10, 50 and 100 hPa. The service uses MERRA-2 with a near-real-time GEOS supplement. Requests cover only the last 45 completed UTC dates. Column variables, hemisphere, pressure order and units are validated; malformed and physically invalid values are rejected. Kelvin is converted to Celsius for display. Seven-day changes require an exact date pair.

A negative 10-hPa wind is described as easterly; the winter reversal flag is limited to November–March. It is not a formal major-SSW classification: event separation, seasonal recovery, temperature-gradient and persistence criteria are not evaluated. Warming/weakening is flagged when seven-day 10-hPa wind change is ≤−5 m/s and temperature change ≥5°C. A concurrent lower-level response requires both 50 and 100 hPa wind changes ≤−2 m/s and temperature changes ≥2°C. These are unvalidated display thresholds, not a calibrated coupling index. Simultaneous changes do not establish downward propagation or surface causality; AO is displayed separately. No Asheville snow/cold probability follows automatically.

### Freshness and outages

Monthly atmospheric observations are cached for 24 hours and stale after 65 days; polar observations are cached for six hours and stale after three days. Old measurements retain their original dates and lose current interpretation. NASA transport errors retry once. Missing atmospheric feeds can trigger a new assessment after five minutes rather than waiting three hours. Atmospheric source results may update even if the local ensemble fails; the prior local score calculation timestamp is preserved.

The browser checks every five minutes, every 20 seconds while a refresh is pending, and retries after one minute on a failure. A button checks the current assessment without bypassing upstream cache limits. Returning to a visible tab can initiate another check. Refresh failures are stored separately from the successful calculation, returned on later reads, and subject to a five-minute retry backoff. API failure/pending responses bypass CDN caching.


### Plain-language context qualifiers

Context badges are descriptive, unvalidated communication rules, not calibrated snow probabilities or additional AWPI score weights. For AO/NAO/PNA, magnitudes below 0.5 are treated as near neutral. Negative AO/NAO and positive PNA are favorable directions for broad cold-pattern context. All three favorable (opposite) directions yield Favorable (Unfavorable); one or two with no opposition yield Slightly favorable (unfavorable); opposing signals yield Mixed. This does not diagnose local moisture, storm tracks, or snow.

No coherent stratospheric warming/weakening is Neutral — no added support; a disruption is Uncertain until local implications are established, not automatically Favorable. ENSO alignment alone is not assigned local favorability. Missing/stale inputs remain Unavailable. Trend badges describe changes across shared dates: opposing changes of at least 5 points are Mixed; otherwise snow-support changes of at least 5 points yield More/Less favorable than yesterday. Moisture or cold changes alone do not establish improved snow support. These thresholds are display conventions, not validated skill thresholds. The three-ingredient graph and underlying scores are unchanged.
