# Optional website activity

Prepared on an isolated branch; not enabled on the published site. Noah chose to keep direct App Store campaign links. No route or campaign destination is changed.

Enable both NEXT_PUBLIC_PRODUCT_ANALYTICS_ENABLED=true at build time and PRODUCT_ANALYTICS_ENABLED=true on the server only after the processor collector is live. PRODUCT_ANALYTICS_PROCESSOR_URL defaults to the existing production processor. No Customer.io secret belongs in this app. To measure a specific TakeShape TestFlight link, configure NEXT_PUBLIC_TAKESHAPE_TESTFLIGHT_PATH with its verified /join/... path; unrelated TestFlight apps are ignored.

The component asks for optional product activity consent, honors GPC/DNT, detects pages containing an exact TakeShape App Store link, and observes outbound clicks without delaying or changing navigation. It records download_page_viewed, scan_link_clicked when source=customerio, and app_download_clicked. These are observations, not download/install receipts. Browser attribution is bounded metadata, never identity.

A local bounded queue survives reloads and outages. A same-origin proxy forwards only the existing optional Supabase session token to the fixed processor. The processor verifies identity, enforces consent, commits event receipts, and owns Customer.io delivery. Account changes rotate the subject. Private content and arbitrary query parameters are excluded. The full schema and server contract are maintained in nowal/lidarScanner backend/docs/CUSTOMERIO_ANALYTICS.md and the mobile docs/customerio_product_analytics.md.

Verification: TypeScript check, product-events.test.ts (exact destinations, allowlist, corrupted storage, consent, deduplication, retention), product-route.test.ts (origin guard, streamed size limit, fixed destination, scoped token, receipts, retry status), and local browser consent/reload checks. Run tests with node_modules/.bin/esrun tests/analytics/<file>.ts. Existing website Google/Facebook analytics are outside this optional integration and are unchanged.

The maintained web checkout has unrelated in-progress landing changes. This worktree is based on origin/main and does not publish or replace those changes. Integrate this dormant component with the intended published page only when coordinating that web release.
