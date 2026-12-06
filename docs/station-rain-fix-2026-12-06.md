# Station rainfall conversion fix

The live station REST response on December 6 reported `precip: 0.225565`,
but both station-object adapters ignored this field and returned a zero rain
rate. That allowed current FEELSCORE to describe pouring rain as pleasant.

Station REST `precip` is the previous minute's accumulation in millimeters;
convert it to mm/hour by multiplying by 60. Explicit hourly `precipRate` and
`precip_rate` values, including zero, retain precedence. Daily and hourly
accumulations do not substitute for current rain.

Reference: https://community.tempest.earth/t/weatherflow-rest-api-station-observations/7386

The primary endpoint now uses the same conversion helper as the supplemental
station. No comfort thresholds or rain severity thresholds change. Replaying
the captured 62.6°F, 96% humidity, 2.237 mph conditions changes the score from
76/Pleasant to 54/Challenging and identifies heavy rain at 13.5339 mm/hour.

Validation: 653 npm tests and 46 additional mjs/engine tests passed. Added a
station-object regression through the primary endpoint and current comfort
model, plus zero-rate, existing-rate, and accumulation-only controls.

Prepared on origin/main ca4c8af8 in the isolated fix/rain-feelscore-dec06 branch.
No production deployment or promotion has been performed.
