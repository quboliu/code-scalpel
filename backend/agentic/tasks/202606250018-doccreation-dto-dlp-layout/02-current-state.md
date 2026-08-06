# 现状分析：DLP DTO 布局

## 当前实现位置

`pkg/api/doccreation/dto_requests.go` 当前包含 DLP request：

- `DLPScanDraftRequest`
- `DLPRedactDraftRequest`

`pkg/api/doccreation/dto_responses.go` 当前包含 DLP response：

- `DLPScanRunResponse`
- `DLPFindingResponse`
- `DLPDraftResponse`

`pkg/api/doccreation/dto.go` 当前包含 DLP mapper：

- `toDLPScanRunResponse`
- `toDLPFindingResponse`
- `toDLPFindingResponses`

## 领域约束

DLP 是文档草稿扫描 / 脱敏流程的一部分。`ScanDraftDLP` 只返回脱敏预览，不改草稿；`RedactDraftDLP` 在 apply 时创建新修订。DTO 布局不能改变这些响应字段或 request binding。

## 关键路径

Handler 绑定 `DLPScanDraftRequest` / `DLPRedactDraftRequest` 后调用 service；service 返回 `models.DLPScanRun`、`models.DLPFinding` 和脱敏 markdown；handler 通过 DLP mapper 组装 `DLPDraftResponse`。

## 已有测试

现有测试覆盖：

- `service_dlp_test.go`：扫描草稿返回脱敏预览且不改草稿；apply 脱敏创建新修订。
- `dlp_adapter_test.go`：DLP scanner Adapter 转换字段保持；severity count 统计保持。

这些测试能兜住本次纯移动的编译和关键行为。

## 当前问题

从 Module 角度看，DTO 文件的 Interface 是 package 内类型和 mapper，但 Implementation 过度聚合。DLP 类型和 mapper分散在三份通用 DTO 文件中，维护者调整 DLP 输出时需要跨文件搜索。删除测试看，这些 DLP DTO 不是浅 helper，而是 DLP API contract 的集中表达，拆出能提升 Locality。

## 上下游影响

本次只改变 package 内文件布局，不改变 HTTP handler、请求响应结构、数据库结构或 DLP 业务流程。上下游行为应保持不变。
