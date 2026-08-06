# 05 交付总结与闭环 —— profile 切片1：图谱确定性转 Mermaid

> 任务：`202606220244-profile-arch-diagram-graph-mermaid`（父：`202606220232` 定靶子）
> 状态：**已闭环**（代码 + 单测 + live 症状级验证全过，已部署运行栈）

## 一、变更说明

| 文件 | 变更 |
| --- | --- |
| `pkg/artifact/mermaid.go`（新增）| `buildPackageGraphMermaid`：图谱证据（包=节点，PackageRelations+CrossPackageCalls=边）→ 确定性 `flowchart LR`；去重/自环过滤/count 降序/ID 消毒（pN）/节点边上界/Truncated。`injectArchitectureDiagram`：H1 后插入「架构总览（基于知识图谱）」节，幂等。 |
| `pkg/artifact/handlers.go`（`ProfileHandler.Handle`）| publish 前注入确定性架构图，**fail-open**（无边退化项目跳过）；`Meta.architecture_diagram` 观测字段。 |
| `pkg/artifact/mermaid_test.go`（新增）| 9 用例：基础/确定性/去重自环/截断/无边·空证据 fail-open/注入位置·幂等·无 H1。 |

提交：`4d1f4d34`（代码+单测+01/03）；本 04/05/commands 收口提交随后。

## 二、效果

profile-card 从「纯文字、无图」→ 顶部多出一张**由知识图谱确定性生成、绕过 LLM 的架构/依赖图**。这是相对 zread/codewiki 的差异化第一步：**图不会因 LLM 幻觉而错**（它们靠 LLM 读代码推断结构）。

## 三、闭环验收

- 单元：`go build ./...` OK、`go vet` OK、`go test ./pkg/artifact/` 9 用例全绿、既有 orchestrator 测试未破。
- 部署：rebuild `code-scalpel-worker:latest` + recreate `worker`/`generation-worker`。
- live 症状级：dogfood + zod 真实重生成 `succeeded`；按 run 的 `space_item_id` 精确定位 revision，两者产物均含架构章节 + 合法 mermaid，`-->|` 边数（60 / 12）与 meta 一致。详见 `04-verification.md`。

## 四、遗留与后续

1. **数据质量（非本切片缺陷）**：节点标签出现 `(RustAnalyzerAnalyzer)` 等带括号类型名 → 审计 A1/A2 上游问题。图质量受图谱质量制约，归 Wave B。
2. **fail-open** 仅单测覆盖（两个 live 项目都有边）；如需 live 坐实可挑一个 0 边项目重生成。
3. **前端截图**未补（mermaid 渲染为既有能力）；可选补一张 dogfood profile 页截图作可视化背书。
4. **下一切片**（父任务 03-design 路线）：切片2 接代码检索（读真实源码 + file:line 深链）/ 切片3 单轮→分章 agentic / 切片4 流程时序图 / 切片5 前端深链导航。
