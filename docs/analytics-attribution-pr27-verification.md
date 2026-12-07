# PR #27: analytics attribution verification

Verified locally on 7 December 2026. No production deployment or merge was performed.

## Existing changes reviewed

Reviewed all four existing PR commits: production hostname restriction, browser opt-out, administrator browser detection, restricted UTM/referrer handling, consent UI and SPA history hooks. The initial administrator effect could record the first view before identifying a member and then reloaded the page. Private-route transitions also revoked the effective tracking permission, deleted the GA cookie and could reload the page. These issues are corrected below.

## Administrator and own-browser filtering

Analytics waits for the initial Wix identity check, including when consent is already saved. Only a verified member's login email or configured member ID identifies an administrator. Failed/incomplete identity lookups keep measurement blocked. Stale asynchronous auth results are ignored. An administrator exclusion remains in `hkd-exclude-analytics` after logout. Runtime exclusion also works if storage is unavailable, though persistence across visits then cannot be guaranteed.

Use **Informasjonskapsler → Tilpass → Ekskluder denne nettleseren fra besøksstatistikk** to exclude another browser. Save choices, accept all and reject optional all preserve this exclusion. It affects Google Analytics and Vercel Analytics/Speed Insights, updates other tabs through storage events, and disables already-loaded Google tags without reloading the store. An active administrator cannot override the runtime exclusion. Each browser/device must be excluded separately; clearing browser storage removes its saved preference.

## Google Analytics, traffic sources and UTM

The actual configured tag, `G-SPZCSBK1T5`, was loaded in an isolated Chromium context. Every analytics collection request was intercepted and aborted before transmission. Observed:

- No tag or collection request before consent and identity resolution.
- The consented landing view retained `utm_source`, `utm_medium` and `utm_campaign` while dropping email/query secrets and the fragment. Unit tests cover all six allowed UTM parameters, unsafe characters and the 100-character bound. Campaign values are restricted to ASCII letters/digits, spaces, underscores, periods and hyphens; campaign authors must never put personal data in them.
- The external Google referrer was reduced to its origin; its search query was absent.
- One landing view and one SPA product view, with the preceding sanitized public URL as the SPA referrer. Replacing unrelated query parameters emitted no duplicate view.
- The Google client ID remained the same across public navigation.
- No view on the private profile route and no further collection after browser exclusion.
- Apex/www self-referrals are suppressed. Login/payment callback landings do not introduce their providers as new referral sources. Existing GA cookies survive private-route visits, while withdrawal, GPC and explicit browser/admin exclusion remove available optional cookies.

GA4 report ingestion/Realtime and the administrator settings UI were not exercised: collection was deliberately blocked to avoid adding test traffic. Current tag behavior showed no duplicate history view. Keep automatic history-based pageviews disabled when using the manual SPA implementation. Relevant Google references: [manual pageviews](https://developers.google.com/analytics/devguides/collection/ga4/views), [SPA measurement](https://developers.google.com/analytics/devguides/collection/ga4/single-page-applications), [unwanted referrals](https://support.google.com/analytics/answer/10327750).

## Privacy and consent

Covered absent, rejected, granted, expired, future-dated and invalid-version consent; GPC; identity pending/failure; opt-out; unavailable storage; non-production hosts; cookie removal; safe Vercel URLs; and private routes in Norwegian, English and Spanish. Consent withdrawal does not clear cart/auth storage. Public URL defaults are sanitized for subsequent Google events.

Removed the separate pre-consent IP-geolocation request. Language and display region now use browser preferences; shipping continues to use the selected address. Updated the privacy storage inventory with attribution and browser-exclusion behavior. Existing store/CMS requests, font/image delivery and currency conversion remain distinct from optional analytics; this change does not constitute an audit of those providers' retention practices.

## Navigation, login, cart and payment

Twenty-one browser tests run the actual production build and installed Wix SDK, with all service responses simulated and external writes blocked, as authorized by the user:

1. Consent buttons, footer settings, UTM, public links/back navigation, private profile and browser exclusion.
2. Administrator exclusion before the first pageview.
3. Successful direct login through the real SDK's redirect, iframe message and authorization-code token exchange; cart retained.
4. Rejected login leaves the customer logged out.
5. Checkout verifies item contents, submits buyer/shipping details and follows the simulated secure payment redirect/return.
6. Incorrect checkout contents stop payment and preserve the cart.
7. Cart quantity increase/decrease, reload persistence and removal with analytics rejected.
8. Failed member lookup blocks analytics while the storefront remains available.
9. Mobile viewport consent controls and GPC.
10. Changing product size preserves entered customization and adds the chosen size/text to the cart.

The login test exposed and fixed an existing SDK mismatch: the session token is returned as `result.data.sessionToken`. No real account credentials, orders, card charges, provider settlement or emails were used. Existing unit tests also cover checkout serializer output, translated product options, discounts/gift cards, shipping addresses, paid-order payloads and transaction deduplication.

## Automated tests and production build

After a clean `npm ci` in the isolated worktree:

| Command | Result |
| --- | --- |
| `npm test` | 88 passed, zero failures/skips; now includes the previously omitted `.test.mjs` privacy test |
| `npm run test:browser` | Production build succeeded; 21 browser tests passed, zero failures/skips |
| `npm run test:analytics-wire` | 1 live-tag test passed; all collection calls aborted |
| `git diff --check` | Passed |
| `npm run lint` | Passed with zero errors and zero warnings (`--max-warnings 0`) |

Vite retains its existing warning that `src/lib/wix.js` is imported both statically and dynamically. npm reported existing dependency advisories; this PR adds Playwright and ESLint tooling and does not change existing application dependency versions. The lockfile also reconciles the already-declared `jose` root dependency.

For browser tests install Chromium with `npx playwright install chromium`. This machine used the existing Chromium 147 installation via `PLAYWRIGHT_CHROMIUM_EXECUTABLE`; the override is optional. `PLAYWRIGHT_MODULE` is also available for an alternate tool installation, but the final run used the worktree's locked Playwright dependency.

## Release boundary

Update this PR branch only. Preview builds are permitted. Production deployment requires the user's approval; do not merge or promote the preview as part of this task.


## ESLint setup and follow-up validation

Installed compatible ESLint 9, JavaScript recommended rules, React JSX usage detection, Hooks rules and Fast Refresh checks. The config covers browser JS/JSX, API and script Node files, service workers and JS/MJS tests. `npm run lint` treats warnings as failures; `npm run lint:fix` exposes the available automatic fixes. React Compiler migration rules are not enabled: this is a React 18 application without React Compiler. Existing context/provider exports are explicitly allowed by the Fast Refresh rule.

Removed unused imports/bindings and unreachable code, cleaned redundant regex escapes, and removed duplicate translation keys while retaining their exact effective values (all language maps were compared with their pre-cleanup values using deep equality). The already-disabled chat-to-Slack function remains disabled; active incident notifications are unchanged.

Fixed the size-parsing expression that previously always chose the first regex and never tried the English-size regex. Added two regression tests. Profile tab changes now read React Router search state, toast/review callbacks have stable dependencies, and product-option updates are separated from customization initialization. The added browser test confirms size changes preserve custom text and the cart receives both values.

All six local `exhaustive-deps` exceptions have been removed. Strict lint also passes with `--no-inline-config`, so inline suppression cannot hide a remaining dependency issue. Hook order/dependencies stay enabled as errors. Empty catch blocks and unused catch bindings remain allowed for documented best-effort browser-storage/network fallbacks. No source directories are excluded to obtain a clean result.

## React effects: slow loading and concurrent changes

Cart writes now share a serial queue, including immediate additions, background synchronization and auth synchronization. The trigger includes the complete cart-line identity (product, variant, size, color, canonical options, custom text) plus quantity and discount codes; server-derived price updates do not feed back into that trigger. Stable subscription callbacks invoke the latest committed implementation. A committed-input key, per-auth generation and effect cleanup guards prevent old lookups, price/discount results and old auth responses from changing newer local state. Internal token-recovery notifications cannot recursively queue their own auth synchronization.

Shipping estimates have a monotonically increasing request version. Address edits, rate choices and cancellation invalidate old results, including old failures. Background synchronization does not start an estimate for an address superseded while the cart request was pending. Cart and checkout reuse the verified member data from AppContext. Cart prefill respects manual shipping edits; checkout fills only untouched fields and protects the address as a group once it is edited. Intentionally cleared contact fields remain empty. The shipping debounce follows the current postcode, city and country and is cancelled on edits/unmount.

The two product-default effects are combined into one effect with complete dependencies and an explicit product-identity guard. Enrichment of the same product revalidates size/color/image while keeping valid customer choices and quantity. Custom text/modes survive same-product enrichment, new fields receive defaults, and invalid option values are replaced. Route cleanup prevents a late product response from another route replacing current data.

Four additional unit tests cover merging late defaults, deliberately cleared fields, address-group protection and idempotent updates. Eleven controlled-response browser tests in `tests/browser/races.test.mjs` cover:

1. Late member data fills untouched checkout fields without replacing edited/cleared contact and address fields.
2. Late member address never overwrites manually entered cart shipping details.
3. Shipping replies delivered in reverse order retain the newest postcode, city, methods and price.
4. A late auth cart lookup cannot resurrect a removed item.
5. Same-product/same-quantity variant and custom-text changes synchronize after an older queued write; completed responses do not create write loops.
6. A newer login event supersedes an in-flight auth lookup.
7. Persistent authentication failures exhaust bounded retries without recursive synchronization.
8. Delayed enrichment of the same product preserves valid choices, text and quantity.
9. Delayed enrichment replaces an invalid size while preserving text and quantity.
10. A late product response from the previous route cannot replace the current product.
11. Editing an address invalidates an older shipping response before the new debounce starts; stale methods/prices are not briefly shown.

The browser fixture explicitly holds responses and releases them in the selected order. All supplier writes are simulated and service workers are blocked in the isolated fixture. These are tests of the actual production bundle/installed Wix SDK, not tests that only inspect source text. The original ten navigation/login/cart/payment/privacy browser cases remain included.
