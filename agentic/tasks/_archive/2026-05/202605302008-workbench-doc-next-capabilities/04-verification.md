# 04 验证

## 总体验证范围

本任务覆盖六项 Workbench Doc 后续能力：

1. 完整 `agent_trace_events` execution graph。
2. 语义级 DLP / LLM 脱敏。
3. 联网搜索和外部网页快照校验。
4. 自动发现项目。
5. 评论线程。
6. 完整 `/document-templates` 管理页。

## 阶段验证汇总

| 阶段 | 任务目录 | 验证结果 |
| --- | --- | --- |
| Trace graph | `agentic/tasks/202605302009-workbench-doc-trace-events` | 通过：doccreation tests + frontend tsc |
| DLP / LLM 脱敏 | `agentic/tasks/202605302020-workbench-doc-dlp-redaction` | 通过：dlp/doccreation tests + frontend tsc |
| Web search / snapshots | `agentic/tasks/202605302035-workbench-doc-web-search-snapshots` | 通过：dlp/doccreation tests + frontend tsc |
| Project discovery | `agentic/tasks/202605302040-workbench-doc-project-discovery` | 通过：doccreation tests + frontend tsc |
| Comment threads | `agentic/tasks/202605302045-workbench-doc-comment-threads` | 通过：doccreation tests + frontend tsc |
| Document templates | `agentic/tasks/202605302050-document-templates-management` | 通过：documenttemplate/doccreation tests + frontend tsc |

## 最终验证命令

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Go API/router 与新增包 | `/usr/local/go/bin/go test ./pkg/api ./pkg/api/doccreation ./pkg/api/documenttemplate ./pkg/dlp` | 通过：`pkg/api` no test files，`doccreation`、`documenttemplate`、`dlp` 均 ok |
| 前端 TypeScript | `cd web/app && npm exec -- tsc --noEmit` | 通过 |

## Claude/子代理 review 与修复

Claude/子代理第一轮最终 review 发现 4 个 P1 和 1 个 P2：

| 级别 | 问题 | 修复 |
| --- | --- | --- |
| P1 | Snapshot SSRF 预检与实际拨号存在 DNS rebinding / TOCTOU 风险 | `GuardedWebSnapshotFetcher` 改为自定义 `Transport.DialContext`，实际拨号前解析并校验公网 IP，拨号绑定校验后的 IP；补 private/localhost/non-http 测试 |
| P1 | DLP 只有 deterministic seam，未接入 runtime LLM reviewer 状态 | 新增 `dlp.LLMReviewer`，router 在 DeepSeek provider 可用时注入；DLP scan run metadata 记录 `semantic_reviewer_status` |
| P1 | `agent_trace_events` 没有生产写入路径 | `GeneratePlan` 创建 proposal 后持久化 trace events/edges；测试验证 generated proposal 有持久化 trace events |
| P1 | 总控任务文档未闭环 | 本文件与 `05-delivery.md` 已更新为最终闭环状态 |
| P2 | `/document-templates` 页面不能把已有版本设为默认 | 页面版本列表新增“设为默认”按钮，调用已有 `setDefaultVersion` API |

## 结论

最终验证通过。第一轮 Claude review 的阻塞项已修复并重新通过 Go / TypeScript 验证。等待第二轮 Claude/子代理最终验收结论。

## 第二轮 Claude/子代理最终验收

第二轮 review 结论：无阻塞 findings。

确认消除项：

- SSRF：默认 snapshot fetcher 已用 guarded `Transport.DialContext` 绑定实际拨号 IP。
- DLP：`LLMReviewer` 与 router wiring 已存在，未配置 provider 时 `semantic_reviewer_status=unavailable` 状态明确。
- Trace graph：`GeneratePlan` 已持久化 `AgentTraceEvent` / `AgentTraceEdge`。
- 文档闭环：总控 `04-verification.md` / `05-delivery.md` 已更新。
- Document templates：页面已支持把已有版本设为默认版本。

剩余建议：后续可进一步封禁更多 RFC special-use IP ranges 作为 SSRF defense-in-depth。
