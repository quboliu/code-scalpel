# 05 交付总结与闭环：后端安全与健壮性止血三子项

- Task ID: `202607082153-backend-hardening-p0`
- 需求标题: 后端安全与健壮性止血三子项（N2/N4/N5）
- 日期: 2026-07-09
- 负责人: Codex

## 变更说明

### 改了什么

- N2：移除 `MINIO_SECRET_KEY` / `NEO4J_PASSWORD` 的弱默认值，把 `Admin123456!` 纳入弱密钥字面量；`ENVIRONMENT=production` 下新增 MinIO/Neo4j 口令 fail-closed 校验，要求非空、非弱值、长度不少于 12。
- N4：新增 `pkg/generation/retry.go` 共享 HTTP 重试 helper；OpenAI-compatible 与 Anthropic 普通/流式请求统一接入。网络类错误与 5xx 最多 3 次线性退避重试；ctx 取消/超时、4xx 不重试。
- N5：`render_proxy` 改为带 30s timeout 的 client，PlantUML/D2 请求都绑定 `c.Request.Context()`；响应读取增加 8 MiB 上限；非 2xx、读取失败、超限、上游不可达统一返回 typed JSON 错误信封；D2 请求体改为一次读取后用 bytes 重建。

### 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `internal/config/config.go` | 修改 | 存储口令默认值与 production 安全校验 |
| `internal/config/config_test.go` | 修改 | MinIO/Neo4j production/dev 安全校验单测 |
| `pkg/generation/retry.go` | 新增 | 共享 HTTP 重试 helper |
| `pkg/generation/retry_test.go` | 新增 | 重试语义单测 |
| `pkg/generation/openai_compatible.go` | 修改 | 改用共享 helper |
| `pkg/generation/anthropic.go` | 修改 | 普通/流式请求改用共享 helper |
| `pkg/api/render_proxy.go` | 修改 | 超时、上下文、响应上限、错误信封 |
| `pkg/api/render_proxy_test.go` | 修改 | render proxy 成功/失败路径单测 |

## 配置 / 接口 / 数据变更

- 配置变更：`MINIO_SECRET_KEY` 与 `NEO4J_PASSWORD` 不再有弱默认值；production 必须显式配置合规值。
- 接口变更：`/api/v1/render/plantuml` 与 `/api/v1/render/d2` 的错误响应由纯文本转为 JSON 错误信封，成功 SVG 透传不变。
- 数据变更：无数据库结构或持久化数据变更。

## 风险、回滚与发布建议

| 项目 | 说明 |
| --- | --- |
| 风险评估 | production 若缺少 MinIO/Neo4j 强口令会拒绝启动，这是预期 fail-closed；render proxy 超过 8 MiB 的 SVG 会被拒绝；LLM 5xx/网络错误会最多重试 3 次，可能增加少量延迟 |
| 回滚方案 | 回滚本次改动即可恢复旧行为；配置 gate、generation retry、render proxy 改动互相独立 |
| 灰度建议 | production 发布前先确认环境变量已设置强 `MINIO_SECRET_KEY` 与 `NEO4J_PASSWORD`；优先在 staging/预发布验证启动 |
| 监控观察点 | 启动日志中的 `invalid security config`；LLM provider 5xx/timeout 错误率与请求延迟；render proxy 的 `*_upstream_unreachable`、`*_upstream_status`、`render_response_too_large` 错误码 |

## 闭环验收

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 MinIO/Neo4j production 弱口令校验 | 满足 | `go test ./internal/config ./pkg/generation ./pkg/api` 通过，覆盖空值、弱值、短值、强值与 development 放行 |
| AC-2 Anthropic/OpenAI-compatible 重试 | 满足 | 同一测试命令通过，覆盖网络错误重试、ctx 取消不重试、4xx 不重试、5xx 重试 |
| AC-3 render proxy 保护 | 满足 | 同一测试命令通过，覆盖正常 SVG、超时、非 2xx、超大响应、D2 body 重建 |
| AC-4 build/vet | 满足 | `go build ./...` 与 `go vet ./...` 均通过 |
| 设计护栏 | 满足 | 未触碰 `pkg/sandbox`、`cmd/analyze-runner`、docker；未 push；本地 commit 因 `.git/worktrees/.../index.lock` 只读受阻 |

## 验证证据汇总

- `GOCACHE=/tmp/codex-go-build-cache go test ./internal/config ./pkg/generation ./pkg/api`：通过。
- `GOCACHE=/tmp/codex-go-build-cache go build ./...`：通过。
- `GOCACHE=/tmp/codex-go-build-cache go vet ./...`：通过。
- `git diff --check`：通过。
- `git add ...`：失败，`.git/worktrees/fix-backend-hardening-p0/index.lock` 位于只读文件系统，无法创建 lock；未生成本地 commit。

## 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| 未做真实 docker render 服务冒烟 | 单测已覆盖 handler 行为，但未验证容器网络真实可达 | 否，本任务明确禁止碰 docker/live stack | 由组长 review 后在隔离环境补真实服务冒烟 |

## 最终结论

本次代码与文档交付已闭环。三项 P0 止血均按 `03-design.md` 实施并完成最小必要验证；本地 commit 受沙箱只读 `.git` worktree 元数据阻塞，未 push。
