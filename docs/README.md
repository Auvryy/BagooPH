# BagooPH Documentation Map

The selected [New Docs Era logistics version 2](new-docs-era/README.md) now overrides conflicting logistics, completion, provisioning, shipping and earnings rules below. Its source is the user-authored architecture PDF. Earlier contracts continue to apply where version 2 does not change them.

Use this map before reading or changing project documentation. A document's authority depends on its category below; newer-looking examples or historical milestone claims do not override the normative specifications.

## Project Scope

BagooPH is a practical ecommerce project built to demonstrate a believable transaction across buyer, seller, courier, logistics, and admin. A small set of accounts, shops, hubs, and road routes is sufficient. Serving thousands of users, nationwide commercial operations, and enterprise infrastructure are not acceptance requirements.

Keep the rules realistic even at that scale: server-side approval and authorization, validated checkout and stock, recorded parcel custody, buyer-only completion, and separate COD reconciliation and seller settlement. The delivery network is contiguous land transport only, with at least one Mother Hub on every parcel route. Boats, ports, RORO, and air freight are outside scope.

Complete the existing phased core flow before considering extras. New services, advanced analytics, live GPS, AI dispatch, warehouse automation, or complete refunds/exchanges/disputes need separate scope approval. Supporting architecture and brainstorming ideas cannot add them to the baseline.

## Project Delivery Target

Planning starts **October 4, 2026**, with expected completion around **November 20, 2026**, in Asia/Manila. **November 20 is the latest planned task deadline** for this delivery window. Reserve time for verification, fixes, and the final demonstration before that date.

Prioritize the existing core baseline and keep optional additions deferred. Calendar targets do not waive approval, custody, recovery, notification, financial, or test requirements. If work cannot fit, report the capacity or prerequisite gap and obtain a scope decision; do not silently extend the deadline or mark unfinished work complete. Current evidence and schedule risks belong in [CORE_FLOW_ROADMAP.md](CORE_FLOW_ROADMAP.md).

## Architecture and Technology

- [Verified technology stack](TECH_STACK.md) records the resolved dependency versions, container/runtime targets, supporting libraries, external boundaries and source evidence. Use it for current technology claims.
- [Architecture](ARCHITECTURE.md) explains the Laravel monolith, React/Inertia request path, native JSON API, shared domain services, persistence and deployment boundaries.
- [Technology presentation](TECH_STACK_PRESENTATION.md) provides a short explanation, choice rationale, concrete examples and questions to prepare for.
- [Login activity and session controls](ACCOUNT_LOGIN_SECURITY.md) explains private sign-in history, browser/app revocation, confirmation, retention and deployment requirements for every role.

## Normative Product Contracts

| Question | Authoritative document |
|---|---|
| Canonical order statuses, actor ownership, commercial gates | `SYSTEM_FLOW_AND_SPECIFICATIONS.md` |
| Selected internal virtual credits, wallet payment, expiry, refunds and virtual proceeds alongside COD | `BAGOO_WALLET.md` |
| Input validation, authorization, concurrency, idempotency, failure recovery | `CORE_FLOW_VALIDATION_AND_EDGE_CASES.md` |
| Parcel custody, hubs, manifests, retries, self-pickup, COD movement | `SORTING_CENTER_LOGISTICS_FLOW.md` |
| Mother Bag lifecycle, tamper seals, continuous optical scanning, DWS, sorter chutes | `MOTHER_BAG_AND_PARCEL_SCANNING_AUTOMATION.md` |
| Buyer-only actions and screens | `BUYER_FLOWCHART.md` |
| Seller-only actions and screens | `SELLER_FLOW.md` |
| Pickup/final-mile courier actions | `COURIER_FLOW.md` |
| Platform Admin, Logistics Company Admin, Hub Handler governance | `ADMIN_FLOW.md` |
| Product categories | `CATEGORIES.md` |
| UI and product language | `STYLE_GUIDE.md` |
| Rider screen hierarchy, mobile interactions, and presentation acceptance | `RIDER_UI_DESIGN.md` (under the style and courier contracts) |

## Planning and Current Gaps

- `CORE_FLOW_ROADMAP.md` is the only current implementation audit, phase order, rating comparison, and deferred-scope list.
- [Shared shipment, custody and privacy contract](brainstorming/B03_SHIPMENT_CUSTODY_PRIVACY.md) maps existing forward/RTS/buyer-return identities, event fields, authorized lookup and later transport compatibility onto the merged routing and worker-account foundations. Operational acceptance remains owned by the ordered brainstorming packages.
- [Return decisions](brainstorming/B11_RETURN_REQUESTS_AND_REVIEW.md) separates original-unit claims and independent fault findings from physical custody and repayment. [Shared return transport](brainstorming/B12_REVERSE_TRANSPORT_AND_SHARED_TRIPS.md) defines vehicle grouping, actual package readings and typed sack/seal membership. Current completion evidence and remaining B12/B13 scope stay in the roadmap.
- [Shipping money and liability decisions](brainstorming/B04_MONEY_AND_LIABILITY.md) records the selected PHP 50 weight tariff, exact pools, partial-unit examples and later refund/funding activation. [Purchased checkout terms](brainstorming/B05_PURCHASED_CHECKOUT_TERMS.md) defines confirmation locking, final source validation, original snapshots and successful replay.
- [Order tracking consistency](ORDER_TRACKING_CONSISTENCY.md) defines shared order labels, original parcel history, truthful custody and next-step explanations across buyer, seller, rider web and hub views while preserving public tracking privacy.
- Implementation-status lists must not be copied into role or operational specifications because they become stale.

## Supporting References

- [Managing marketplace advertisements](ADVERTISEMENT_MANAGEMENT.md) explains private drafts, seller review, schedules, buyer destinations, recorded performance, event retention and the additive deployment/disable workflow.
- [Essential form validation and verification](FORM_VALIDATION_REVIEW.md) defines the crucial field, boundary, permission, persistence, and recovery review method for changed forms; it does not replace the normative contracts.
- `ARCHITECTURE.md` and `MASTER_LOGISTICS_SPECIFICATION.md` explain architecture and context but cannot override normative flow contracts.
- `VERIFICATION_DOCUMENT_SECURITY.md` explains private document deployment, migration, and secret-mail configuration.
- `WEB_AUTH_DEPLOYMENT.md` explains production web session settings, HTTPS authentication redirects, notification scheduling, catalogue visibility checks, and the targeted demo repair after deployment.
- [Native rider settings API](api/RIDER_SETTINGS_API.md) defines versioned bearer access, contact revisions, password reauthentication, additional-email verification and the mobile deployment handoff.
- [Native rider operations API](api/RIDER_OPERATIONS_API.md) defines scoped queues, commands and the operational integration boundaries.
- [Native rider handover API](api/RIDER_HANDOVER_API.md) defines involved reports, private evidence, known-holder acknowledgement and the Flutter integration handoff.
- [Native rider company API](api/RIDER_COMPANY_API.md) defines company discovery, owned requests, exact offer acceptance, saved membership and separate enrollment command reconciliation for unassigned approved riders.
- [Buyer mobile web integration](api/BUYER_MOBILE_INTEGRATION.md) documents existing session compatibility, versioned capabilities, verified native Google registration, configurable HTTPS associations and sanitized contract fixtures.
- `SCHEMA.md` is supporting context only. Migrations and models describe the current executable schema; planned data changes belong in the roadmap until implemented.

## Historical and Original Sources

- [Outdated and Superseded Documentation Policy](OUTDATED_AND_SUPERSEDED_DOCS.md) lists all historical, superseded, and already-implemented concepts that must NOT be read for implementation authority.
- `PROGRESS.md` records historical milestones and may describe legacy states that are no longer permitted.
- `ERP_COMPONENTS_SPECIFICATION.md`, `ERP-Components-updated.pdf`, and `ERP-Flow.pdf` preserve original curriculum/source material. Simplified flows in these files are strictly historical and not implementation authority.

## Conflict Rule

When documents conflict, use this order:

1. `SYSTEM_FLOW_AND_SPECIFICATIONS.md` for canonical commercial status and actor ownership.
2. `CORE_FLOW_VALIDATION_AND_EDGE_CASES.md` for safety and failure behavior.
3. `SORTING_CENTER_LOGISTICS_FLOW.md` for physical custody.
4. Role documents for role-specific presentation and permitted actions.
5. `CORE_FLOW_ROADMAP.md` for what to implement next.

When executable code differs from the intended contract, record the difference in `CORE_FLOW_ROADMAP.md`; do not silently rewrite the contract to match a bug.

For approval and suspension changes, read `ADMIN_FLOW.md` with the validation contract, then check every affected role guide. Platform KYC, company placement, account activity, and rider duty must keep the same meaning across portals.
