---
trigger: always_on
description: Enforce British (UK) English spelling and phrasing across all generated documentation, code comments, test descriptions, and UI copy.
---

# British (UK) English Rule

Use **British (UK) English** consistently in all generated prose, documentation (`README.md`, `docs/*.md`, planning notes), code comments, JSDoc, test names/descriptions, commit messages, and user-facing UI copy.

## Spelling Conventions
- Use `-ise` / `-isation` forms (`standardise`, `normalise`, `serialise`, `optimise`, `organise`, `organisation`, `customise`, `prioritise`, `minimise`, `categorise`).
- Use UK `-our`, `-re`, `-ce`, and doubled-`l` forms (`colour`, `behaviour`, `favour`, `centre`, `defence`, `labelled`, `cancelled`, `modelling`, `catalogue`).

## Technical Exceptions (Do Not Alter)
Preserve exact US spelling strictly where required by web standards, libraries, or external APIs:
- CSS properties, values, and media features (e.g. `color-scheme`, `prefers-color-scheme`, `forced-colors`).
- Tailwind CSS utility classes (e.g. `text-center`, `bg-gray-900`).
- Language, framework, and library identifiers/options (e.g. Playwright `colorScheme`, DOM/React/Next.js APIs, third-party package names).
- External API payload keys (e.g. TheMealDB response fields).
