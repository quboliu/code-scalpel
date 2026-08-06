# 需求分析

## 背景

`pkg/api/doccreation/handler.go` 已拆出多组 handler，但 DLP 扫描与脱敏相关 HTTP handler 仍留在总文件中。Service 层已有独立 `dlp.go`，HTTP 层也应形成对应的局部文件。

## 目标

- 将 DLP 相关 HTTP handler 从 `handler.go` 迁移到独立文件。
- 保持 `/doc-creation/drafts/:id/dlp-scan` 与 `/doc-creation/drafts/:id/dlp-redact` 路由行为不变。
- 继续降低 `handler.go` 的体积和概念混杂度。

## 非目标

- 不修改 DLP 检测、脱敏或 Revision 创建逻辑。
- 不调整 DLP DTO、Service 方法或路由注册。
- 不处理依赖安全告警。

## 用户故事

作为维护者，我希望 DLP 扫描与脱敏入口集中在一个文件中，这样排查敏感信息处理链路时，可以直接从 `handler_dlp.go` 进入，而不是在总 handler 文件中查找。

## 输入输出

- 输入：`handler.go` 中的 `ScanDraftDLP`、`RedactDraftDLP`。
- 输出：新增 `handler_dlp.go`，并从 `handler.go` 删除上述函数。

## 影响范围

- `pkg/api/doccreation/handler.go`
- `pkg/api/doccreation/handler_dlp.go`
- 本任务文档目录

## 约束

- 只做同包机械搬迁。
- `RegisterRoutes` 不变。
- 先落任务文档，再改代码。
- 验证范围与前序 handler 拆分保持一致。

## 风险

- `RedactDraftDLP` 会返回可选 Revision 响应，搬迁时需要保持 nil 处理不变。
- DLP handler 当前与模板 handler 相邻，删除时需避免误动 `ListTemplates`。

## 验收标准

- DLP handler 只存在于 `handler_dlp.go`。
- `RegisterRoutes` 未发生行为变更。
- 必要测试、构建与空白检查通过。
