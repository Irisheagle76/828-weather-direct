# White Christmas Tracker

## Updating the outlook

1. Sign in at `/admin/`, then choose **White Christmas Tracker**.
2. Choose the overall outlook, three ingredients, confidence and trend. Add an optional assessment (420 characters), year, location and HTTPS article link. No ratings are preselected for a new season.
3. Review the live preview. **Save Draft** stores private edits. **Publish Update** generates the image and publishes one complete version.
4. **Export published PNG** downloads that published version, even if you have subsequently edited the draft. **Copy tracker URL** copies `https://avlweather.com/white-christmas`.

Each publish appears in the editor’s history with its original graphic. Concurrent edits return a conflict rather than overwriting someone else’s update; copy any unsaved text, reload and reapply the edit. If publishing fails, the previous published forecast remains intact.

The meteorologist chooses every rating independently. The application calculates no probabilities, forecasts, confidence or ingredient averages. The public page initially says **No outlook published**. Test fixtures are not issued forecasts and must never be copied to the production record.

## Substack

Upload the exported 1600 × 900 PNG, link the image to the tracker, and add:

> View the latest 828 White Christmas Outlook, updated as the forecast evolves.

Permanent tracker: `https://avlweather.com/white-christmas`

Latest image: `https://avlweather.com/api/white-christmas/gauge.png`

An exact publication uses `?v=VERSION`. The public JSON response supplies the matching versioned image URL. The unversioned JSON/image use `no-store`; immutable versioned images use a long cache lifetime. Reloading the website, or its one-minute visible-tab refresh, fetches the latest published data.

Substack’s [official media documentation](https://support.substack.com/hc/en-us/articles/360037832971-How-do-I-embed-media-in-my-post-e-g-images-video-GIFs) describes uploading images and does not support custom HTML/CSS in its editor. Published Substack image links use `substackcdn.com/image/fetch` and uploaded `substack-post-media.s3.amazonaws.com` assets (for example, the [official publishing guide](https://support.substack.com/hc/en-us/articles/360037831771-How-do-I-publish-a-new-post-on-Substack)). This indicates a hosted/cached distribution path, not a dependable live reference to this server. There is no verified guarantee that replacing an external PNG updates an existing article. No article or email was published to test this, and no live synchronization is claimed. Replace the uploaded graphic when revising an article. Delivered emails cannot be retroactively updated; the tracker link is the continuously updated destination. No iframe or JavaScript embed is used.

## Architecture

- Static page `/white-christmas`, shared SVG renderer and CSS, protected existing admin page architecture, and existing `api/router.js`.
- Existing `ADMIN_SESSION_SECRET` session authentication protects both admin reads and writes. Writes require JSON and a custom header and reject cross-site requests; no CORS is enabled. Privileged tokens are never shipped to the browser.
- Existing Vercel KV credentials are reused. Keys are `white-christmas:production:v1:*` in Vercel production and `white-christmas:preview:v1:*` elsewhere. Preview publishes cannot alter production even when both environments share KV credentials.
- `state` stores a revision counter, current published version and private draft. `history` and `images` hashes store immutable publication records and PNGs by version. One Redis Lua operation checks the revision and writes all three keys atomically. Images are rendered before the transaction, so renderer failures publish nothing.
- PNG generation uses pinned `@resvg/resvg-js`, the exact supplied 828 Weather Update PNG wordmark, bundled OFL-licensed Liberation Sans regular/bold fonts (Arial-compatible), and the same category/needle model as the browser. It makes no external asset requests at publish time. The version and UTC timestamp are assigned server-side; visible timestamps use America/New_York including daylight saving time.
- The homepage uses the same reusable component: load `/css/white-christmas.css`, add `<section data-white-christmas data-compact></section>`, and load `/js/white-christmas/tracker.js` as a module. Remove `data-compact` for the full presentation.
- No cron publishes the outlook. Future seasons are set manually in the editor. Old published updates retain their original year and image.

## Verification and release

`node --test test/white-christmas.test.js` verifies enums, independent ratings, unpublished state, drafts, concurrency conflicts, render failure, version history, authorization, CSRF, version-matched exports and all five PNG positions/dimensions. `npm test` and `npm run check` cover the existing site. `node tools/white-christmas-preview.mjs` starts a loopback-only, in-memory harness that never uses KV; its fixed test session is local to that process and is not accepted in deployed environments.

Browser verification exercises all six selectors, draft saving, publication, PNG downloading, public rendering, unauthorized reads, reduced motion, and 320/390/768/1440 pixel layouts. Local test images include an explicit TEST PREVIEW assessment.

The feature branch is based on fetched `origin/main`. Production promotion remains gated on owner approval, a fresh main fetch, required ancestor checks, the complete suite, and staged-build verification. Keep `autoAssignCustomDomains=false`. This feature does not change deployment policies, sky logic, weather integrations, or the unpublished fog experiment.

## Weather Update design refinement

The browser uses Arial/Helvetica and the export uses Liberation Sans, bundled under its OFL license from the official [Liberation Fonts 2.1.5 release](https://github.com/liberationfonts/liberation-fonts/releases/tag/2.1.5). Both use the exact supplied wordmark, navy/orange brand colors, shared smooth ridge silhouettes and ingredient line icons. The PNG layout measures the bundled font, retains every assessment character, and wraps without shortening commentary.

Current PNG exports use `?v=VERSION&design=2026-weather-update`; the public response contract is unchanged and its imageUrl points to this design. These are rendered from the original published record, without republishing or altering its timestamp, version, ratings, narrative or history. Existing version-only image URLs continue to return the original archived PNG. The unversioned image URL uses the current design. No stored forecasts or images are migrated or overwritten by this refinement.
## Approved live launch — December 5, 2026

The owner approved publishing the tracker live with avlweather.com's proper header and footer. This release adds the shared Weather Direct masthead, navigation and footer around the Weather Update forecast graphic, includes the tracker in the More menu and sitemap, and activates the existing compact homepage module. It includes the reviewed tracker, secure editor, API, publication history and PNG export.

The production forecast namespace is initialized once from the owner's preview namespace only if all destination keys are absent. The copy preserves published values, full commentary, timestamp, version, draft privacy, history and archival images. It refuses to overwrite an existing production record or copy a concurrently changed preview. Future live edits use `/admin/white-christmas/` on avlweather.com; preview remains isolated.

The release is prepared on fetched current main, tested in full, and deployed from the dedicated `deploy-production` checkout as a staged production build before the explicitly authorized promotion. Automatic custom-domain assignment must remain disabled. The local deployment `.gitignore` is preserved. No fog homepage experiment is included.
