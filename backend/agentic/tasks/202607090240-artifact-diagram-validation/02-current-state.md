# 02 现状分析：artifact 架构图坏图静默入库

## 文档信息

- Task ID: `202607090240-artifact-diagram-validation`
- 需求标题: artifact 架构图生成校验与历史脏数据回填
- 日期: 2026-07-09
- 负责人: Codex

## 1. 当前实现位置

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/artifact/handlers.go` | `DiagramHandler.Handle` 单发生成 Mermaid 并发布 Diagram Set | 需要 |
| `pkg/artifact/mermaid.go` | 确定性 Mermaid builder，含 `buildPackageGraphMermaid` | 复用，按需补测试 |
| `pkg/diagramsets/thumbnail.go` | `ValidateEngineSource` 真实渲染校验入口 | 复用，不改契约 |
| `pkg/agent/tools/drawtools/source_repair.go` | 已有生成-校验-修复模式参考 | 不复制，仅对齐行为 |
| `cmd/worker/main.go` | worker 注入 `DiagramPublisher` | 按回填入口需要复用连接方式 |
| `internal/models/diagram_set.go` | `diagram_sets` 字段定义 | 复用既有字段 |

## 2. 当前数据流 / 调用链

```text
Artifact diagram run
  -> DiagramHandler.Handle
  -> h.provider.Complete(system prompt, buildDiagramPrompt(...))
  -> normalizeMermaidSource(正则抽第一组成对围栏)
  -> h.diagrams.PublishDiagram(...)
  -> h.publisher.UploadFile(...)
```

历史图预览链路：

```text
diagram_sets.source
  -> thumbnail runner / render backend
  -> thumbnail_status ready 或 failed
  -> 前端预览显示可用或 unavailable
```

## 3. 当前实现机制

- `DiagramHandler.Handle` 要求 provider、project loader、evidence loader、publisher、diagram publisher 可用。
- LLM prompt 要求只输出 Mermaid flowchart 源码，但代码没有把这个要求转成强校验。
- `normalizeMermaidSource` 只尝试抽取第一组成对的 ```` ```mermaid ... ``` ````，空内容时写入占位，有内容但无 `flowchart`/`graph` 前缀时补 `flowchart TD`。
- `PublishDiagram` 接收 source 后直接入 Diagram Set，artifact handler 不读取真实渲染结果。
- `buildPackageGraphMermaid` 已能从 `ProjectEvidence` 的包关系确定性生成合法 Mermaid fenced block；无边时返回 `false`。
- `diagramsets.ValidateEngineSource` 已定义 nil / `ErrRenderBackendUnavailable` / 真实渲染错误的契约。

## 4. 已知问题

- 字符串 normalize 不是渲染校验，无法发现 Mermaid 语法错误、保留字错误、大小写错误等。
- 只抽第一组成对围栏，不能处理未闭合或多处混入的围栏标记。
- 空内容会变成占位，但 LLM 输出只有围栏或重复头时仍可能留下坏 source。
- artifact diagram 与 drawtools 通用绘图路径没有共享同等校验门。
- 历史 `ai_generated` Mermaid 坏图缺少幂等复扫与修复入口。

## 5. 上下游影响

- 上游依赖：ProjectInfo、ProjectEvidence、LLM provider、render backend。
- 下游影响：Diagram Set source、thumbnail runner、Studio/Diagram 预览、artifact run meta。
- 数据影响：只更新 Diagram Set source/status 或新增版本；不改 schema。
- 运维影响：新增 admin 回填命令，默认不自动执行，不触碰 live stack。

## 6. 现状结论

当前方案不满足需求。主要缺口是 artifact diagram 生成链路缺少真实渲染校验门，历史坏图缺少确定性回填。后续设计重点已在 `03-design.md` 固化：在 `pkg/artifact` 实现生成校验门，并新增不调 LLM 的幂等回填入口。
