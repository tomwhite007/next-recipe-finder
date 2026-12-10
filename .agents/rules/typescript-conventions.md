---
trigger: always_on
description: Enforce repository TypeScript conventions, including preferring interface for object shapes and reserving type for unions, intersections, mapped/utility types, and schema-inferred types.
---

# TypeScript Conventions Rule

Follow these TypeScript conventions across all application, domain, API, and test files in this repository.

## `interface` vs. `type`

- **Prefer `interface` for object shapes**, including React component props, explicit domain models, service contracts, and API DTOs (consistent with `types/meal.ts` and `components/*.tsx`).
- **Reserve `type` strictly for constructs `interface` cannot express:**
  - Discriminated unions and union aliases (e.g. `HealthApiResponse`, service `Result<T>`).
  - Intersections, tuples, and mapped/conditional/utility types (`Pick`, `Omit`, `Record`, etc.).
  - Schema-inferred types (e.g. `z.infer<typeof ...>`).

## Type Safety

- Honour `"strict": true` with zero `any`; use `unknown` paired with explicit type guards or schema validation instead.
