# 需求分析

## 背景

`pkg/api/doccreation/handler_paradigms.go` 当前同时承载三类不同语义的 handler：

- 写作范式蒸馏与对话：`DistillParadigm`、`ParadigmTurn`
- 写作范式生命周期：`ListParadigms`、`GetParadigm`、`ListParadigmDocuments`、`CreateParadigm`、`CreateParadigmVersion`、`SetParadigmDefaultVersion`、`ArchiveParadigm`
- 写作范式发布状态：`PublishParadigm`、`UnpublishParadigm`

领域文档已经明确，写作范式是方法论层资产；蒸馏是从作品提炼方法论，Publish / Unpublish 是版本化资产进入或退出 Market 的可见性动作。把这些 handler 放在同一个文件里降低了 locality。

## 目标

- 将 `DistillParadigm`、`ParadigmTurn` 移入新的 `handler_paradigm_distill.go`。
- 将 `PublishParadigm`、`UnpublishParadigm` 移入新的 `handler_paradigm_publish.go`。
- 保留 `handler_paradigms.go` 作为写作范式生命周期 handler 文件。
- 保持 route、handler 方法名、请求响应 DTO、HTTP status、错误处理和 service 调用不变。

## 非目标

- 不重命名任何 public handler method。
- 不改变 `/doc-creation/paradigms/*`、`/doc-creation/paradigm-turn`、`/doc-creation/distill` route。
- 不修改 `Service.DistillParadigm`、`Service.ParadigmTurn`、`Service.PublishParadigm`、`Service.UnpublishParadigm` 的行为。
- 不调整写作范式发布模型、Market 语义、数据库结构或权限策略。
- 不新增测试用例；本轮依赖既有测试和构建验证纯迁移等价性。

## 用户故事

作为维护 `doccreation` 的工程师，我希望写作范式蒸馏、生命周期、发布状态这三类 handler 的 Implementation 分文件聚集，这样后续调整蒸馏 prompt、发布快照语义或范式管理时，可以直接进入对应 Module，而不是在一个混合文件里查找。

## 输入输出

- 输入：`pkg/api/doccreation/handler_paradigms.go`
- 输出：
  - `pkg/api/doccreation/handler_paradigm_distill.go`
  - `pkg/api/doccreation/handler_paradigm_publish.go`
  - 收窄后的 `pkg/api/doccreation/handler_paradigms.go`

## 影响范围

- `pkg/api/doccreation/handler_paradigms.go`
- `pkg/api/doccreation/handler_paradigm_distill.go`
- `pkg/api/doccreation/handler_paradigm_publish.go`
- 本任务目录下的流程文档

## 约束

- 必须先完成需求、现状和设计文档，再改代码。
- 必须保留现有 external Interface，包括 route、JSON contract、HTTP status 和错误响应。
- 必须通过 `doccreation` 包测试、更宽 API / agent 测试、server 构建和 diff 检查。

## 风险

- 移动函数后 import 未清理，导致编译失败。
- 误改错误文案或状态码，导致调用方契约变化。
- 把写作范式发布与 Export to Space 的历史 Publish 命名债混淆。

## 验收标准

- `DistillParadigm`、`ParadigmTurn` 定义只位于 `handler_paradigm_distill.go`。
- `PublishParadigm`、`UnpublishParadigm` 定义只位于 `handler_paradigm_publish.go`。
- `handler_paradigms.go` 只保留写作范式生命周期 handler。
- route registration 仍引用同名 handler method。
- 验证命令全部通过。
