# Microscope + Terrain: balanced-network implementation and release plan
**Development handoff — 2026-12-29. Target: approximately 32 dependable, complementary analysis locations (30–35 acceptable), not 32 dots filled regardless of merit.**

## Release candidate: 26 configured; 23 eligible for analysis

Retain the existing 20 configured locations and the four audited draft CWOP additions from [the initial audit](cwop-expansion-2026-12-29.md). Add two further sources in this branch:

| Source | Station | Elevation | Decision |
| --- | --- | ---: | --- |
| CWOP FW2588 | Candler West | 2,218 ft | Add; western near-metro context; verify archived WU co-location before any reactivation. |
| CWOP GW7083 | Fairview | 2,591 ft | Add; eastern near-metro context; siting unverified. |
| CWOP FW8293 | Crooked Creek | Disputed | Monitor only. Exclude from all analyses pending site verification. |
| CWOP GW6926 | Clyde North | 2,866 ft | Add; northwestern mountain location. |
| CWOP EW0871 | Fletcher South | 2,201 ft | Add as the preferred Fletcher analysis source. All four audited fields present in 144/144 hourly bins; max temperature gap 0.33 h. [History](https://weather.gladstonefamily.net/site/E0871). |
| ECONet MITC | Mount Mitchell | 6,215 ft | Add; northeast high-peak reference using the existing ECONet adapter and the same metadata already present in the Hiking observation registry. [NC State station metadata](https://api.climate.ncsu.edu/locations?id=MITC). About 19.4 mi from central Asheville. Verify live output before release. |

A 26-station configured network is not a claim that all 26 are currently reporting. Only 23 are eligible for analysis; each report still requires current freshness and basic QC.
- **FW8293 Crooked Creek:** Owner approved monitor-only status on December 29. The original 5,456 ft conflicts with [USGS ground elevation](https://epqs.nationalmap.gov/v1/json?x=-82.1865&y=35.57433&units=Feet&wkid=4326&includeDate=false) of 1,474 ft at the registered coordinates. Keep elevation null and retain timestamped reports. Verify physical location and elevation before reconsidering eligibility.
- **EW2279 Leicester Southwest:** monitor only. Temperature coverage 72.92%, 5.43 h maximum gap; retain raw timestamped observations in Terrain but exclude from all temperature analyses, comparisons and pressure-reference calculation until requalified.
- **FW8612 Fletcher:** monitor only. 98.61% coverage but 2.98 h maximum gap; EW0871 is preferred after confirming its live data, distinct identity and siting. Keep the old site visible rather than delete it; reconsider if the better source fails or they prove meteorologically complementary.
- **FW3054 Enka:** retain temperature/dew point/pressure; wind coverage only 54.17%, maximum wind gap 17.5 h. Missing or implausible wind/dew point must not become zero or enter metric extrema. Check live field reliability before interpreting wind comparisons.
- Keep the original source adapter, half-hour collection cadence and distributed CWOP cooldown. 14 CWOP calls including three monitors, under FindU's documented 20-call limit. Do not activate archived Weather Underground feeds or expose provider credentials.
- Burnsville remains an existing outer reference beyond the 25-mile CWOP search radius. Keep it; any additional outer sites require distinct meteorological value.

### Balance of the 23 analysis-eligible locations (configuration, not live counts)

| Geographic grouping | Current draft | Target with eight validated gap-fillers |
| --- | ---: | ---: |
| Asheville core | 5 | 5 |
| Metro (KAVL) | 1 | 1 |
| North corridor | 3 | 7 |
| East corridor | 4 | 6 |
| South corridor | 3 | 5 |
| West corridor | 7 | 7 |
| **Total** | **23** | **31** |

| Elevation band | Current draft eligible | Planning implication |
| --- | ---: | --- |
| Below 2,200 ft | 7 | Preserve genuine drainage/valley references. |
| 2,200–2,999 ft | 12 | Already well represented; add only for a geographic gap. |
| 3,000–3,999 ft | 1 | Largest vertical gap: target three or more upper-slope sites. |
| 4,000–4,999 ft | 1 | Find a northern/western high reference distinct from Bearwallow. |
| 5,000+ ft | 2 | Frying Pan, Mount Mitchell; verify high-site exposure and telemetry. |

Elevation bands describe altitude, **not terrain position**. An enclosed 2,700 ft valley is not equivalent to a wind-exposed 2,700 ft ridge. Check DEM-derived relative relief (for example, site height versus medians at 0.5, 2 and 5 km), local slope, aspect, drainage setting, shielding and sensor exposure. Retain reported elevation, confidence and provenance. Only use valley/ridge/summit labels when evidence supports them.

## Eight targeted gap-fillers — do not enable without validation

| Priority | Corridor / target zone | Meteorological purpose | Source status / next step |
| --- | --- | --- | --- |
| 1 | North — Marshall / 7 Mile Ridge area | Northwestern coverage and lower-elevation contrast; verify actual terrain setting. | Identified RAWS MAHN7, official NWS HADS and NC State CLOUDS metadata, 2,146 ft, 35.803,-82.6504, ~15.4 mi. HADS indicates hourly temperature/wind/RH telemetry; recent RAWS network disruption is documented. Verify feed, fields and cadence; do not assume existing NWS latest-observation endpoint supports it. [CLOUDS](https://api.climate.ncsu.edu/locations?id=MAHN7) / [HADS](https://hadsqa.ncep.noaa.gov/cgi-bin/hads/interactiveDisplays/displayMetaData.pl?nesdis_id=40705664&table=dcp). |
| 2 | North — Weaverville/Woodfin valley | Fill near-north Asheville hole and cold-drainage contrast. | Find a public/authorized Tempest or another current source; former CWOP calls CW1465/CW5364 had no reports in prior project investigation; archived WU feeds remain disabled. |
| 3 | North — Barnardsville/Craggy north flank (3,000–4,000 ft) | Upper slope and northern exposure. | Look for replacement to archived KNCBARNA15; no current collection confirmed. |
| 4 | North — Madison / northwestern high ridge (4,000+ ft) | Northwest flow and ridge/valley contrast. | Search public RAWS/ECONet/NWS or authorized local station; no verified available station yet. |
| 5 | East — Swannanoa Valley floor | East–west drainage and inversion transect. | FW6068, FW7281 and GW5326 were not consistent in the six-day CWOP audit; re-audit or find a better alternate. |
| 6 | East — Laurel Ridge / Craggy south flank (3,000–4,000 ft) | Mid-elevation bridge between Black Mountain and high peaks; compare north and south exposure. | Look for replacement to archived KNCBLACK183; not a live confirmed source. |
| 7 | South — Bent Creek / NC Arboretum | Research-grade low-elevation reference; distinct southwest drainage/land-cover setting subject to siting review. | Identified NOAA USCRN Asheville 8 SSW, WBAN 53877, ~2,151 ft, 35.4945,-82.6142, ~7.8 mi. Prior repo investigation documented hourly02 file; requires a dedicated cached adapter. [Station metadata](https://www.ncei.noaa.gov/cdo-web/datasets/GHCND/stations/GHCND%3AUSW00053877/detail), [hourly definitions](https://www.ncei.noaa.gov/pub/data/uscrn/products/hourly02/README.txt). |
| 8 | South — upper slope in southern Pisgah/Henderson corridor (3,000–4,000 ft) | Fill the vertical gap between southern valley and Bearwallow/Frying Pan. | Verify a station with complementary aspect/exposure and stable current data. Do not select solely for elevation. |

The five previously unselected consistent CWOP sites are **reserves, not automatic additions**. EW0871 is now the preferred Fletcher source. FW0839 (Black Mountain) is close to Montreat at nearly the same elevation; CW3151 is close to Flat Rock; FW8431 (Canton) and GW7678 (Clyde) add little to an already dense western corridor unless siting shows a contrasting microclimate or a current anchor fails. Preserve their audit records. Do not reactivate a duplicate from another provider.

## Candidate admission and ongoing reliability (proposed operating policy)

1. **Verify the site:** provider identifier, authorized access/redistribution, recent UTC timestamps, physical coordinates, elevation, exposure, independent station identity, topographic class. No fabricated station for a target zone.
2. **Audit reporting:** preferably 7 full days (168 hourly bins), repeat over a 30-day window. Aim for >=95% temperature hourly coverage, no gap >2 h, and a fresh report at review. Independently assess dew point, wind, pressure and precipitation for each intended use; missing optional fields do not become zero. Hourly or slower official sites must have an appropriate source-specific reporting policy.
3. **Audit values:** screen implausible and persistently flat values, compare pressure datum correctly, assess dewpoint/temperature relation, compare elevation-adjusted neighbors without treating true inversions as outliers, and check plausible sensor placement. For rain verify sampling and accumulation window separately. Qualify any unusual high-elevation measurement before public use.
4. **Avoid redundant coverage:** same physical sensor aliases count once; adjacent sites at similar elevation/exposure need a distinct purpose. Use approximate 2 mi / 150 ft as a review trigger, not an automatic exclusion. Preserve deliberate urban pairs used to observe microclimates.
5. **Monitor-only / reserve:** keep intermittent or superseded reports separate from analysis, label them in Terrain, preserve dates and source. A single fresh packet does not reverse a documented reliability concern. Requalify after a successful new audit. Long-term automatic health scoring and per-field availability tracking are next-phase work, not implemented by the manual monitor flag.
6. **No station-count quota overrides the gate.** Publish the reliable release candidate if vetted; add the remaining eight as actual eligible sources become available. Source failures, gaps in coverage and missing metrics must remain visible.

## Implemented draft UI and data policy
- Microscope city summary remains a neighborhood sample; regional temperature-elevation bands summarize usable reports (median, range and sample size) separately. No automated inversion declaration from absolute elevation alone. Compare any two currently usable regional or neighborhood stations, including Mount Mitchell and valley anchors. Report times may differ.
- Terrain displays the six new stations from the shared normalized registry in Corridor/All scope. Monitor-only markers use the existing muted unusable appearance and explicit popup reason; monitor count is separate from flagged count. No interpolation, no substitute readings.
- Keep initial PR #54 open as draft. This document is the controlling follow-up; it supersedes the initial 24-configured plan and its Leicester decision.

## Home-PC execution checklist (do not skip a gate)
- [ ] In the existing development checkout, inspect local changes and fetch origin. Update/rebase the draft branch from current origin/main without discarding any uncommitted work. Verify the PR's intended diff and confirm no unrelated deployment or fog-prefeature changes.
- [ ] Install locked dependencies with the repo's normal lockfile workflow. Run `npm test`, `npm run check` and any required additional MJS/engine suites; fix genuine regressions and rerun. Run `node --test test/balanced-station-network.test.js test/cwop-expansion.test.js test/asheville-cwop.test.js test/asheville-spread.test.js test/microscope-station-coverage.test.js test/asheville-microscope-terrain.test.js`.
- [ ] Preview against the normalized endpoint across at least three half-hour collection intervals; verify MITC/EW0871 and the three other eligible additions recording plausible temperature and timestamps. Audit over longer periods as available; require successful fresh preview observations before promotion. If EW0871 cannot qualify, explicitly restore the original Fletcher analysis role or leave both as monitor-only until reviewed, rather than count a failing source. Confirm shared cache and quota locks. Verify all six provider codes and distinct physical site identities. Read-only smoke check: `node tools/check-balanced-network.mjs https://YOUR-AUTHORIZED-PREVIEW-HOST`; run at separate collection intervals (not a rapid polling loop). The check requires fresh temperature, correct metadata, and monitor exclusion, and prints optional field availability. If preview protection rejects the request, use an authorized local/staging endpoint; do not disable protection.
- [ ] Desktop and mobile: inspect regional compass, elevation profile, two-station comparison (Mills River/Mount Mitchell), city summary, Terrain Corridors/All, popup flags, missing fields, and current counts. Ensure weather extrema exclude monitor-only/stale stations. Validate slope and valley labels only against verified topography.
- [ ] Record exact candidate commit, tests and visual/live checks; review with Tim.
- [ ] Follow root AGENTS.md manual production gate: current main with rain fix b0da55e7 and sky fix f222a23d; complete suite and staged build; keep autoAssignCustomDomains=false. Preserve local .gitignore in the dedicated deploy checkout; do not enable the unfinished fog homepage integration. Merge recognized release only after review, then build the approved commit and explicitly promote only after owner's approval.
- [ ] After promotion verify live shared API and both pages; confirm six new stations, monitor warnings, existing city core membership, and no regression of unrelated homepage/hiking functions. If a rollback is needed, seek explicit approval.
