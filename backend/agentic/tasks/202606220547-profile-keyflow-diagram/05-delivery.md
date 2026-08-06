# 05 交付总结与闭环

> task：202606220547-profile-keyflow-diagram（profile 切片4）。状态：**已闭环**（live 坐实）。

## 一、变更

- `pkg/graph/neo4j/analysis.go`：`GetKeyFlows`（按出度选 top-N 入口函数 → 各自调用链边，unwind 路径取相邻边、按调用深度+名称确定性排序、有界、过滤 no-file 的 stdlib/外部噪音）。
- `pkg/artifact`：`ProjectEvidence.KeyFlows` + `LoadProjectEvidence` 填充（`readableCallName` 消歧标签）；`buildCallChainMermaid` 渲染 flowchart TD（去重/自环/上界/fail-open，复用切片1 模式）；composer flows 节确定性附流程图（needsFlowDiagram）；handlers 渲染 + `meta.flow_diagram`。
- 单测 `callchain_test.go`；`-race` 通过。

## 二、效果

「核心运行链路」节从纯文字 → 含**确定性关键流程图**（函数级 CALLS 链路、项目内、root 近端优先）。与切片1 同理「图谱即真相、不靠 LLM 画」，但粒度更细（具体入口的执行链路）。

## 三、闭环验收

- 单元 + Cypher 预验 + 全仓 build/vet/test -race 通过。
- live：dogfood 重生成 → `flow_diagram{root:(JdtAnalyzer).Analyze, injected, 31 节点/30 边}`；产物含 `flowchart TD` 于「核心运行链路」节内，节点为真实项目函数（Initialize/NewClient/buildJdtCommand…），无 stdlib 噪音、无 /tmp 泄漏。

## 四、遗留

- 高扇出 root 的流程图偏"扇形"（直调多）；低扇出 root 更线性。当前取 top-1 注入；可扩展多流程/择更"链式"的 root。
- 严格时序图（带消息顺序）未做——CALLS 无时序，call-tree flowchart 更诚实。
- 同源 backlog：Go source-scoping / A7（流程图已用 file 过滤规避 stdlib，但根因仍在 analyzer）。

## 五、对主线

profile 门面四能力接通：图谱架构图（1）+ 读真实源码（2）+ 分章节逻辑骨架（3）+ **关键流程调用链图（4）**。仅余切片5（前端深链导航）。门面已是「分章、图文并茂（架构图+流程图）、引用真实代码 + file:line」的对标超越级形态。
