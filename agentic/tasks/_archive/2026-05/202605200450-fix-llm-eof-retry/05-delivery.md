# 05 交付总结与闭环 — LLM 调用间歇性 EOF 加重试

## 文档信息

- Task ID: 202605200450-fix-llm-eof-retry
- 任务级别: S 级
- 日期: 2026-05-20

## 变更说明

### 改了什么

`pkg/generation/openai_compatible.go`：新增 `doChatRequest(ctx, body, stream)`
助手 —— 对 chat completions 的 POST 请求做 transient 网络错误重试（最多 3 次，
退避 400ms×attempt）。`doChat` / `doStreamSimple` / `CompleteChatStreamEvents`
三处原本裸 `httpClient.Do` 全部改走该助手。

### 为什么这么改

用户在 excalidraw 对话报 `Post ".../chat/completions": EOF`。取证：DeepSeek
连通性正常（5/5 返回 401），EOF 是间歇性的 —— 典型 Go HTTP 过期 keep-alive
连接问题：池中连接被对端空闲关闭，下次复用 POST 立即 EOF，Go 不自动重试 POST。
加应用层重试：重建请求 → Transport 丢弃失效连接重新拨号 → 自愈。

### 关键设计

- 只对 `Do` 返回的网络层错误重试（HTTP 4xx/5xx 不走这条路，不会被重试，
  不会重复计费）。
- `ctx` 取消/超时（`ctx.Err() != nil`）不重试 —— 上层主动终止，重试无意义。
- 正常路径行为不变：首次 `Do` 成功即返回。

### 是否有配置/接口/数据变更

无。纯内部 HTTP 客户端健壮性改进，不涉及 API 契约、配置、数据。

### 影响面

`OpenAICompatibleClient` 被 drawchat、generation、advisor、drawagent 共用 ——
本次修复让所有 LLM 调用都获得偶发 EOF 自愈能力。需重建 server + worker 镜像
（两者都内含该客户端）。

### 回滚预案

`git revert` 本任务 commit 即可。

## 闭环验收

| 验收项 | 状态 |
| --- | --- |
| 重试逻辑（transient 重试 / ctx 取消不重试 / 最多 3 次） | ✅ |
| `go build ./...` + `go vet` | ✅ |
| `docker compose build server worker` | ✅ |
| 正常路径行为不变 | ✅（首次成功即 return） |

## 已知限制

- 重试是「重发整个请求」，无法解决 DeepSeek 端真实持续故障（持续故障 3 次
  耗尽后仍会把错误抛给用户）。
- 流式响应若在「已开始读流」之后断开仍无法重试（只有连接建立阶段的 EOF
  能被本次重试覆盖）—— 但用户报告的 `Do` 阶段 EOF 正是被覆盖的场景。

## 上线建议

可发布。S 级健壮性修复，编译通过、零契约变更。

## 提交记录

- `fix(generation): LLM chat 请求对间歇性 EOF 等 transient 错误重试`（本 commit）
