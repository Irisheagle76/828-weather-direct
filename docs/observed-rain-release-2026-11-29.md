# Observed rain scoring release — 2026-11-29

This release preserves the November 22 observed-exposure calibration and earlier rain fixes on current main. Station rain-rate aliases are converted from mm/hour to inches/hour through one shared helper used by the core scorer, observation normalization, and observation-only fallback. Measured zero takes precedence over a forecast amount; normalization is repeatable.

Actual precipitation below 55°F caps comfort at 54 (or lower when other penalties apply). Rain probability alone does not trigger that cap. The existing active-rain evidence from station observations or radar plus surface support continues to drive both narrative and scoring.

Regression coverage includes raw Tempest array → station normalization → current score and curve, every supported rate alias, repeated conversion, radar-supported rain, and dry/probability-only controls. Validation: 618 main tests, 46 additional tests, and npm run check pass.

No neighborhood fog homepage/client integration or sky-analysis replacement is included. Production must be staged and verified before the explicitly authorized promotion, with automatic domain assignment kept disabled.
