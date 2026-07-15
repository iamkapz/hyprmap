## What & why

<!-- One paragraph. What changes, and what problem it solves. -->

## Checks

- [ ] `cd packages/engine && npm test` passes
- [ ] If a scoring constant changed: the affected test asserts the **new promise**, and `docs/CHANGELOG.md` records why
- [ ] If the schema changed: `db/schema.sql` applies cleanly (CI proves it)
- [ ] If an architectural decision changed: an ADR is added or superseded — not just code

## Provisional values

<!-- The delight anchors, smoothing, recent window and ranking strategy are
     PLACEHOLDERS pending the feasibility study. If you touched one, say so
     here and say what evidence justifies it. "It looked better" is not evidence. -->

## Honest gaps

<!-- What this PR does NOT do that a reader might assume it does. -->
