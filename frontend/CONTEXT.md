# Code Scalpel 前端领域上下文

本文件补充前端交互、Studio Canvas、批注与图谱呈现语义。跨前后端的产品词只由根 [`../CONTEXT.md`](../CONTEXT.md) 定义；导航见 [`../CONTEXT-MAP.md`](../CONTEXT-MAP.md)。

## Studio 创作交互

**Creation capability（创作能力层）**
与存储无关的类型化编辑能力，包含按文件类型切换的 editor/renderer、Canvas、Annotation overlay 与批注到 AI 编辑回路。完整能力由 Studio 承载，Codeset Space 通过另一个存储 Adapter 复用其中的编辑面。
_Avoid_: 用笼统的“编辑器”指称整个能力层。

**Workspace tree（个人工作区树）**
Studio 左栏的用户级文件夹树，组织草稿态 Document 与 Diagram。前端消费平铺 `StudioNode[]` 并组装层级；内容仍由 Document/Diagram 资产保管。
_Avoid_: Space（Codeset-scoped）、Document collection（平铺分组）、把上传素材能力当成当前 StudioNode 的已有 kind。

**StudioStore（Studio 存储契约）**
Creation capability 访问树与内容的前端 Port。个人范围默认由 `RealStudioStore` 连接 `studio_nodes` API；`NEXT_PUBLIC_STUDIO_REAL=0` 时才使用内存 `MockStudioStore`；Codeset 范围由 `SpaceStudioStore` 适配 project Space。UI 不应绕过该 Port 直接分支后端表或端点。

**Canvas（类型化画布）**
Studio 中栏对当前文件的编辑与呈现面。Canvas 依据文件类型切换 editor family，不是把所有内容放入同一张无限混合白板。

**Editor family（编辑器族）**
当前 `StudioStore` 契约将 Canvas 分为三族：

- `markdown`：Source / Live / Reading。
- `dsl`（Mermaid、D2、Markmap、Graphviz、PlantUML）：Source / Preview。
- `visual`（Excalidraw、Draw.io）：Edit / Preview。

**Annotation overlay（批注覆盖层）**
位于当前 Canvas editor 上方的共享透明交互层，提供 Selector、Marquee、Pen 与 Comment 等批注工具。各 editor 可提供自己的语义命中 Adapter，但不应各自复制一套批注生命周期。

**Canvas annotation（Canvas 批注）**
对 Canvas 内容的文本范围、图元或几何区域留下的 mark 与用户评论，用来限定一次 AI 修改。它与锚定 Codeset 源码行的 **Code Annotation** 是两种对象。
_Avoid_: 不加限定地只写“annotation”。

**Capture bundle（批注上下文包）**
一次 Canvas annotation 发给 AI 的加法式上下文：编辑目标 source、用户 comment、几何 mark，以及所有可解析的语义目标/选中文本；只在可靠且坐标对齐的 surface 上附加图像。语义/文本通道是必有 floor，图像是可选增强；若既无语义解析也无可用图像，必须 fail loud，不发送脱离指代对象的请求。
_ADR_: [`../backend/docs/adr/0031-annotation-to-ai-semantic-first-dual-channel.md`](../backend/docs/adr/0031-annotation-to-ai-semantic-first-dual-channel.md)。
_Implementation status_: `src/lib/studio/captureBundle.ts` 当前 helper 只组装 source、geometry、comment 与可选 `selectedText`；Excalidraw 图像由 `AiPanel` 另行附加。不得由本定义推断 semantic target、image 或所有 editor Adapter 已完整实现。

**Studio AI panel（Studio AI 面板）**
Studio 右栏的文件感知编辑表面，消费当前 source、Capture bundle 与引用，返回可验证、可应用或忽略的编辑结果。它是创作回路，不是只回答问题的通用 chat box。

**Cross-type generation（跨类型生成）**
AI 从一种文件的选中内容产生另一种类型的新文件，例如从 Markdown 大纲生成 Mermaid Diagram。它产生新 StudioNode，不是对原文件原地覆写。

## 图谱呈现语义

**Graph View Variant（图谱视图变体）**
同一 Codeset graph 在同一语义世界坐标、实体索引与关系真源上的不同表现形态。`graph`、`map` 与 `cards` 是 Visual view 子视图，不是三份图数据。
_ADR_: [`../backend/docs/adr/0027-graph-view-variants-same-route.md`](../backend/docs/adr/0027-graph-view-variants-same-route.md)。

**View Projection（视图投影）**
某一 Graph View Variant 为可读性做的前端布局转换，例如 cards 的矩形卡片避让、尺寸和文字排版。投影可以调整呈现，但不得改变实体身份、关系邻域、Package Island 归属或 RelationshipPath 事实。
_Avoid_: 把 cards 投影当成第二套 canonical graph layout。

**In-Card Reveal（卡片内显现）**
symbol 等细粒度内容在同一大地图、同一 File Card 内随 zoom 或选中状态显现的 LOD 行为。它不是路由跳转、drill-in 或新子图布局。

**File Card（文件卡片）**
cards 视图中 file 在大地图上的默认可读实体。卡片承载摘要阅读；完整源码、完整 symbol 列表、详细 RelationshipPath 与长文解释属于侧边信息面。

**Package Island（包岛）**
按 package/scope 归属和关系邻域形成的文件组织层。它是语义分组的呈现，不是仅为卡片避让而临时产生的 cluster。
_ADR_: [`../backend/docs/adr/0026-relation-driven-package-islands.md`](../backend/docs/adr/0026-relation-driven-package-islands.md)。

**Scope（文件归属域）**
文件由语言或构建语义识别出的 package/module 归属，是 Package Island 的一级输入。无法从结构归属的文件为 Loose File，可由关系邻域安置；既无 Scope 也无关系时才落入 `Loose Files` 兜底分组。

**LOD level（细节层级）**
由相机缩放和选中状态决定当前显示的 package、file、symbol 与道路细节。LOD 只改变呈现密度，不改变实体身份、RelationshipPath 或语义坐标。

**Road Highlight（道路高亮）**
将选中实体的一跳 RelationshipPath 投影到已有 RoadSegment 图层的交互状态。未被当前路径经过的公共路不应被高亮；符号/file/package 级道路是同一关系路径的不同 LOD，不是两套关系。

**Relationship Info Panel（关系信息框）**
选中 symbol、file 或 package 后的侧边阅读面，用于展示实体详情、指标、语义关系与 RelationshipPath。它消费后端关系/路网产物，不在前端重建一套关系真源。

## 当前实现锚点

| 语义 | 当前源码锚点 |
| --- | --- |
| Studio shell / scope | `src/components/studio/StudioShell.tsx`、`src/lib/studio/scope.ts` |
| StudioStore / tree | `src/lib/studio/store.ts`、`getStore.ts`、`realStore.ts`、`spaceStore.ts` |
| Canvas / editor family | `src/components/studio/CanvasPane.tsx`、`src/lib/studio/store.ts` |
| Annotation / Capture bundle | `src/lib/studio/annotations.ts`、`captureBundle.ts`、`src/components/studio/AiPanel.tsx` |
| 图谱视图路由 | `src/app/(dashboard)/codesets/[id]/`、`src/modules/codesets/` |
| 图谱呈现契约 | `../backend/docs/adr/0023-0027` 与对应 API 类型 |

## 维护规则

- 本文件定义交互语义，不用于宣称功能已完成；产品能力验收以当前源码、Vitest、Studio ST 与真实栈产物为准。
- 新 editor 必须适配共享 Creation capability 契约，不得在调用点复制一套树、批注或 AI 传输逻辑。
- 图谱视图可自由改善呈现投影，但语义坐标、实体身份和 RelationshipPath 仍属后端产物。
- 任何 ADR 编号必须指向当前仓库内的真实文件；不得把历史 task 中的局部决策号写成正式 ADR。
