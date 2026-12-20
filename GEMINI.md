# BagooPH Agent Reference

[AGENTS.md](AGENTS.md) is the canonical repository instruction file. Read it
before work, including its local task-management routing, Git permissions,
database isolation and verification rules. This reference avoids maintaining a
second conflicting copy of those instructions.

## Current architecture

- Laravel 13/PHP backend, React 18/TypeScript web pages, Inertia.js 2, Tailwind CSS
  3, Vite 6 and PostgreSQL 16; Docker Compose runs Nginx and PHP-FPM.
- [TECH_STACK.md](docs/TECH_STACK.md) verifies resolved versions and supporting
  tools. [ARCHITECTURE.md](docs/ARCHITECTURE.md) explains the monolith, web/API
  boundaries, services and deployment. [The presentation guide](docs/TECH_STACK_PRESENTATION.md)
  explains why the choices fit BagooPH.
- Five stored roles: buyer, seller, courier, logistics and admin. Pickup/delivery
  are courier phases; company/hub responsibilities stay inside logistics.
- Keep approval, activity, role, company placement, duty and ownership separate.
  Buyer personal access and checkout eligibility follow the current buyer guide.
- Preserve one reviewed shop per seller, the required Mother Hub route, buyer-only
  completion and separate COD reconciliation/settlement. Use the normative flow
  documents rather than historical examples.

## Work and documentation

- Work in this repository; preserve unrelated changes. Local staging and
  descriptive commits are allowed. No PRs (solo developer workflow). Never push
  unless the user explicitly says to push in the current request.
- Use isolated SQLite `:memory:` for ordinary tests; never reset the development
  or production PostgreSQL database for testing.
- The website design is being redone from scratch. Only the brand red `#E00D42`
  (with `#C20836` and `#A1052B`), Philippine pesos and Shopping Bag wording are
  fixed; see the Product Language and UI section of AGENTS.
- Check actual seeders for demo identities/passwords; use [Getting started](GETTING_STARTED.md)
  for their documented source defaults. Do not restore retired demo shortcuts,
  role conversion or simulator routes.
- Use [docs/README.md](docs/README.md) to route documentation and
  [CORE_FLOW_ROADMAP.md](docs/CORE_FLOW_ROADMAP.md) for changing implementation
  evidence. Historical/source documents do not override current contracts.
- Keep private environment values, real server details and local task-workflow
  contents out of tracked files. Do not introduce new services through a doc edit.
