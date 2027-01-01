# Private data pipeline health (V1)

After the normal admin sign-in, open `/admin/pipeline-health/index.html` (also linked from the admin home). The JSON check endpoint is `GET /api/router?route=admin/pipeline-health`; it requires the existing admin session, sets private/no-store, and accepts no custom destinations. No new secrets, KV writes, scheduled jobs, or public UI changes are required.

## What a check means

Every check uses the fixed public **production** origin, avlweather.com, even when the admin UI is staged or local. This exercises the same API payloads available to visitors. Six production requests are made in parallel, including the shared Biltmore payload once; a seventh request reads the active FEELSCORE date from the repository artifact for generation-time comparison. Requests have a timeout and failures are isolated. The server returns summarized metadata only, never observation values, raw response bodies, upstream URLs containing secrets or error text.

- Healthy: required timestamp/coverage evidence fits the configured freshness thresholds.
- Degraded: coverage, fallback, delay or provenance concern.
- Stale: source timestamp is past the freshness limit or a cached stale flag is present.
- Failed: unavailable endpoint or essential fields missing/invalid.
- Unverified: successful delivery without sufficient freshness or publication evidence.
- Expected: nighttime camera analysis is not expected; stale or unavailable cameras still flag.

Thresholds are initial operational policies in `lib/pipeline-health/service.js`, not official provider guarantees. Source times, dataset generation times and last upstream fetches are distinct. The hourly weather endpoint lacks an explicit model issuance/fetch timestamp and may silently serve last-good data. Its coverage can be validated but it stays unverified rather than claiming fresh. FEELSCORE compares generation timestamps, not every byte. Hiking checks station-level ages and retrieval modes, not job commit counts; the published artifact is a fallback, not identical to live data. Camera receipt times are not necessarily capture times. The Biltmore alert row validates fetch freshness; zero active alerts is normal. Radar gives the valid time delivered by the API, not tile rendering. River uses the older of valid stage and flow observations. Rainfall gaps are not treated as zero rainfall.

The check panel shows last healthy check and consecutive flagged checks for this page session; reloading resets these counters. The initial check starts when the page opens. Optional five-minute checks run only while the tab is visible. There is no scheduled monitoring, alert delivery or durable uptime history. A failed aggregate request leaves previous results visible under an explicit stale-results message. This dashboard does not certify website rendering, upstream vendor uptime independently, or every product on the site.

## Validate

```sh
node --test test/pipeline-health.test.js
npm test
```

Before production promotion, follow the repository deployment guard in AGENTS.md: current main with both protected fixes, complete test suite, staged verification and explicit approved promotion. Stage and test both authenticated and unauthenticated access; verify production API response fields and tune thresholds based on observed cadence. Do not promote a data-only refresh.

Future work: add explicit model run/fetch timestamps in the public hourly API; persist bounded historical probe telemetry and schedule independent checks if desired; incorporate deployment SHA and client-render smoke checks.
