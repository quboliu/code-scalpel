# 02 现状分析 —— profile-card 呈现面增强（A+B）

> 实施前对 profile 生成内核、图谱 schema、前端阅读器的现状核查（含 live Neo4j 实测）。

## 后端生成链路（现状锚点）
- `pkg/artifact/handlers.go ProfileHandler.Handle`：load 证据 → 预算确定性图（archDiagram/flowDiagram）→ `profileComposer.Compose` → 发布 markdown。
- `pkg/artifact/profile_compose.go`：声明式 `sectionSpec`（原 8 节）+ 有界并发（maxConc=3）+ 确定性附图（`needsDiagram`/`needsFlowDiagram` → LLM 正文后程序附 mermaid，LLM 被禁止自绘）。`ensureSectionHeading` 强制 canonical `## 标题` —— **前端大纲树契约的根**。
- `pkg/artifact/neo4j.go LoadProjectEvidence`：装配 `ProjectEvidence`（packages/relations/hotspots/coupling/complexity/keyflows）。`readableCallName` 化 qn 为可读节点名。
- `pkg/artifact/mermaid.go`：`buildPackageGraphMermaid`（flowchart LR）、`buildCallChainMermaid`（flowchart TD），确定性、去重、上界、fail-open。
- `pkg/graph/neo4j/analysis.go`：`GetKeyFlows`（高扇出 root + 调用链边）等只读有界查询。

## 图谱 schema 实测（dogfood 971fb8c1，live Neo4j）
- **类型节点**：Struct 1122 / Interface 82 / NamedType 62 / TypeAlias 11 / Field 5467 / Method 2279 / Function 1606。
- **类型关系边**：DEFINES 18336（struct→field/method、func→param）、DECLARES 6158（file→entity）、FIELD_OF_TYPE 969、IMPLEMENTS 200、EMBEDS 9。无 EXTENDS（Go）。
- **Struct→成员**：`Struct -[:DEFINES]-> Field`（字段，含 `type_name`）、`Struct -[:DEFINES]-> Method`（方法）。可出类图成员。
- **接口方法不建模为边**：Interface 节点**零出边** —— 接口方法不以 DEFINES/CONTAINS 连接到接口节点。→ 类图接口框只能显 `<<interface>>`+关系；BE4 接口刻画改用**实现者数（IMPLEMENTS 入度）**这一可得且更有意义的信号（Tool 55 实现者 / Analyzer 12 / Exporter 12）。
- **CALLS 边 position**：edge `Properties["position"]` 存在（in-repo 覆盖率 99.3%，2430/2447），格式 `file:line:col`。
- **无 Route/Endpoint/HTTP label**（Go）：IR 无路由节点（与 codex 设计门一致）→ 对外 API 以导出符号面为图谱真相，路由细节交检索+LLM 引用。

## 实测推翻的隐患（codex 只读沙箱看不到）
- **edge `position` 携带 A7 沙箱泄漏**：值形如 `/tmp/job-<uuid>/source/pkg/queue/listener.go:175:13`。A7（`relativizeNodeFilePaths`，ir_converter.go:485）只相对化了**节点 file**（已干净，如 `cmd/server/main.go`），**漏了 edge position**。若直接渲染 position 即把沙箱路径泄进 profile。→ P0-a 扩 A7 根治。
- **调用链星形双成因**：① root 选择按 `fanout DESC` 选纯广度入口；② SSA 对动态分派过度解析出 runtime 幽灵 callee（initP384/mProf_PostSweep，file 为空，已被边遍历的 `coalesce(d.file)<>''` 挡在渲染外，但**污染了 root 的 fanout 排序**，listenOnce fanout=937 虚高）。→ P0-b：fanout 只数 in-repo callee + Go 侧按真多层链路挑。

## 前端阅读器（现状锚点，FE 流改造对象）
- `web/app/src/app/(dashboard)/codesets/[id]/page.tsx ProfileCardReader`：左大纲树（`extractMarkdownHeadings`/`buildOutlineTree`）+ 单内容滚动 + active heading + 高亮跳转。
- `web/app/src/components/doc-collection/MarkdownView.tsx`：remark + mermaid 渲染 + `file:line` linkify（`fileLinkBase` prop）。
- `web/app/src/app/(dashboard)/codesets/[id]/files/page.tsx` + `monaco-viewer.tsx`：读 `?path=&line=&col=`；**实测 `highlighted-line` 类无 CSS 定义 → 原"高亮"只滚不亮**（FE4 修）。
- QA 通路：全局 zustand `useTaskStore.startQATask` → `POST /projects/:id/graph/qa`（SSE，hybrid_retrieve）。FE1 直接复用，不新建后端。
