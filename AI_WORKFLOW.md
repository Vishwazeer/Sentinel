# AI workflow

## What AI drafted

- Seeded data generator, GraphQL schema, resolvers and cursor pagination (`lib/data`, `lib/graphql`).
- The rule-based Ask Sentinel parser and its LLM adapter (`lib/ask`).
- The internal component set (`components/ui`), page components and CSS Modules.
- Unit, component and Playwright tests; CI workflow; this documentation.

## What a human must review

- **Ask Sentinel trust boundary**: `lib/ask/answer.ts`. Model output must always pass `validateFilter` (Zod, strict object, enum-only values, 1..30 day range). Check that no new code path skips it.
- **Error masking**: `lib/graphql/yoga.ts` only exposes `BAD_USER_INPUT`, `BACKUP_BLOCKED` and `NOT_FOUND` messages.
- **Optimistic update**: `RunBackupFooter` in `components/workload/WorkloadDrawer.tsx` writes a cache entry; confirm rollback on the blocked-backup error.
- **Accessibility**: focus order in the drawer and palette, the chart's keyboard readout and hidden data table, colour never being the only signal (status text accompanies every lamp).
- **Generated code**: `lib/graphql/generated.ts` comes from `npm run codegen`; never edit by hand.

## How it is tested

- `tests/unit/parser.test.ts`: phrases to filters, including time ranges, synonyms, identifiers and "did not understand".
- `tests/unit/filter-schema.test.ts`: Zod validation rejects bad enums, unknown keys and ranges; URL round-trip.
- `tests/unit/answer.test.ts`: rules path with no keys, valid LLM output, and fallback on invalid or failed model calls (fetch mocked).
- `tests/unit/graphql-api.test.ts`: dataset determinism, overview, keyset pagination, input errors, `runBackupNow` and its block rule, through the real Yoga server.
- `tests/unit/components.test.tsx`: Button, StatusBadge, Chip, Tabs, SegmentedControl, FilterMenu, Toast, ErrorBoundary.
- `e2e/sentinel.spec.ts` (Playwright): Ask filters the table, URL-synced filters, open workload and run backup, theme switch.
- CI runs lint, typecheck, unit tests, build, then e2e.
