# 01 需求分析：后端安全与健壮性止血三子项

- Task ID: `202607082153-backend-hardening-p0`
- 级别: P
- 需求标题: 后端安全与健壮性止血三子项（N2/N4/N5）
- 来源: `前后端工业级深度评审报告-20260709.md` N2 / N4 / N5

## 背景

后端存在三类 P0 风险：生产环境可能带着 MinIO/Neo4j 弱默认口令启动；Anthropic provider 缺少与 OpenAI-compatible 对齐的 transient 请求重试；`render_proxy` 对外部渲染服务无超时、无响应体上限且错误不可观测。

## 目标与非目标

- 目标：生产环境 fail-closed 校验 `MINIO_SECRET_KEY` 与 `NEO4J_PASSWORD`；抽共享生成请求重试 helper 并接入 Anthropic/OpenAI-compatible；为 PlantUML/D2 render proxy 增加超时、请求上下文、响应上限和明确错误信封。
- 非目标：不改 `pkg/sandbox`、不改 `cmd/analyze-runner`、不改 docker / live stack、不调整 provider 协议语义、不 push。

## 用户故事

1. 作为生产运维，我希望生产服务拒绝弱 MinIO/Neo4j 口令启动，以便弱默认配置不会进入生产面。
2. 作为使用 Anthropic 生成能力的用户，我希望 transient 网络错误可自动重试，以便偶发 EOF/5xx 不直接失败。
3. 作为使用图渲染能力的用户，我希望渲染代理有明确超时和大小上限，以便外部渲染服务异常时后端不会无限等待或吃满内存。

## 输入与输出

- 输入：环境变量 `ENVIRONMENT`、`MINIO_SECRET_KEY`、`NEO4J_PASSWORD`；生成 provider HTTP 请求；`/render/plantuml` 与 `/render/d2` 请求体。
- 输出：启动期配置校验错误；生成请求重试后的响应或错误；渲染 SVG 成功响应或 JSON 错误信封。

## 影响范围

- 涉及模块：`internal/config`、`pkg/generation`、`pkg/api`。
- 涉及接口：`/api/v1/render/plantuml`、`/api/v1/render/d2`。
- 涉及配置：`MINIO_SECRET_KEY`、`NEO4J_PASSWORD` 的默认值与 production 校验。
- 涉及部署：production 环境必须显式配置非弱值、长度不少于 12 的 MinIO/Neo4j 口令。

## 约束与风险

| 风险点 | 影响 | 应对方式 |
| --- | --- | --- |
| production 环境未配置 MinIO/Neo4j 口令 | 服务启动 fail-closed | 错误只暴露字段名与原因，不暴露明文；development/test 放行 |
| 重试误重放业务错误 | 4xx 被重复请求 | helper 只重试网络类错误与 5xx；4xx 原样返回 |
| render proxy 上限误伤大图 | 大 SVG 被拒 | 使用 8 MiB 上限，错误信封明确 `render_response_too_large` |

## 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | MinIO/Neo4j production 弱口令校验 | 空值、短值、`Admin123456!` 返回错误；强口令通过；development 弱值通过 |
| AC-2 | Anthropic/OpenAI-compatible 重试 | 网络错误和 5xx 可重试；ctx 取消与 4xx 不重试 |
| AC-3 | render proxy 保护 | 超时、超大响应、非 2xx 上游响应返回明确 JSON 错误；正常 SVG 透传 |
| AC-4 | 验证命令 | `go test` 相关包、`go build ./...`、`go vet ./...` 通过 |

## 结论

进入现状分析，并严格按 `03-design.md` 实施最小闭环。
