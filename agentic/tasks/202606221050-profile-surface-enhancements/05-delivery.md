# 05 交付 —— profile-card 呈现面增强（A+B）

## 任务目标
对标评测后补 profile 门面呈现面短板（C 可读性 3.60 + D5 页内 Q&A），把综合分从「略胜」推向「碾压」zread/DeepWiki/Code Wiki。分 BE/FE 两流并行，codex 设计/审查双门把关。

## 已完成项

### 后端（BE，`pkg/**`，我驱动）
- **A7+（根治）**：`relativizeEdgePositions`/`relativizePosition` 扩 A7 到 CALLS 边 `position`——修我 live 实测发现、codex 只读沙箱漏判的沙箱路径泄漏。
- **去星形（P0-b）**：`GetKeyFlows` root fanout 只数 in-repo callee（排 SSA runtime 幽灵）+ `rankKeyFlows` 按真多层链路挑 top-3；边带 position。
- **BE1 UML 类图**：`GetTypeRelations`（IMPLEMENTS/EMBEDS + 方法，QN 身份消歧）+ `buildClassDiagramMermaid`（确定性 classDiagram）+ 条件出节「类型关系与数据模型」。
- **BE3 多流程图**：`renderKeyFlowDiagrams` 渲 ≤3 条真多层调用链 + 可点击 file:line 调用点清单。
- **BE4 接口与边界**：`GetInterfaceSurface`（导出接口按实现者数 + 导出入口函数按扇出）+ 条件节「对外接口与边界」；HTTP 路由不臆造（诚实降级，符合「图谱即真相」）。
- **静态条件出节**：`sectionSpec.condition` 替代 LLM planner（codex 设计门否决 planner——破契约/不确定/过度工程），保前端 `## 标题` 大纲树契约。

### 前端（FE，`web/app/src/**`，并行 agent）
- **FE2 三面板**：ProfileCardReader 升级为左大纲 / 中正文 / 右辅助（图索引 DIAGRAMS + 页内 Q&A）；hash 章节深链；窄屏折叠。
- **FE1 页内 Q&A**：复用全局 `useTaskStore.startQATask`（`/graph/qa` SSE hybrid_retrieve），不新建后端；答案 file:line linkify。
- **FE4 scroll-to-line**：monaco-viewer 收敛单 effect（editorReady + content 依赖治异步/换文件漏滚）；**附带修了 `highlighted-line` 全仓无 CSS、高亮从来只滚不亮的真 bug**。
- **FE3-lite**：架构图旁「Open in graph」深链到 `/graph`，不做 mermaid→画布桥接（设计门否决）。

### codex 双门
- 设计门 rebuttal + review 门（无 P0/P1，3 P2 全修）均收敛留痕（见 03-design.md 两节）。

## 闭环验收
- 单测全绿 + `go build ./...` + `-race` 全绿。
- 症状级 live（见 04）：A7+ 泄漏 0、10 章节、5 图全渲染无 mermaid 报错、三面板、Q&A、31 个可点 file:line、console error 0、三个同名 Analyzer 按 QN 区分。

## 未闭环 / 后续可选
- **FE 改动尚未合并提交**（FE agent 按约束不 commit）；BE+FE+docs 待统一 commit（见对话，等用户拍板提交策略）。
- 可选增强：BE2 源码顺序图（gated stretch，本次未做）；类图字段（当前仅方法）；BE4 HTTP 路由源码扫描（当前诚实降级为导出符号面）；planner 安全形态（枚举 key + 不破契约，另开任务）。

## 关键决策留痕
- 边 position 泄漏：扩 A7 在 analyzer 边界一次根治，**拒绝**在查询/渲染层二次相对化（那是切片2 已删的 patch-on-patch 回潮）。
- 类图身份：用 QN 而非短名（codex P2，dogfood 实测三个同名 Analyzer 佐证必要性）。
- planner：研发期不引入（破契约+不确定+过度工程），用静态条件出节拿 ~90% 自适应价值。
