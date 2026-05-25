# 05 交付：V2 6 种 Analysis

- Task ID: 202605160223-graph-v2-analysis
- 日期: 2026-05-16
- 阶段: B3 (阶段 B 最后一项)

## 改了什么

按 V2 范式重做 6 种代码分析：callers / callees / impact /
implementations / interfacesOf / fieldAccess。统一通过
analysisAdapter 归一化为 AnalysisDisplayResult，让 AnalysisPanel
用单一 UI 渲染所有结果。**仅改 `_v2/`**。

新增 `_v2/lib/analysisAdapter.ts`：
- AnalysisKind 枚举（6 种）
- AnalysisDisplayResult / DisplaySection / DisplayItem 统一形状
- 6 个 normalize 函数（null/undefined 防御 + i18n title/subtitle）
- analysisLabel(kind, locale) 工具

新增 `_v2/components/AnalysisPanel.tsx`：
- 360px 右侧抽屉，header (title + subtitle + close) + 滚动列表
- 每个 section 显示 label + count；每个 item 显示 name + kind tag +
  file:line + extra（depth / via pointer 等）
- empty / loading / error 三态优雅处理
- 点击 item 触发 onJumpItem，page 反查 KGNode 后跳转

NodeInfo 改动：
- 新增 onRunAnalysis?: (kind: AnalysisKind) => void 可选 prop
- 新增 AnalysisSection 子组件：按 node.type 显示可用 analysis 按钮
    - Function/Method → callers / callees / impact
    - Interface       → implementations / impact
    - Class/Struct/TypeAlias → interfacesOf / impact
    - Field/Variable  → fieldAccess / impact
    - 其他 type       → 仅 impact
- 每个按钮带 Microscope 图标

V2GraphPage 接 6 个 analysis handler：
- handleRunAnalysis(kind)：switch 调对应 api.graph.analysis.*，
  用 normalize* 归一化结果，loading / error 状态管理
- handleJumpAnalysisItem：按 id / qname / name 反查 allNodes，
  复用 handleSearchSelect 跳转链路
- 右侧 4 种独占面板按优先级：Explain > Bookmark > Analysis > Sidebar
- Esc 优先关 AnalysisPanel

## 闭环验证

| 项 | 状态 | 证据 |
| --- | --- | --- |
| NodeInfo Deep Analysis 折叠区按 type 显示按钮 | ✅ | screenshots/deep-analysis-menu.png：Function DoubleValue 显示 Callers / Callees / Impact 三个带 Microscope 图标的按钮 |
| AnalysisPanel 浮层 + 空结果优雅处理 | ✅ | screenshots/analysis-callers-empty.png：ANALYSIS 标签 + "Callers of DoubleValue" 标题 + "0 caller(s)" 副标题 + "No related results." 空态 |
| null/undefined API 响应防御 | ✅ | 所有 normalize 函数加 `data ?? []` 或 `data ?? {}` |
| 节点跳转 | ✅ | handleJumpAnalysisItem 复用 handleSearchSelect 链路（B1 已验证 work）|
| Legacy 完全未动 | ✅ | grep `_legacy/` 零改动 |

## 已知限制

- empty state 用 DoubleValue 验证（gateway 函数本来就无 callers），
  非空 case 需要找一个有 caller 的节点验证（如 main 调用的 Method）
- handleJumpAnalysisItem 反查 KGNode 用 id / qname / name 三档 fallback；
  后端 entity id 与图节点 id 不一致时只能按 name 兜底，可能误命中

## 回滚

`git revert` 本 commit 即可。
