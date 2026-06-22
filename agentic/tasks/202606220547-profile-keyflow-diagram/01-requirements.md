# 01 需求 —— profile 切片4：关键流程调用链图（确定性）

> 父任务 `202606220232` 切片4。延续切片1「图谱即真相、不靠 LLM 画」。

## 目标

在「核心运行链路与关键入口」节内，注入**由图谱调用链确定性生成的流程图**（函数级 call-chain flowchart），展示关键入口/高扇出函数的实际执行链路。对标 zread/codewiki 的流程图，但**基于真实 CALLS 边、不幻觉**。

## 现状

- 切片3 的 flows 节由 LLM 据 CrossPackageCalls + HotFunctions + 源码生成文字，**无确定性流程图**。
- 图谱有 CALLS 边；`GetCallees`/`GetCallers` 做 `CALLS*1..N` 遍历但返回**扁平 callee 列表、无边结构**，画不出链路树。

## 方案要点（复用切片1 模式）

- **新增最小查询** `GetKeyFlows`：按出度（fan-out）选 top-N 函数为 root，返回各 root 的 call-tree **边**（unwind 路径取相邻边，有界 depth/edges）。
- **确定性渲染** `buildCallChainMermaid`：call-chain 边 → Mermaid flowchart（复用切片1 的 ID 消毒/去重/上界/fail-open）。
- **证据 → 渲染 → 注入**：`ProjectEvidence` 加 `KeyFlows`；`LoadProjectEvidence` 填充；composer 的 flows 节**确定性附流程图**（不喂 LLM 复制）。

## 非目标

- 不做严格时序图（CALLS 边无时序，画 call-tree flowchart 更诚实）。
- 不改切片1/2/3 既有行为；不动图谱/前端/backlog。

## 验收

- 单测：call-chain 渲染（边→flowchart、去重/上界/无边 fail-open）。`go build/vet/test -race ./...`。
- live：dogfood profile 重生成后「核心运行链路」节内出现确定性流程图（mermaid flowchart，节点=函数、边=CALLS），节点为真实函数名、无 /tmp 泄漏、生成无错；退化项目（无 call 链）fail-open 跳过。
