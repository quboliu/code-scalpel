# 04 验证 —— profile-card 呈现面增强（A+B）

## 单元测试（全 PASS）
- `pkg/analyzer/golang`：`TestRelativizePosition` / `TestRelativizeEdgePositions` / `TestRelativizeNodeFilePaths`（A7+ 边 position 相对化）。
- `pkg/graph/neo4j`：`TestRankKeyFlows` / `TestRankKeyFlowsDeterministicTiebreak` / `TestRankKeyFlowsCapAndEmpty`（去星形排序）。
- `pkg/artifact`：`TestBuildClassDiagramMermaid_Basic` / `_EmptyFailOpen` / `_SameNameDistinctByQN`（类图 + codex P2 回归）、`TestRenderKeyFlowDiagrams_MultiAndCallSites`（多流程+调用点）、`TestFlowEdgeDisplayPosition`、`TestProfileHandler...`（10 节命中）。
- `go build ./...` OK；`go test -race ./pkg/artifact/ ./pkg/graph/neo4j/ ./pkg/analyzer/golang/` 全绿。

## 构建与部署
- `docker compose build worker server frontend` 三镜像 Built；`up -d` recreate worker/generation-worker/server/frontend。
- codex 修复后再 `build worker` + recreate（profile gen 路径）。

## reseed（dogfood 971fb8c1）
- `POST /analyze {force:true}` → analysis job `98ef6ac8` success（含 A7+ 写干净 edge position）。
- profile 重生成 run `1286f379` succeeded（在 codex 修复后的 worker 上）。

## 症状级 live 验证（关键证据，非"代码能跑"）
### 后端（Neo4j 实测 + profile 产物 grep）
- **A7+ 根治泄漏**：CALLS 边 position 74332 条，`/tmp/job` 泄漏 **0**；样例 `pkg/analyzer/registry.go:66:26`（相对）。
- **profile 产物**：10 个 `## ` 章节（含新增「类型关系与数据模型」「对外接口与边界」）；`classDiagram`×1、`flowchart TD`×3、`流程 N ·`×3；`/tmp/job` 泄漏 **0**；调用点 `(JdtAnalyzer).Analyze → (Client).Initialize pkg/analyzer/javajdt/analyzer.go:92`（干净相对，可点击）。
- **codex P2#1 验证**：类图含 `c3["Analyzer"]<<interface>>`、`c4["Analyzer"]<<interface>>`、`c9["Analyzer"]`(struct) —— 三个同名 `Analyzer` 按 QN 正确区分不合并；边 `c9 ..|> c3/c4 : implements`、`c6/c7 --|> c0 : embeds` 正确。
- **BE4 诚实降级**：接口按实现者数排（Tool 55 / worker.Analyzer 12 / analyzer.Analyzer 12 …）；「对外端点」明确「当前证据中未直接确认 HTTP 路由」**不臆造**。

### 前端（puppeteer，结论靠量 DOM）
- `mermaidErr=false`、5 个 `.markdown-diagram-block` 全渲染成 SVG（节点数 28/14/31/31/31）—— **自研 classDiagram/flowchart mermaid 语法真渲染无报错**。
- 三面板布局可见：左 OUTLINE 章节树 / 中正文 / 右「Q&A / DIAGRAMS (5)」+「Open in graph」（FE3-lite 深链）。
- 页内 Q&A 面板存在；`a[href*="/files?"]` 可点击 file:line 链接 31 个；`/tmp/job` 泄漏 0。
- **CONSOLE_ERRORS=0**（两次截图脚本均 0 错误）。

## codex 双门收敛
- 设计门（`codex exec -s read-only`）：BE2/BE5 砍、BE4 改、FE2 同页多面板、契约先行 —— 逐条 rebuttal（含一处 live 推翻 codex 漏判的 edge position 泄漏）。
- review 门（`codex review --uncommitted`）：无 P0/P1，3 条 P2 全接受并修（QN 身份 / :Deleted 过滤 / worker 二进制 gitignore），补回归测试。

## 结论
A（A1 类图+多流程图、A2 页内 Q&A、A3 三面板导航、A4 接口节、A5 图谱深链）+ B（多流程图、scroll-to-line、静态条件出节替代 planner）全部落地并 live 验证。未退化既有能力（五切片 + Go 质量）。
