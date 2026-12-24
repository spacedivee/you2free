# Phase 4 guest preview

Open [You2Free staging](https://you2free-staging.dd-dd-david00.workers.dev/) and use sample details. The five steps cover a profile, CEGEP status, three separate sharing decisions, time zone and in-app alert preference, then a final review. Either student choice works without a school. Selecting No for every choice is valid. Find Time opens after review. You can edit your profile or settings from there. No sharing, notifications, schedule comparisons or school lookups run.

## Storage and access

- The hosted preview holds the guest draft and cropped image in the current tab's memory. Reloading or exiting resets it. It never submits guest content to the Worker. The public API still serves health and readiness checks. Account recovery and real sign-in remain deferred.
- For persistence tests run `npm run dev` and open http://127.0.0.1:8787. Only this local development mode uses backend/src/preview.ts and database/preview. A local HttpOnly cookie selects a disposable guest for up to 24 hours. Exit invalidates it. Expired records and media are cleaned opportunistically. Use synthetic data.
- Local preview routes under /api/v1/preview accept POST start and exit, GET me/onboarding, PATCH me/profile or me/settings, POST me/onboarding/complete, POST or DELETE me/profile/image, GET avatars/:id and GET me/home. Profile and settings revisions are checked separately. Finishing checks both revisions and requirements version 1. A stale edit keeps the draft for comparison.
- The browser crops to a square. The local Worker decodes and re-encodes the derivative before storing it in emulated private R2. The staging configuration excludes the preview entry, image bindings and preview tables. Live media needs authenticated ownership, approved storage and processing, retention and cost review before rollout.

## Verification

Run `npm run verify` with the dev server stopped. Browser checks exercise setup at six widths, reload, explicit opt-outs, concurrent edits, exit and photo ownership. For a hosted review, complete the steps, change a setting, then reload and confirm the initial profile form returns. Check /status/details for the build. Keep production and DNS unchanged.

The step indicator follows the [WAI multi-page form example](https://www.w3.org/WAI/tutorials/forms/multi-page/). Step identity follows [React's keyed form reset example](https://react.dev/learn/preserving-and-resetting-state). Local media uses the [Images binding](https://developers.cloudflare.com/images/optimization/bindings/) and [R2 Worker API](https://developers.cloudflare.com/r2/api/workers/workers-api-reference/). See [Cloudflare local bindings](https://developers.cloudflare.com/workers/development-testing/bindings-per-env/) and [Images pricing](https://developers.cloudflare.com/images/pricing/) before changing the environment.

[DM Sans license](DM-Sans-LICENSE.txt)
