# 03 方案设计：后端安全 + 健壮性止血（P0）

- Task ID: `202607082153-backend-hardening-p0`
- 分支/worktree: `fix/backend-hardening-p0`（基于 `feat/studio-nodes`）
- 级别: P（涉及生产配置/鉴权校验）
- 来源: `前后端工业级深度评审报告-20260709.md` N2 / N4 / N5

本设计由组长（Claude）给定，codex 按此实施；实施前先按 AGENTS.md 补 `01-requirements.md` / `02-current-state.md`（可精简，复述本设计的需求与现状取证），实施后补 `04-verification.md` / `05-delivery.md` / `commands.md`。

## 总护栏（硬约束）

- **走根本解**，禁绕过/workaround/降级；禁小修小补堆屎山。
- **不碰** `pkg/sandbox`、`cmd/analyze-runner`（另一 worktree 在改，避免冲突）。
- **不碰任何 docker live stack**，不跑 compose，不 push（组长统一 review 后处理）。
- 每个子项配单测；`go build ./...` + `go vet ./...` + 相关包 `go test` 必须通过。
- 凭证只走环境变量，绝不 echo 明文、绝不落盘明文。

## 子项 1（P 级，最高风险）：MinIO/Neo4j 弱口令生产校验（N2）

**现状证据**：`internal/config/config.go`
- `MINIO_SECRET_KEY` 默认 `Admin123456!`（约 :275），`NEO4J_PASSWORD` 默认 `Admin123456!`（约 :266）。
- `weakSecretLiterals`（:17-22）只有 4 条 JWT 类字面量，**不含** `Admin123456!`。
- `ValidateSecurity`（约 :376-431）只校验 JWT/Hocuspocus/Internal/CORS，**完全不校验** MinIO/Neo4j 口令。

**目标形态（根本解）**：
1. 移除 `MINIO_SECRET_KEY` / `NEO4J_PASSWORD` 的弱默认值（改为空 `envDefault:""`），或保留但一律纳入下述校验。移除默认值更彻底，优先移除。
2. 把 `Admin123456!` 加入 `weakSecretLiterals`。
3. `ValidateSecurity` 扩展：**仅当 `ENVIRONMENT=production`** 时，校验 `MINIO_SECRET_KEY` / `NEO4J_PASSWORD` 满足：非空、不在 `weakSecretLiterals`、长度 ≥ 12（与现有存储口令长度基线一致；不强行 32，避免过度）。不满足即 `return error` 拒绝启动，错误信息**不含明文口令**（只说字段名 + 原因）。
4. development / test 环境**放行**（与 JWT_SECRET 的分环境待遇一致），dev 栈不受影响。

**关键风险与规避**：现网部署实测 `ENVIRONMENT=development`，故 production-only 强校验**不会自锁现网**。但若移除默认值，dev 场景下 config 加载需保证空值不 panic、有合理兜底（dev 可用弱口令）。实施时确保：移除默认值后，dev/test 加载仍正常（空值时不做强校验，仅 production 校验）。

**验收**：
- 新增单测：`ENVIRONMENT=production` + MinIO/Neo4j 口令为 `Admin123456!`/空/短 → `ValidateSecurity` 返回 error；强口令 → 通过；`development` 下弱口令 → 通过（不校验）。
- `go test ./internal/config/...` 通过。

## 子项 2：Anthropic provider 补重试（N4）

**现状证据**：`pkg/generation/anthropic.go` 的 `doRequest`（约 :456-490）与流式 `httpClient.Do`（约 :303）**无任何重试**；`pkg/generation/openai_compatible.go` 的 `doChatRequest`（约 :493-521）有 maxAttempts=3、线性退避 `attempt*400ms`、ctx 取消/超时不重试。

**目标形态（根本解）**：
- 抽一个共享重试 helper（放 `pkg/generation` 内合适位置，如 `retry.go`），语义对齐 openai_compatible：maxAttempts=3、线性退避、`ctx.Err()` 取消/超时立即返回不重试、仅对网络类错误（EOF/连接重置/5xx）重试，4xx 业务错误不重试。
- openai_compatible 与 anthropic **都改用**这个 helper（消除重复，真正对等），不要只给 anthropic 复制一份。
- 非流式与流式请求发起处都接入（流式若首字节前失败可重试；已开始流式则不重试）。

**验收**：
- 单测覆盖：首次网络错误→重试成功；ctx 取消→不重试且立即返回；4xx→不重试。
- `go test ./pkg/generation/...` 通过。

## 子项 3：render_proxy 超时 + 响应上限（N5）

**现状证据**：`pkg/api/render_proxy.go`
- `proxyPlantUML`：`http.Get(...)`（:30）裸调用无超时无 ctx；`io.ReadAll(resp.Body)`（:37）无上限且吞错。
- `proxyD2`：`http.DefaultClient.Do(req)`（:63）无超时；`io.ReadAll`（:70）同样无上限吞错。

**目标形态（根本解）**：
- 用带 `Timeout` 的 `http.Client`（如 30s，或复用配置项若存在）+ `http.NewRequestWithContext`（带 `c.Request.Context()`）。
- 响应体 `io.ReadAll` 换 `io.LimitReader(body, maxRenderBytes+1)`，超限拒绝并返回错误信封（选一个合理上限，如 8MB，可定义常量）。
- 错误不再吞：上游非 2xx / 读取失败 / 超限，统一返回带 code 的错误（走现有错误信封机制，不要裸 `gin.H`；若该文件已有返回风格，保持一致但确保错误可见）。
- 修掉 `proxyD2` 里 body 被读两次的脆逻辑（`io.ReadAll(c.Request.Body)` 后又传 `c.Request.Body`），用读出的 bytes 构造请求体。

**验收**：
- 单测或表驱动验证：超时生效、超大响应被拒、非 2xx 上游返回错误。
- plantuml/d2 正常渲染路径不回归（有测试则跑，无则说明手工验证点）。
- `go test ./pkg/api/...` 相关包通过。

## 回滚

- 子项 1：config 改动可整体回滚；production 校验是 additive gate。
- 子项 2/3：纯行为增强，回滚即恢复原逻辑。

## 交付要求

- 三子项各自 commit（`fix(config):` / `refactor(generation):` / `fix(api):`），或合并为一个 `fix(backend): P0 安全与健壮性止血` 亦可，正文华文，带 `task: 202607082153-backend-hardening-p0` footer。
- 补齐 04/05/commands。**不 push**，等组长 review。
