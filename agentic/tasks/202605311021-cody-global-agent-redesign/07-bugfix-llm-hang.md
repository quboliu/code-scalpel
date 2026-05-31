# 07 Bug 闭环 —— Cody 永远卡「Thinking...」（LLM 挂起）

/ diagnose 流程闭环。证据图 `~/WorkSpace/DataVolume/pics/PixPin_2026-06-01_01-43-01.png`（多条助手消息卡 Thinking...）。

## Phase 1-2 反馈环 + 复现
- curl 后端 SSE（最干净信号）：`/advisor/stream` 20-40s 一个事件都没返回。
- DB `agent_sessions`：17:39 后大量 `failed`，错误 `LLM stream failed: deepseek request failed after 3 attempts: Post .../v1/chat/completions: context deadline exceeded (Client.Timeout exceeded while awaiting headers)`，耗时 271-300s（90s×3 重试）；新请求 `running` 卡住。

## Phase 3-4 假设 + 定位
- host curl DeepSeek chat-completions：**200 / 2.1s（正常）**；cody-verify 网络临时容器 → DeepSeek：**202 / 1.5s（正常）**。→ **网络与 DeepSeek 本身没问题**。
- 唯独 cody-server **进程**的请求挂死「awaiting headers」。→ 进程 HTTP client 连接池问题。
- **验证假设**：重启 cody-server 清连接池 → 全新请求立即正常流式（`text_delta "Hi" "!" "👋"` + `session_done`）。→ **证实是连接池被 stale/hung keep-alive 连接污染**（17:39 DeepSeek 一次抖动留下坏连接 + 几小时几十次测试，client 复用死连接挂到超时、且不丢弃）。

**根因**：`pkg/generation/openai_compatible.go` 的 client 只设 `Client.Timeout`、**无自定义 `http.Transport`** → 默认 transport 无 `ResponseHeaderTimeout`，stale 连接复用挂死 90s 才失败、且 idle 连接不主动丢。非 Cody 代码回归（LLM 路径是没改过的后端 infra）。

## Phase 5 修复（两层）
1. **后端鲁棒（d792ddc，也关乎生产）**：`NewOpenAICompatibleClient` 用 `DefaultTransport.Clone()` 配 `ResponseHeaderTimeout=30s` + `IdleConnTimeout=60s` + Dialer/TLS/MaxIdleConns → hung 连接 30s 快速失败、stale 连接主动丢弃，不再污染池。
2. **前端 UX（ec78924）**：原 LLM 挂起时 Cody 永远显 Thinking、不报错。补：① store 流式**看门狗**（45s 无事件即中止+cancelSession+失败态「响应超时，请重试」，每事件重置、不误杀活跃流）；② chat-message committed 空消息显「（无回复）」而非 Thinking（与 live 流式态职责分离）；③ 失败态「重试」按钮（retryLastMessage）。

## Phase 6 验证 + 复盘
- 原复现不再现：重建 server+frontend，真机发送恢复正常流式；空 committed 显「无回复」、committed 区无残留 Thinking（3/3）；go build + tsc exit 0；Cody 几何/滚动防回归标记完好。
- **什么能预防**：① LLM HTTP client 一开始就该配 transport 超时（已补，主栈同款代码也受益）；② 前端流式一开始就该有看门狗+失败态（已补）。深层=外部依赖（LLM API）的故障韧性此前缺失，前后端各补一层。
- 注：看门狗 45s 与重试为代码级审查通过（root cause 修复后无法再轻易模拟 LLM 挂起来跑触发）。

## 立即缓解
重启 cody-server 已即时恢复（连接池清空）；新镜像（含 transport 修复）已部署隔离栈，长跑也不再积累坏连接。
