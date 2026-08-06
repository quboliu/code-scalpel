# 03 设计 —— profile-card 呈现面增强（A+B，两并行流）

> 背景：profile 五切片 + Go 图谱质量已闭环；对标评测（`../202606220232.../06-benchmark-eval.md`）判定我方综合 3.95 略胜，短板集中在呈现面 C（可读性 3.60）+ D5（页内 Q&A）。本任务补 A（呈现面）+B（增强），分 BE/FE 两流并行，codex 设计/审查双门把关。延续「图谱即真相、确定性出图、研发期重构优先、症状级验证」。

## 现状锚点（复用，不重写）
- 生成内核：`pkg/artifact/profile_compose.go`（profileComposer + 声明式 sectionSpec 8 节 + 有界并发 + 确定性附图）、`handlers.go`（编排）、`neo4j.go`（LoadProjectEvidence + GetKeyFlows）、`mermaid.go`（确定性 mermaid 渲染：buildPackageGraphMermaid/buildCallChainMermaid）。
- 图谱查询：`pkg/graph/neo4j`（GetPackageGraph/GetProjectInsights/GetCallees/GetKeyFlows/GetTypeHierarchy? 待确认）。
- 前端：`MarkdownView`（remark + 确定性 file:line linkify + mermaid 渲染）、`ProfileCardReader`（大纲树 + 滚动容器）、文件查看器 `files/page.tsx`（?path=&line=）。已有 Agent QA loop（unified QA runner）+ 图谱可视化画布。

---

## Stream BE（后端生成）

### BE1 · UML 类图（A1，补 B1/C4）
- 查询：用图谱类型关系（Struct/Interface + Field + Method + EXTENDS/IMPLEMENTS/DEFINES）出**确定性 mermaid `classDiagram`**。先确认是否已有 GetTypeHierarchy；无则新增有界查询（按热点/复杂度选 top-N 类型，含字段/方法/继承实现边）。
- 渲染：新增 `buildClassDiagramMermaid`（复用切片1 去重/上界/fail-open/ID 消毒模式）。注入「主要模块」或新「类型/数据模型」节，确定性附图。

### BE2 · 真时序图（A1，补 B1）—— **设计风险点，请 codex 重点评**
- 诉求：mermaid `sequenceDiagram`。**难点：CALLS 边无时序序**，真时序需调用点顺序。
- 候选 a：从 SSA/CFG 取调用点行号顺序近似消息序（最忠实但需 analyzer 侧支持，可能要新 facts）。
- 候选 b：仅用调用链 BFS 顺序渲染 participants=类型/包、messages=调用，**标注「结构序非执行序」**（诚实，但弱）。
- 候选 c：**放弃严格时序图**，把精力转 BE3 把调用链图从"单源星形"改成"多层真链路"（评测也批了星形）。
- 倾向：c+b 折中（多层调用链 + 可选近似时序并诚实标注）；codex 定夺是否值得做候选 a。

### BE3 · 多流程图 + 调用链去星形（B + A1，补 C4）
- GetKeyFlows 已返回多条 → 注入 2-3 条关键流程图（体量上界）。
- root 选择改进：不只按 fan-out（产生星形），优先选有**深度链路**的入口（main / 高 betweenness），depth≥2 展示真层级。

### BE4 · 接口/数据模型节（A4，补 A1/B4）
- 新 sectionSpec「接口与边界」（对外 API/端点 + 外部集成）、「数据模型」（关键 struct/proto + 关系）。
- 证据：图谱类型/字段 + 检索；**风险：Go HTTP 路由/API 端点图谱未必有好 facts**（请 codex 评是否靠检索补、还是降级为"导出符号清单"）。

### BE5 · 自适应大纲 planner（B，补 A 深化）
- 可选 planner LLM pass：据图谱证据动态决定章节集 + 该深挖哪些模块（DeepWiki 式自适应）。fail-open 回退现固定 8 节。与现 sectionSpec 关系：planner 输出 section 列表（可含动态 deepdive-per-module），composer 据此生成。
- **风险**：动态章节可能破坏前端大纲树契约（## 标题解析）+ 不确定性。codex 评：值不值、如何保契约。

---

## Stream FE（前端）

### FE1 · 页内 Q&A（A2，补 D5——唯一被全碾压项）
- profile 阅读页嵌 Q&A 面板，复用既有 unified QA runner / hybrid_retrieve；答案带 file:line（复用切片5 linkify）。
- 形态：ProfileCardReader 右侧/底部加可折叠问答区，或独立 tab。**风险**：流式 + 状态管理 + 与现有 QA 页复用边界。

### FE2 · 多页可导航 wiki（A3，补 A2/C5——最大单项）
- 8 章节 → 层级 TOC 多面板：左模块导航 + 内容区 + 右锚点。复用现大纲树（已 extractMarkdownHeadings/buildOutlineTree），升级为可切换面板/锚点跳转。
- **风险**：最大前端改动；保契约（## 标题）；避免退化现有滚动阅读。倾向"同页多面板 + 钻取"而非真多路由（轻、不破坏单文档产物）。

### FE3 · 交互图（A5，补 C4）
- 架构图/依赖图从静态 mermaid 接已有图谱可视化画布，点节点跳转/展开。复用现 graph 画布组件。**风险**：mermaid → 交互画布的数据桥接 + 与确定性图谱图的一致性。

### FE4 · scroll-to-line（B 收尾，补切片5）
- 文件查看器 `files/page.tsx` 读 ?line=N 后滚动+高亮目标行（查 line 消费时序，等内容/编辑器 ready 后 scroll）。小、收尾。

---

## 兼容/回滚/验证（通用）
- 全部增量、fail-open；保前端大纲树 `## 标题` 契约；确定性图不靠 LLM 画。
- 回滚：各 sectionSpec/prop/查询独立可摘。BE 需 worker 重建（多数 reseed-free，BE1 类图若需新 facts 则 reseed）；FE 走 frontend 重建。
- 验证：单测（渲染/查询纯函数）+ 全仓 build/test -race + live 症状级（profile 重生成看新图/节、puppeteer 看前端）。

## 给 codex 的对抗点（请重点 rebut）
1. BE2 真时序图：候选 a/b/c 哪个？严格时序在无调用点顺序 facts 下是否伪命题？
2. BE4 API 节：Go 路由 facts 不足，靠检索补 vs 降级，哪个不糊弄？
3. BE5 自适应大纲：动态章节的不确定性 vs 固定结构的可控性，研发期值不值得引入 planner？如何不破契约？
4. FE2 多页：同页多面板 vs 真多路由，哪个 ROI 高且不退化现状？
5. 并行/排序：BE/FE 两流 + 各子项的依赖与最佳并行/串行边界。
6. 任何"我方独有武器（图谱/检索/渲染）没用满"或"过度工程"的地方。

---

## 设计收敛（codex 设计门 rebuttal 后 —— 本节为最终实施依据，超越上方候选）

> codex（`codex exec -s read-only`）做了源码级核查，结论扎实且大体正确。我方逐条 rebuttal + 一处 **live 反驳**（codex 只读沙箱看不到的、被我 Neo4j 实测推翻的点）。

### 全盘接受（codex 对）
- **BE2 砍掉"真时序图"命名**：CALLS 无运行时序，sequenceDiagram 会误导读者"这是执行序"。改并入 BE3。
- **BE5 砍掉 LLM planner**：8 节固定 `##` 是前端大纲树契约（`ensureSectionHeading` 强制 canonical），planner 引不确定性、破契约，研发期纯过度工程。改为**静态 `sectionSpec` 扩展 + 条件附图**。
- **BE4 不写"图谱确认的 API 端点"**：IR proto 无 Endpoint/Route 节点（`analysis.proto`）。改"接口与边界"节：图谱真相部分列 exported 类型/函数 + 包边界 + 外部依赖；**源码扫描**部分仅在直配 `RegisterRoutes` / `.GET/.POST/...` 时列"候选 HTTP 路由"附 file:line + 注明来源；配不到降级为导出符号清单，**绝不让 LLM 补**。
- **FE2 同页多面板，不上真多路由**：复用现 `ProfileCardReader`（已有大纲树/滚动/active heading/高亮跳转）扩三面板；hash/query 深链；不拆 artifact。真多路由逼后端拆文档+缓存+刷新/回退，收益不配。
- **契约先串行、再并行**：`ProjectEvidence` 增量字段 + `GetKeyFlows` 输出扩展先定死，再 fan-out。

### 我方反驳（push back，codex 需修正/我方坚持）
1. **【live 反驳 —— codex 漏判】edge `position` 携带 A7 沙箱路径泄漏**。codex 的 BE3 方案"把 `r.position` 拉进 `FlowEdgeData` 渲染 file:line"若照搬，会把 `/tmp/job-<uuid>/source/...` 泄进 profile —— 正是 A7 刚根治的 bug。codex 只读沙箱看不到；**我 Neo4j 实测**：in-project CALLS 边 position 覆盖率 99.3%（2430/2447），但全部带沙箱前缀（A7 `relativizeNodeFilePaths` 只走 `ir.GetNodes()`，**漏了 edge `position`**）。→ **修法**：扩 A7 helper 同时相对化 edge `position`（analyzer 边界一次根治，需 reseed），BE3 再读干净 position。**绝不**在 GetKeyFlows/render 二次相对化（那是切片2 已删的 patch-on-patch 回潮）。
2. **BE1（UML 类图）提前到 Phase-1 并行，不接受 codex 排到 #5**。类图是 vs DeepWiki/zread 最高可见度的"逻辑性/丰富度"缺口（他们都有、我们没有），且 facts **已 seed**（`knowledge_facts.go` 确认 IMPLEMENTS/EXTENDS/EMBEDS/FIELD_OF_TYPE/RETURNS 等，reseed-free），独立可并行。
3. **BE3 去星形需"callee 质量过滤"，不止 root 选择**。codex 把去星形归为"改 root 选深链路"。但 live 数据显示星形**另有成因**：SSA 对动态分派的过度解析（一个 call site `listener.go:175:13` → `main`/`initP384`/`mProf_PostSweep` 等 runtime 目标，position 全同）。光改 root 治不了。→ BE3 须**额外**：callee 过滤到 in-repo（repo 相对 file；runtime/SDK 目标 file 非 repo 相对，A7 后可判别）+ 按 (caller,callee) 去重。
4. **BE2 残值保留为"源码顺序图"gated stretch，不全砍**。codex 因"sequenceDiagram 暗示运行序、标注消不掉误导"主张全砍。我部分反驳：BE3 落地后已有 per-edge 相对化 position + caller 分组，再出一张**显式标注「源码出现顺序，非运行时序」**的图只是同数据一个 renderer，且**比 DeepWiki/zread 的 LLM 猜测时序图更忠实**（主线目标=用真相在"理解性"上碾压）。→ 保留为 BE3 落地后的可选 stretch；若 live review 仍觉误导再砍。

### FE1 复用待核（不盲从）
codex"直接复用 unified QA runner"。我方先核 QA runner 是否能干净嵌入 reader 上下文（若与 agent-run 页耦合，"直接复用"即空话，则范围扩为抽取）；**不新建 QA 后端**这条接受。

### 收敛后实施编排（Phase 0 串行契约 → Phase 1 BE/FE 并行 → Phase 2 codex review + live 验证）

**Phase 0（串行，我驱动，定契约）**
- P0-a **A7+**：扩 `relativizeNodeFilePaths` 同时相对化 edge `position`（`file:line:col` 拆分→相对化 file 段→回拼）。根治泄漏。
- P0-b **GetKeyFlows 扩展**：① 把 position 拉进 `FlowEdgeData`（带 file:line）；② root 选择改进（优先深链/in-repo，弱化纯 fan-out 星形）；③ callee 过滤 in-repo + (caller,callee) 去重。
- P0-c **ProjectEvidence 扩字段**：类型关系证据（BE1）+ flow 边 position + 接口/边界证据（BE4）。定 struct。
- reseed dogfood（因 P0-a 改写 position）。

**Phase 1-BE（我驱动，并行）**
- BE1 `buildClassDiagramMermaid`（top-N 类型 by 热度，含字段/方法/IMPLEMENTS/EXTENDS/EMBEDS 边；复用切片1 去重/上界/fail-open/ID 消毒）→ 注入"数据模型/类型"或"主要模块"节。
- BE3 多流程图 + position 注解 + 去星形（root + in-repo callee 过滤 + 去重）。
- BE4 "接口与边界"节（图谱导出符号/边界/外部依赖 + 源码扫描候选路由 + file:line + 降级）。
- BE2-stretch（gated）：源码顺序图，显式标注非运行序。

**Phase 1-FE（worktree/后台 agent，并行；严格限 `web/app/src/**`，不 commit/不 build/不 git）**
- FE2 `ProfileCardReader` → 同页三面板（左章节树 + 中内容 + 右锚点/图索引/Q&A 槽）；hash/query 深链；保 `##` 契约、不退化滚动阅读。
- FE1 Q&A 面板复用 unified QA runner（先核可复用性）；答案 file:line 复用切片5 linkify。
- FE4 `files/page.tsx` scroll-to-line（MonacoViewer `revealLineInCenter`，等内容/编辑器 ready，防重复高亮）。
- FE3-lite：架构图旁加"在图谱中打开"深链到现有 `/graph/code`（**不**做 mermaid→画布桥接）。

**Phase 2**：`codex review` 审 diff（rebuttal）→ 修后 → live 症状级验证（profile 重生成看新图/节 + puppeteer 看前端三面板/Q&A/scroll）。

> BE（`pkg/**`）与 FE（`web/app/src/**`）文件集不相交，共享仅"markdown `##` + mermaid + file:line"稳定契约 → 真并行，git/build/验证由我统一收口。

---

## codex review 门（实施后 rebuttal —— `codex review --uncommitted`）

codex 审 BE+FE 全 diff，**无 P0/P1**（核心架构 A7+/去星形/类图/BE4/条件出节均通过），3 条 P2，逐条 rebuttal：

1. **【接受·must-fix】类图 short-name 身份冲突**（neo4j.go）：同名异包类型（如 dogfood 实测两个 `Analyzer`——pkg/analyzer + pkg/worker，各 12 实现者）按短名会合并成一个类、误连边。codex 对，且具体咬中 dogfood，违背"图谱即真相"。→ 改 **QN 为稳定身份 + 短名仅作展示**（`TypeMemberEvidence.QN`，relations 用 QN 端点，mermaid 按 QN 去重、孤儿边丢弃）。补回归测试 `TestBuildClassDiagramMermaid_SameNameDistinctByQN`。
2. **【接受·must-fix】接口实现数含 :Deleted 陈旧节点**（analysis.go GetInterfaceSurface）：增量分析后 `:Deleted` 实现者仍被计数，虚高且乱序。→ COUNT 子查询加 `WHERE NOT x:Deleted AND coalesce(x.file,'')<>''`。
3. **【接受·澄清】未跟踪 61MB `worker` ELF 二进制**：经核为根目录 `go build` 残留（session 起始 git status 即 `?? worker`，**非本任务引入**），codex 因 `--uncommitted` 扫到。→ 加 `/worker` 到 `.gitignore` 防误提交（非本变更内容）。

无 spurious 误报需反驳——3 条均成立且修复成本低，全部接受。codex 双门（设计 rebuttal + review rebuttal）均收敛留痕。
