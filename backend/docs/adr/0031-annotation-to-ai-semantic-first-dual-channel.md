# ADR 0031 — Annotation-to-AI: Semantic-First Dual Channel (drawio drops screenshots)

Status: Accepted (2026-06-30) · Complements ADR 0030 (IR + deterministic render) · Builds on ADR 0029 (code annotation as a first-class object) · Supersedes the image-only annotation pipeline (the one that silently degraded to near-empty text)

## Context — the root cause

The Studio canvas carries a unified annotation overlay (光标/框选/画笔/评论). When the user marks a
region and sends it to the draw-agent, the AI's reply is "牛头不对马嘴" — completely off-topic.

The pipeline we shipped made **one fragile channel the sole carrier of meaning**: it tried to export
a PNG of the drawio canvas, burn the marks onto it, and send *only that image* to a vision model.
When the export failed it **silently degraded to a text-only request that carried no information
about what was marked**, so the main model got essentially just the user's note ("这个是啥意思") with
no referent, and hallucinated a fresh generation instead of acting on the mark.

Live evidence (DB, 2026-06-30):

| Evidence | Finding |
|---|---|
| `diagram_sets.source` of `postgresql架构图` | `data:image/svg+xml;base64,…` (49 KB) — **not mxXML**. The export output leaked into the persisted source, so drawio loads it and shows **"Not a diagram file"** → board never renders → export is then impossible. |
| `diagram_sets.source` of `pg架构图` (IR-rendered) | valid `<mxfile…>` (17 KB) — clean, confirms ADR 0030's renderer is fine. |
| `agent_sessions.input->>'query'` of failed sends | **no `【画布批注理解】` block** → the backend received no grounded annotation context at all. |

### What a mature product does (open-design, Apache-2.0 v0.11)

`open-design` solves the identical problem with a **dual-channel, semantic-first** design
(`PreviewDrawOverlay.tsx`, `comments.ts`, `ChatComposer.tsx`):

- **Semantic/text channel — PRIMARY, always sent.** Each mark becomes a structured
  `<attached-preview-comments>` block: `elementId`, `label`, **`currentText`** (the actual content
  under the mark), `position` (x y WxH), `computedStyle`, the user's note, plus a **hard-scope
  instruction** ("change ONLY these elements; for visual marks inspect the screenshot"). Works with
  **zero vision**.
- **Visual/image channel — best-effort enhancement, OPTIONAL.** A composited PNG (preview snapshot +
  marks burned in). If the snapshot fails, the send still goes out on the semantic channel.
- **Normalized [0,1] mark coordinates** → marks composite onto *any* snapshot size, perfectly
  aligned (no stretch-misalignment).
- **Fail-loud, never silent.** Bitmap-only mark + snapshot failed → **block** with a warning;
  note present + snapshot failed → send without the image but warn "sent without screenshot." The
  user always knows what the agent received.

The decisive lesson: **open-design never makes the image the carrier of *which* element.** The
"which" travels as structured text; the image only lets a multimodal model *look at* the region.
We had it inverted.

### Why drawio vision is intrinsically hard (and excalidraw is not)

drawio in Studio is a **cross-origin iframe** loaded from `embed.diagrams.net`. The browser's
Same-Origin Policy seals it:

1. **We cannot read inside it** — not its DOM (the SVG it drew), not its canvas pixels, not its
   current zoom/pan. The only channel is `postMessage` with drawio's fixed embed protocol
   (`load`/`save`/`export`/…). That protocol has **no "screenshot the current viewport"** message
   and **no "user selected this cell"** event.
2. **Two unrelated coordinate systems.** Our overlay marks are in **container/viewport pixels**
   (what the user sees, at their zoom/pan — which we can't read). drawio's `export` returns the
   **entire diagram** in **diagram coordinates**, not the visible viewport. The transform between
   them is unknown → stretching the export to the container lands the mark on the wrong node.
3. **The round-trip is flaky** (async, init-timing dependent, barely works headless), and its output
   has been **leaking into the persisted `source`** (the corruption above).

**excalidraw is the opposite:** it is a same-origin React component; its `<canvas>` lives in our own
DOM. We read its pixels directly (`canvas.toDataURL()`) in the **same** coordinate space as the
overlay → reliable capture, aligned marks. The difference is "our own element" vs "a sealed foreign
iframe," not algorithmic cleverness. (open-design avoids the wall because its previews are HTML *it*
controls, with an injected snapshot/inspection bridge — a controllable surface.)

### Key insight: position/layout/size/style are structured *data*, not visual *perception*

mxXML holds every node's `mxGeometry x/y/width/height` and `style` (color, stroke, font, fill) as
**exact numbers/strings**, persisted client-side. Therefore "move right 100px", "make it green",
"align A and B", "increase spacing", "relayout vertically" are **geometry/data operations**, and the
data path is **more precise than a vision model**, which would have to *eyeball* pixels. Professional
tools (Figma plugins, drawio itself) edit position via object x/y/w/h, never "look at the image and
nudge." Vision's correct job is **unstructured** input (a photo, a freehand sketch, "how does this
region feel"), not exact structured editing.

## Decision

**Annotation→AI uses a semantic-first dual channel. The semantic/text channel is the primary,
always-present carrier of *what was marked*; the visual/image channel is an optional enhancement,
used only where a faithful, aligned capture is actually possible. drawio drops the screenshot channel
entirely and relies on semantics. Position/layout/size/style edits are driven by structured data
(mxXML for coordinates+style, IR+go-graphviz for relayout — ADR 0030), never by vision.**

### Channel A — Semantic/text (primary, always sent, vision-independent)

For **every** surface, a mark resolves to a structured annotation-context block prepended to the
query (the `【画布批注理解】` block), modeled on open-design's `<attached-preview-comments>`:
per-mark `id`, `label`, content/`currentText`, normalized `position`, the user's note, and a
hard-scope instruction. Resolution per family:

| Family | How the mark resolves to semantics |
|---|---|
| markdown | CM6 coordinate → source text under the mark (existing `resolveSelection`) |
| dsl (mermaid/d2/graphviz/markmap/plantuml) | hit-test rendered `svg text` nodes (existing) |
| **drawio** | parse the client-held **mxXML**: node ids + labels (+ geometry/style); send the node list and, where the view transform is knowable, the specific node(s) the marked region covers |
| **excalidraw** | scene elements + best-effort canvas capture |

### Channel B — Visual/image (optional enhancement, reliable-capture surfaces only)

| Surface | Image channel |
|---|---|
| **drawio** | **dropped** — cross-origin, unreliable, misaligned; semantics is exact and superior for structured diagrams |
| excalidraw, freehand sketch, pasted image | best-effort same-origin canvas capture → vision grounding when a vision model is available |

Marks are stored in **normalized [0,1]** coordinates so any capture composites aligned. The image is
**never** required; if it can't be produced, the send proceeds on Channel A.

### Data path vs vision (the division of labor)

| Intent | Source of truth | Mechanism |
|---|---|---|
| style (color / stroke / font / fill) | mxXML `style` | edit style of the resolved node id |
| size (scale a node) | mxGeometry `width/height` | edit numbers |
| absolute position (move by Δ / to a corner) | mxGeometry `x/y` | edit numbers |
| relative position / distance / alignment | the nodes' x/y/w/h | pure geometry once ids are locked |
| layout / relayout / direction / grouping | **IR + go-graphviz** (ADR 0030) | deterministic re-layout |
| subjective aesthetics ("too cramped", "ugly palette") | — | **genuine gap**; even a vision model only guesses; defer to the human |
| empty-region / cross-node spatial intent | normalized mark + all node coords | reconstruct from geometry; ambiguous cases are the residual gap |

### Fail-loud, never silent

If a send carries a mark but neither a semantic resolution nor an image can be produced, surface a
clear blocking message to the user — never send a context-free request that yields a confident-wrong
answer.

### Source integrity

Export output (SVG/PNG/dataURL) must **never** reach `onChange`/`onSave`. Only mxXML
(`<mxfile…>`/`<mxGraphModel…>`) is ever persisted as a drawio node's `source`. (This both fixes the
"Not a diagram file" corruption and is a precondition for the semantic path, which reads that mxXML.)

## Consequences

**Positive**
- Annotations work with **zero vision** — the common case (no multimodal model configured) is now the
  reliable path, not a silent failure.
- Position/layout/size/style edits become **exact** (data) instead of eyeballed (vision).
- Removes the flaky cross-origin export and its source-corruption blast radius.
- Honest UX: the user always knows what the agent received.

**Negative / accepted gaps (stated, not hidden)**
- drawio loses "let a multimodal model glance at the rendered image" — low value for structured
  diagrams, and the data path covers the structured intents better.
- Two residual gaps the data path can't fully serve: **pure subjective aesthetics**, and **ambiguous
  empty-region / cross-node spatial intent**. Both are defer-to-human or best-effort-from-geometry;
  neither is reliably solved by vision either.
- Exact drawio box→node mapping needs the view transform, which a cross-origin embed doesn't expose;
  until/unless that's available, drawio sends the full node list (+ normalized region) rather than a
  single pinpointed node. This is a graceful, still-useful floor.

## Implementation note

Heavy build delegated to codex; Claude + codex jointly accept (acceptance valid only on consensus).
Frontend: normalized marks; `resolveSelection` gains a **drawio (visual) branch** that parses mxXML;
`AiPanel`/`CanvasPane` build the semantic block for all families and fail loud; drop the drawio
export path; guarantee export never writes back `source`. Backend: accept the structured annotation
context and prepend the `【画布批注理解】` block independent of vision; keep vision grounding only when
an image is actually present.

## Revision (2026-06-30) — A′: controlled SVG hit-layer supersedes drawio's text-only path

The text-only drawio path above (node list + 9-grid direction, no image) shipped and was tested live:
the user boxed **Postmaster**, the AI answered **Backend + Stats Collector**. Root cause confirmed in the
DB: the semantic block itself was correct (direction `上中`, full node list), but the model ignored it,
mined the **absolute mxGeometry coordinates** from the `source` block in the query, and compared them
against the **normalized-percentage** marquee — two incompatible coordinate systems — producing a
pseudo-precise wrong answer. Patching that with a prompt ("don't compare coordinates") or a backend
9-grid soft-hit is a band-aid: the missing piece is the **view transform** (container↔diagram), which a
cross-origin `embed.diagrams.net` iframe does not expose.

Reviewed jointly (Claude + codex). Consensus + POC-proven decision:

**A′ — render drawio through its official SVG export into a host-controlled hit-layer; the embed iframe
becomes a pure editor.** drawio's SVG export wraps every cell's `<g>` with `data-cell-id` **by default**
(verified: local `drawio -x -f svg` on our mxXML emitted `data-cell-id="opt|pln|exe|e1"` for nodes *and*
edges; official embed docs confirm — wrapper group "already carries `data-cell-id`", plus optional
`embedCellMetadata=true` mirrors cell attrs as `data-meta-*`, `export selection=true`, and responses
carry `bounds/modelBounds/scale/translate/containerSize`). The host renders that SVG (sanitized) as the
display + annotation surface; the overlay marquee hits `[data-cell-id]` groups via
`getBoundingClientRect` overlap → **authoritative cell id + label**, same-origin, zero cross-origin,
exact. This converges mermaid/d2/graphviz/drawio onto one "hit a DOM/SVG element" mechanism. SVG source:
a backend drawio export service (arm64 `drawio` CLI proven to render SVG with cell ids) with
`sourceHash→svg` caching; the embed iframe opens only for deep editing, saves back mxXML, re-renders the
SVG. Annotation transport carries `targets:[{cell_id,label,kind,bbox,confidence}]`; the backend grounding
puts the resolved cell id/label **before** any region hint and treats it as authoritative; **no resolved
targets → fail loud / ask the user to re-select**, never let the model guess from mxGeometry. Screenshots
become an optional visual aid (precise hit no longer depends on them).

Corrections to the earlier analysis, caught in review:
- The embed protocol *does* expose partial view state (`bounds/scale/translate`) and `data-cell-id` — it
  is just not a reliable *live* selection/viewport *event* contract, so it can't drive overlay hit-testing
  by itself.
- "Self-render SVG" must mean **official drawio export**, not a hand-written mxXML→SVG renderer (drawio's
  shape / style / lane / HTML-label / edge-routing space would make a self-renderer a maintenance trap).
- A backend 9-grid soft-hit is unreliable *only* against the cross-origin embed; inside a host-controlled
  SVG with a fixed viewBox, geometric hit-testing is exact.
