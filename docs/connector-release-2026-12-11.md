# Connector page and composer release — December 11, 2026

This release refreshes the I-26 Connector project facts using NCDOT's December 10 West section contract award, November 6 North section progress report, October 28 causeway update, and December 7 blasting notice. It scopes the late-2031 target to the North section, marks the 2018 right-of-way overlay as historical, adds river guidance, and expires the blasting notice at midnight Eastern on December 18.

The Connector composer now preserves rich HTML paste, semantic headings, paragraph breaks, emphasis, lists, quotes, safe links, and supported alignment. The editor, preview, and public news renderer share a sanitizer and text styles. Toolbar actions retain the selection, and reopening an update sanitizes its content before editing. No admin news records are changed by this release.

Validation before release:
- 655 tests passed via npm test.
- 46 additional .mjs and tests-directory tests passed.
- Headless Edge verified rich paste, sanitization and idempotence, bold/italic styles, preview parity, mocked publish/edit round-trip, toolbar selection, public rendering, 390px/1440px layout, and notice expiration; no page errors.
- Current-main navigation retained; unrelated local edits and the fog experiment excluded.
- Required ancestor fixes b0da55e7 and f222a23d verified.

Deployment uses a staged production build with automatic custom-domain assignment disabled. The user explicitly requested deployment of both changes; promotion follows verification of the staged build and a fresh origin/main check.
