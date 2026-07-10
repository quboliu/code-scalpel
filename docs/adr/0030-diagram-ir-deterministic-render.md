# ADR 0030 — Reliable AI Diagram Generation: Semantic IR + Deterministic Renderers

Status: **Superseded (2026-07-10, drawio 部分被用户裁决推翻)** · 原 Accepted (2026-06-30)

> **推翻说明（2026-07-10）**：drawio 的 ir_graphviz 管线已整体铲除（task
> 202607101216-draw-agent-root-redesign）。用户裁决：drawio 的产品价值就是
> 自由交互布局，用 Graphviz 定死布局等于自废武功——「要确定性布局我直接用
> graphviz 引擎就好」。drawio 生成唯一路径 = direct（LLM 手写带坐标 mxXML），
> 可靠性靠工业级 prompt 工程（完整规格 + 正例反例 + 输出预算 + 修复协议）、
> 生成类工具专属时间/token 预算与失败协议达成。excalidraw 骨架管线不受影响。

## Context — the root cause

Every engine in the draw-agent today takes the **same** path: the LLM is asked to emit the
*raw, final target serialization*, which streams back as `source.final` and the frontend renders
verbatim. That is fine for terse, forgiving DSLs (mermaid, d2, graphviz, markmap, plantuml) and
**structurally broken** for verbose, strict, coordinate-bearing serializations — **drawio mxXML**
and **excalidraw JSON**.

The design error: **we ask the LLM to do two jobs it is bad at — (a) compute geometry/coordinates,
and (b) hand-serialize a long strict format — and then try to catch the wreckage with validators.**
Both are deterministic machine work. The LLM's real value is the *semantics* (which nodes, which
edges, labels, shapes, grouping).

Intrinsic failure modes of "LLM emits raw serialization" (cannot be prompted away):

| # | Failure | Why intrinsic |
|---|---|---|
| F1 | mxXML truncated past `max_tokens` → unclosed tags → blank canvas | mxXML is ~5–10× the tokens of the same graph as JSON; raising the cap only moves the cliff |
| F2 | Bad escaping / nested quotes in `value="…"`/`style="…"` | model hand-serializes XML attribute strings |
| F3 | geometry as `geometry="x=…"` attribute instead of `<mxGeometry>` child | model guesses serialization shape |
| F4 | LLM-guessed x/y → overlapping/garbled layout | spatial coordinate reasoning isn't what LLMs do |
| F5 | excalidraw arrows without points/bindings; coords mismatch shapes | same as F4 + a v2 bug (below) |

**v2 bug found during design:** `cheatExcalidraw`/`generate_source.go` tell the LLM to emit a
*coordinate-light skeleton* "because the frontend uses `convertToExcalidrawElements`" — but
`components/studio/editors/ExcalidrawBoard.tsx` does **no** such conversion (`parseScene` just
`JSON.parse`s and hands `elements` to `<Excalidraw>`). Prompt and renderer disagree → excalidraw is
broken on two axes.

Industry corroboration (this is the standard conclusion, not a novel one): draw.io's AI guidance
tells generators to **omit coordinates and let draw.io lay out**; the official `drawio-mcp` ships
**post-generation ELK auto-layout**; Excalidraw's official path is
**`parseMermaidToExcalidraw` → skeleton → `convertToExcalidrawElements`**; the validate-and-repair
literature falls back to "a simple graph layout algorithm" because the LLM "might not yield
coordinates". Dominant pattern: **JSON intermediate representation + deterministic renderers.**

## Decision

**The LLM emits semantics, never serialization or geometry. A deterministic backend renders the IR
to each target, computing positions with an in-process auto-layout engine for the positional
targets. The reliable DSLs keep their direct path. (Architecture A executed through engine triage D.)**

### Engine triage

| Engine | Path | Why |
|---|---|---|
| mermaid, d2, graphviz, markmap, plantuml | **keep direct-DSL generation** | terse + forgiving + engines auto-layout; IR cannot represent rich types (sequence/gantt/pie/class/state) — routing them through IR would be a regression |
| **drawio, excalidraw** | **LLM → Semantic IR (no coords) → go-graphviz layout → deterministic renderer** | coordinates are mandatory (the canvas *is* the artifact); validity guaranteed by construction |

The triage line is exactly *"does the engine auto-layout, and is its serialization terse and
forgiving?"* The same IR also renders to mermaid/d2/graphviz (the boxes-and-arrows subset, ~80% of
real requests), enabling engine-switching without regeneration — but rich DSL-native types stay on
the direct path.

### Why definitive
- **Eliminates F1–F5 by construction** (not by validation). No validator can make truncated XML
  whole; a generator that never truncates needs none.
- **Matches every mature tool** (draw.io coord-less + layout, drawio-mcp ELK, excalidraw
  skeleton→convert, the IR-of-JSON literature).
- **Plays to the LLM's strength** (NL→structure) and removes its weaknesses from the trust boundary.
- **Cheap here**: the layout dependency is **already present and proven** — `goccy/go-graphviz
  v0.2.10` (pure-Go via `wazero` WASM, **no CGO, distroless-safe**) is in `go.mod` and already used
  in `pkg/diagramsets/thumbnail.go`. (The existing ELK stack `pkg/graph/layout` is node-worker-only
  and not usable in the API process.)

## The IR (load-bearing contract)

A small **closed** JSON schema for the boxes-and-arrows family. **No geometry anywhere.**

```jsonc
{
  "type": "flowchart|callgraph|architecture|er|class|state|orgchart|mindmap|tree|graph",
  "direction": "TB|LR|BT|RL",            // hint → graphviz rankdir
  "nodes": [
    { "id": "n1",                         // LLM-chosen short id
      "label": "用户下单",                  // plain text; renderer escapes
      "shape": "start|end|process|decision|data|db|actor|component|class|state|note",
      "group": "g1",                      // optional containment
      "style": { "fill": "#dae8fc", "stroke": "#6c8ebf" } }  // optional, closed keys
  ],
  "edges": [
    { "from": "n1", "to": "n2", "label": "是",
      "kind": "arrow|dashed|inherit|compose|assoc|dependency",
      "dir": "forward|none|both" }
  ],
  "groups": [
    { "id": "g1", "label": "服务层", "members": ["n1","n2"], "style": {} }
  ]
}
```

Invariants enforced **by the renderer, not the model**: every `edge.from/to` resolves to a node id
(referential integrity); `shape`/`kind` are closed enums mapped per engine; labels escaped centrally;
ids sanitized.

## Components

### Layout — `go-graphviz`, in-process
IR → DOT (nodes carry shape/size hints, `rankdir` from `direction`, clusters from `groups`) →
`graphviz.Render(..., "plain", …)`. Graphviz **plain** output gives `node name x y width height …`
and edge spline control points — trivial to parse; inches→px ×72. `dot` for hierarchical types,
`neato/twopi` for mindmap/radial. Yields `LayoutResult{ nodes: id→{x,y,w,h}, edges: id→[points] }`.

### New package `pkg/diagramir`
- IR types + JSON schema + validation (referential integrity, enum mapping, one cheap repair).
- DOT builder (IR → DOT).
- Layout runner (DOT → go-graphviz → `LayoutResult`).
- Per-engine deterministic renderers:
  - `renderDrawio(IR, LayoutResult) → mxXML`: base cells `id=0`/`id=1`; each node a `vertex` mxCell
    with a `<mxGeometry x y width height as="geometry"/>` **child** from layout; edges with
    `source/target` + waypoints from splines + `<mxGeometry relative="1">`. **F2/F3/F4 impossible.**
  - `renderExcalidrawSkeleton(IR, LayoutResult) → @excalidraw skeleton` with real x/y/w/h + arrow
    `start.id/end.id`; **frontend hydrates via official `convertToExcalidrawElements`** (fixes the v2
    gap). Backend owns semantics+layout; the official lib owns element internals.
  - `renderMermaid/renderD2/renderGraphviz(IR) → DSL` (no coords; engines auto-layout) — enables
    engine-switch without regen.

### Tool / loop changes (`pkg/agent/tools/drawtools`, `pkg/api/drawchat`)
- Positional engines (drawio/excalidraw) stop using raw `generate_diagram_source`/`modify_*`; they
  produce the **IR** instead.
  - **Interim (P1–P3):** keep the inner `Complete` call but prompt for IR JSON, validate against the
    schema, one cheap repair retry. Far more reliable than mxXML — short, JSON-forgiving payload.
  - **Native (P4):** the LLM emits the IR via forced tool-use structured output. Requires extending
    `pkg/agent` `CompletionRequest` (`types.go:39`, currently `Model/SystemPrompt/UserPrompt`) with a
    JSON-schema/structured-output option, and `ToolParam` (`tool.go`) to allow nested `object`/`array`
    properties. Then the two LLM calls collapse to one.
- `modify_*` for positional engines edits the **IR**, then re-renders.
- **Persistence:** IR becomes the canonical artifact for drawio/excalidraw (stored in the diagram
  record); `source` becomes a derived cache.
- **SSE protocol UNCHANGED** — renderers still feed `source.final`; frontend `drawAgent.ts` untouched.

### Frontend
- `components/studio/editors/ExcalidrawBoard.tsx`: hydrate via `convertToExcalidrawElements`
  (`@excalidraw/excalidraw@0.18.1`, already present).
- `lib/studio/store.ts` engine registry, `components/studio/AiPanel.tsx`, `DrawioBoard.tsx` as needed.

## Keep / retire

**Keep:** SSE vocabulary + `translateLoopEvents`; direct-DSL generate for mermaid (esp. rich types),
plantuml, d2, graphviz, markmap; the d2/plantuml render sidecar; `validate.go`'s mermaid-header /
SQL-DDL / plantuml-pairing / markmap-heading checks; the `chatStreamFilter` fence safety net.

**Retire** (only ever existed to catch raw-mxXML/JSON mistakes that become impossible): `cheatDrawio`;
`cheatExcalidraw` skeleton-format prompt + `excalidrawChartSpecs`/`ExcalidrawChartSpec`;
`validate.go`'s `geometry_as_attr` / `missing_geometry` / drawio well-formedness / excalidraw-JSON
validators **for the generated path** (keep only as defense-in-depth assertions that should never fire).

## Where the LLM stays, and how it's bounded
- **In:** diagram type, nodes, edges, labels, shapes, grouping, direction, minimal style intent.
- **Out:** coordinates, sizes, serialization, escaping, element internals — all deterministic.
- **Bound:** IR is a small closed schema; structured output (P4) guarantees shape; referential
  integrity checked with one cheap repair on *tiny* JSON. Worst case is a *semantic* gap (a missing
  node), never a blank/garbled canvas. **The canvas is always renderable.**

## Convergence corrections (vs. the raw design proposal)
1. **No coordinate-less stop-gap.** It is still a band-aid (the thing we are removing) and only helps
   drawio; go-graphviz is already present, so the proper path is not meaningfully slower. Go straight
   to IR.
2. **Manual-edit round-trip deferred.** v1: AI generate + AI structural modify go through IR
   (re-layout each time); the user's manual board edits are preserved as the live artifact. Full
   IR↔manual-position reconciliation (so an AI modify doesn't clobber hand-moved boxes) is a P2+
   refinement — flagged, not blocking.

## Failure-mode elimination — by construction

| Mode | Old (symptom) | New: eliminated because |
|---|---|---|
| F1 truncation | bigger max_tokens + wellFormedXML | IR ~10× smaller, never truncates; mxXML machine-emitted in full |
| F2 escaping | wellFormedXML reject+retry | renderer escapes all attribute values centrally |
| F3 geometry-attr | geometry_as_attr reject | renderer only emits `<mxGeometry>` children |
| F4 guessed x/y | (none — silently bad) | go-graphviz computes all coordinates |
| F5 excalidraw bindings + no-hydration | (none — broken) | layout + `convertToExcalidrawElements` compute points/bindings |

## Phased plan (drawio FIRST) — full scope P1–P4 approved

- **P1 — drawio via IR (priority):** IR + schema; IR→DOT→go-graphviz→`renderDrawio`; route drawio
  generation through IR; persist IR; retire `cheatDrawio` + drawio validators. Outcome: drawio
  reliable by construction — visible, selectable, annotatable on the v2 canvas.
- **P2 — excalidraw via IR:** `renderExcalidrawSkeleton` + fix `ExcalidrawBoard.tsx` to hydrate via
  `convertToExcalidrawElements`. Retire `cheatExcalidraw`/`ExcalidrawChartSpec`.
- **P3 — IR canonical for the boxes-and-arrows family across mermaid/d2/graphviz:** engine-switch
  without regen; cross-engine visual consistency. Rich mermaid types stay direct.
- **P4 — structured-output hardening:** extend `CompletionRequest` (JSON-schema/forced-tool) and
  `ToolParam` (nested objects); IR becomes native, schema-guaranteed tool args; two LLM calls → one.

New heavy deps: **none** (go-graphviz vendored+proven; `convertToExcalidrawElements` already in
frontend).

## Acceptance discipline
Per the working agreement: codex does the heavy implementation; Claude + codex jointly review; a
phase is accepted only when **both** concur after independent end-to-end verification (deploy to
:4000, real generation actually rendering on the canvas — visible, selectable, annotatable).

## Key files
Backend: `pkg/api/drawchat/{service_unified.go, validate.go}`; `pkg/agent/tools/drawtools/{generate_source.go,
modify_source.go, prompts.go, helpers.go}`; `pkg/agent/{types.go, tool.go}`; existing
`pkg/diagramsets/thumbnail.go` (go-graphviz usage reference); **new** `pkg/diagramir/`.
Frontend: `lib/studio/drawAgent.ts` (unchanged), `lib/studio/store.ts`,
`components/studio/AiPanel.tsx`, `components/studio/editors/{ExcalidrawBoard.tsx, DrawioBoard.tsx}`.
