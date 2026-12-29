# CWOP station expansion: development candidate, December 29, 2026

Add four stations to the existing Asheville shared station registry. The Terrain page uses the registry through the normalized Asheville spread API and shows these under Corridors or All. The Microscope page shows all four in the regional compass when usable and also includes Candler and Fairview in its nearby/neighborhood plots. Crooked Creek and Clyde North remain outside the neighborhood aggregate; all four are corridor stations, so the API's core Asheville spread retains its existing station membership.

## Selection evidence

Six complete UTC days (December 23–28, 2026), 144 hourly bins per field, audited against Gladstone CWOP history. Coverage means at least one report of the field within each hour, not sensor accuracy or calibration. Station elevations are reported metadata. Exposure is unverified.

| Station | Elevation (ft) | Distance from downtown (mi) | Temperature / dew point / pressure / wind hourly coverage | Maximum temperature reporting gap |
| --- | ---: | ---: | --- | --- |
| [FW2588 Candler](https://weather.gladstonefamily.net/site/F2588) | 2,218 | 9.2 WSW | 100% each | 15 min |
| [GW7083 Fairview](https://weather.gladstonefamily.net/site/G7083) | 2,591 | 12.1 ESE | 100% each | 16 min |
| [FW8293 Crooked Creek](https://weather.gladstonefamily.net/site/F8293) | 5,456 | 20.6 E | 99.3% each | 90 min |
| [GW6926 Clyde](https://weather.gladstonefamily.net/site/G6926) | 2,866 | 23.5 WNW | 100% each | 15 min |

Coordinates and station calls come from the WXQA NC station directory and the audit. Candler is very near archived WU station KNCCANDL27, which is currently not collected; check physical identity before ever re-enabling that WU feed. Do not count Grove Arcade CW9566 as another station: its CWOP alias already belongs to the NCEI source.

## Guardrails and preview checks

- 13 active CWOP calls / 24 total stations. Keep existing FindU shared cache and 30-minute cooldown; do not add per-visitor requests. Remain below the provider's documented 20 station limit.
- Existing CWOP timestamps, 45-minute fresh / 75-minute stale thresholds, missing-value handling and rounded public coordinates are unchanged. Reporting coverage is not a substitute for physical siting or cross-station QC.
- Leave EW2279 Leicester Southwest as-is for this change. It reported temperature in only 105 of 144 audit hours (72.9%) with a 5.43-hour maximum gap. Review a future monitor-only flag; do not treat timestamp freshness as proof of long-term reliability.
- Validate receipt and field completeness for each new station through the normalized staging endpoint over multiple collection intervals. Confirm no duplicate physical station, plausible temperature/dew point/pressure/wind against nearby references, station elevation and exposure, correct plot labels and map visibility. Check precipitation separately; this audit did not measure rain.
- Visually check desktop and mobile Terrain Corridors/All, Microscope regional compass and Candler/Fairview plots with fresh and stale reports. Verify that no missing reading is represented as zero. The proposed expansion of the Microscope neighborhood sample changes its descriptive statistics, not the API core sample.
- Run the complete repository suite and the production deployment guard before a separately approved release. No production change is authorized by this development candidate.
