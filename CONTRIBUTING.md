# Contributing

## Branching

`main` is always deployable. Work happens on short-lived branches merged by PR.

```
feat/dish-search          new capability
fix/marker-hit-area       something is broken
chore/ci-cache            plumbing
docs/adr-0007             docs or decisions only
```

Small PRs. A branch open longer than a few days is a branch that will conflict.

## Commits

```
<type>(<scope>): <imperative summary>

feat(engine): add confidence-weighted ranking
fix(web): give map markers a 44px hit area
docs(adr): supersede /us/{category} route with recursive model
```

Types: `feat` `fix` `docs` `refactor` `test` `chore`.
Scopes: `engine` `batch` `api` `web` `db` `adr` `ci`.

## The rules that actually matter

**1. The engine is the only place formulas live.** `packages/engine` owns delight
scoring, velocity, trust and ranking. If you find yourself writing `1 + 9 * ...`
anywhere else, stop — that is exactly the drift that produced two different
scores for the same three ratings across the prototypes.

**2. The ledger is append-only.** Corrections are new rows. The trust filter sets
`excluded` + a reason; it never deletes. A database trigger enforces this, and CI
proves the trigger works. Do not work around it.

**3. Provisional constants are provisional.** The delight anchors (10/8/6/2),
smoothing (prior 5.5, k 2), the 21-day recent window, and the choice between raw
and confidence-weighted ranking are placeholders awaiting the feasibility study.
Changing one is a product decision with evidence, not a code tweak.

**4. Tests encode promises, not implementation.** `velocity: steady lifetime
popularity is NOT hot` is the product thesis expressed as an assertion. If you
break it, you have changed what Hyprmap is — which may be fine, but say so.

**5. No dead ends.** Every UI state explains itself and offers a next step. An
empty result is a coverage gap, not a verdict, and must say so.

## Local setup

```bash
cp .env.example .env          # fill in your Neon connection string
cd packages/engine && npm test
psql "$DATABASE_URL" -f db/schema.sql
```

No Google Places key is needed to develop. First-party ratings are the primary
source (ADR-0002); Places only seeds cold-start and is still gated on legal.
