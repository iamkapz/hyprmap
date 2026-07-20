# Hyprmap — documentation

Everything that governs this project lives here, versioned with the code it governs. When a doc and the code disagree, that's a bug in one of them — and now it's a visible one.

## Layout

```
docs/
  CHANGELOG.md              decision log — what changed and why (read this first)
  adr/                      architecture decision records
    0006-...md              canonical one-per-file example
    README.md               the full set (ADR-0001 … ADR-0006), combined
    hyprmap-adrs.docx       same, formatted
  product/
    delivery-plan.md        milestones, backlog, risks (the execution spec)
    roadmap-vision-briefing.md/.docx   North Star + Now/Next/Later + exec briefing
    user-stories.md         product stories with acceptance criteria
    dish-radar-study-protocol.md       feasibility study design
  design/
    system-design.docx      HLD + LLD + cost analysis (the current architecture)
    design-system-spec.docx tokens, components, theming
    data-sourcing-compliance.docx      legal/ToS posture on data
  diagrams/                 erd, runtime sequences, hld, lld (PNG)
  prototypes/               the working mockups (discovery site, capture app)
```

## Status — what's current, what's superseded

The mockup (`prototypes/discovery-site.html`) and the repo are the source of truth. Docs are current as of this commit **except** where noted.

| Doc | Status |
|---|---|
| `CHANGELOG.md`, `delivery-plan.md`, `system-design.docx` | **Current** |
| `adr/` (all six records) | **Current** — 0005 + 0006 added this revision |
| `roadmap-vision-briefing` | **Current** — gate re-scoped (Yellow→Green), national view marked done |
| `user-stories.md` | **Mostly current** — US-4.1 still describes the old `/us/{category}` route; it's delivered via dish search now (ADR-0006). Flagged, not yet rewritten. |
| `design-system-spec.docx` | **Mostly current** — missing the "SVG map markers need a 44px hit area" rule the mockup surfaced. |

## Not carried into the repo (deliberately superseded)

- The **AWS architecture doc** and its diagrams — replaced by `design/system-design.docx`, which found the Aurora/batch cost incompatibility and moved to the Tier-1 stack.
- The **original PRD** (July 7) and older capture prototypes — kept out because they predate the recursive discovery model and the corrected scoring formula, and would mislead. History, not reference.
