# Studio

The global creation workspace where you author draft-stage Documents and Diagrams
before publishing. Studio owns the *creation capability* (type-aware editors + canvas +
the Canvas-annotation→AI loop), not a catalog of assets.

## Language

**Studio**:
The global, codeset-free creation workspace — a folder tree of drafts (left) + a
type-aware editing Canvas (center) + an AI co-creation panel (right). Home of the
richest creation capability.
_Avoid_: "Workbench" (that's the Code view), "the editor page".

**Creation capability**:
The reusable, storage-agnostic editing layer — per-type editors, the rendering Canvas,
the Annotation overlay, and the annotation→AI loop. Hosted fully by Studio; reused
(scoped) by a Codeset's Space.
_Avoid_: "the editor" (too vague).

**Draft**:
An unpublished work-in-progress (a Document or a Diagram) living in Studio. Becomes a
published face only via Publish.
_Avoid_: "asset", "article" (those are the published faces).

**Publish / published face**:
The action that freezes a Draft's current revision into the public snapshot surfaced by
Articles (documents) / Diagrams (diagrams). Articles & Diagrams ARE the published state.
_Avoid_: treating Articles/Diagrams as separate authoring surfaces.

**Canvas**:
The center pane (tabbed): a *type-aware editing surface* that swaps editor by the opened
file's type — NOT one infinite mixed-block canvas (model A, not AFFiNE-style B). Three
editor families, each with its own mode toggles:
- **Markdown** → 源码 / Live Preview / 阅读视图.
- **DSL diagrams** (mermaid / d2 / markmap / graphviz / plantuml) → 源码 / 预览.
- **Visual boards** (excalidraw / drawio) → 编辑 / 预览.
_Avoid_: "infinite whiteboard" for Studio as a whole.

**Annotation overlay**:
A shared transparent layer above whatever editor the Canvas mounts. Four tools:
**光标 Selector** (pick a semantic object via the editor's own API), **框选 Marquee**
(rectangular region), **画笔 Pen** (freeform region), **评论 Comment** (attach text to the
mark). Produces a Capture bundle and a "发送给 AI" action.
_Avoid_: per-editor bespoke selection.

**Canvas annotation**:
A mark on Canvas content (text range / diagram element / freeform region) plus the
user's comment, used to scope a targeted AI edit. Distinct from **Code Annotation**
(anchored to codeset source lines).
_Avoid_: "annotation" unqualified.

**AI panel ("小艾")**:
The right pane: a context-aware assistant. Takes the active file + any Capture bundles +
**references** (other tree files / selections, added via ⌘L or @), runs **quick actions**
(润色 / 扩写 / 转图表 / 修复语法 / 总结), and returns an edit shown as a card with
**一键应用 / 忽略**; on accept the Canvas re-renders ("✓ 已应用到画布").
_Avoid_: "chat" (it is an edit loop, not just Q&A).

**转图表 (cross-type generation)**:
A quick action where the AI turns a selection in one file into a *new* file of another
type (e.g. Markdown outline → a mermaid Diagram). Produces a new tree node, not an
in-place edit.
_Avoid_: treating every AI action as edit-in-place.

**Workspace tree**:
The left pane: a per-user, drive-like folder tree holding all Drafts of every type
(Markdown + every diagram engine + uploaded assets), with a storage quota. Backed by a
user-scoped `studio_node` tree overlaid on `documents`/`diagrams` (option B, ADR-0005);
the frontend reaches it only through the storage-agnostic `StudioStore` adapter.
_Avoid_: "collection" (that is the flat document grouping), "Space" (codeset-scoped).

**Capture bundle** ("给足"):
What one Canvas annotation sends to the AI — *additive, not either-or*: the image crop
whenever the selection is visual (the user's pen marks burned in), the semantic mapping
whenever resolvable (element id / source span), and the referenced text/code verbatim
when selected. Fill every representation available; favour completeness over token
frugality. Always accompanied by the full (or windowed) source as the edit target.
**Capability-aware (ADR-0006):** the image is the *bonus* tier — sent only when the active
model is vision-capable. The *floor* (always, no vision) is full source + comment +
semantic/text resolution, incl. best-effort geometric→text for freeform marks (what
text/elements lie under the circle/box). Vision is strictly required only for a freeform
region over pixels with NO resolvable semantics. Source-backed content (markdown + every
DSL diagram) resolves to text, so the no-vision path covers nearly all real cases.
_Avoid_: "semantic-first with image fallback" — rejected; it is a union, not a priority.
Also avoid treating vision as a hard dependency.

## Relationships

- A **Draft** becomes a **published face** via **Publish**; galleries surface the
  published revision, Studio edits the draft revision (one record, two revisions).
- **Space** is a special case of the **Creation capability**, scoped to one Codeset;
  global Studio is richer.
- A **Canvas annotation** produces a **Capture bundle** sent to the AI panel; the AI
  returns an edit (source / diff) the user accepts or rejects, then the Canvas
  re-renders.

## Flagged ambiguities

- "Workbench" — resolved: **Studio** is this surface; the code-reading surface is the
  **Code view**.
- "Canvas" — resolved: type-aware center editing surface (model A), not AFFiNE-style
  mixed-block canvas (model B).
- Backend gap (discovered live): the LLM message layer is **text-only today**
  (`generation.ChatMessage.Content` is a `*string`; Anthropic blocks are
  text/tool_use/tool_result, no image). The "给足/有图带图" Capture bundle needs a
  bounded backend extension to carry image parts — Anthropic models support vision, so
  it is wiring, not a model limit. The prototype's hero interaction (circle a region on
  a whiteboard → AI) *requires* this, so images are treated as core, not optional.
  → backend request.
- **Workspace tree storage — RESOLVED (option B, ADR-0005).** A user-scoped `studio_node`
  tree overlaid on `documents`/`diagrams`; Drafts are `documents`/`diagrams` rows from
  birth, Publish is a visibility flip. Rejected: generalizing codeset-scoped
  `project_space` (its scope unit is the project — N per user fights one drive), and a
  fresh independent store (duplicates machinery). Reversible via the `StudioStore`
  adapter; the only future cost is migrating the thin folder layer, never the content.
- A visual prototype exists at `~/WorkSpace/DataVolume/pics/创作工作台与AI协同设计.zip`
  (`创作工作台.dc.html`); it locks the 3-pane layout, the modes, the four annotation
  tools, and the AI apply/ignore loop.
