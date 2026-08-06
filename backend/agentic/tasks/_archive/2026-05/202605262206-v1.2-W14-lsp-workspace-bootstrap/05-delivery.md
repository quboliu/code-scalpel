# 05-交付：v1.2 W14 — LSP client server-notif routing + workspace ready wait

> task-id：202605262206-v1.2-W14-lsp-workspace-bootstrap

## 状态

✅ **已闭环**：LSP client notification routing 解锁 + workspace ready 等待替代硬 sleep 5s。

## 变更总览

### 修改

- `pkg/analyzer/lsp/client.go`（+58 行）：
  - 新增 `ServerNotification{Method, Params}` 类型
  - Client struct 加 `notifCh chan ServerNotification` (256 buffer) + `readDone chan struct{}`
  - `NewClient()` 初始化 notification channel
  - 新增 API：`Notifications() <-chan ServerNotification`
  - `isEmptyID()` helper 识别空 id
  - `readLoop()` 新增分支：`method != "" && empty id` → 投递到 notifCh（buffered，不阻塞 readLoop）
  - 响应路由保持现状不变（向后兼容硬要求）
  - 关闭顺序：readLoop 唯一 sender，退出时 close(notifCh)；Close/Shutdown 等 readDone 退出后返回
- `pkg/analyzer/lsp/client_test.go`：新增 notification routing 单测
- `pkg/analyzer/lsp/mock_test.go`：mock server 支持推 server-sent notification

- `pkg/analyzer/javajdt/analyzer.go`：替换 `time.After(workspaceReadyDelay)` 硬 sleep 为 `waitJdtReady()`，监听 `language/status` `Ready`/`Started` 通知
- `pkg/analyzer/javajdt/analyzer_test.go`：mock 在 Initialize 响应后立即推 Ready 通知，验证加速

- `pkg/analyzer/rustanalyzer/analyzer.go`：Initialize 后加 `waitRustReady()`，监听任意 server notification 作为 ready 信号
- `pkg/analyzer/rustanalyzer/analyzer_test.go`：mock 推 `$/progress` 通知验证 ready 等待

## 验证

- 三连 PASS：build / vet / test
- 加速测试实测：Java 0.10s + Rust 0.09s（vs 5s hard sleep baseline）
- 向后兼容：所有 W6/W6.1/W8/W9/W10 现有 mock 单测仍 PASS
- W13 regression：worker 单测 PASS

## 闭环结论

### 已闭环

- LSP client server-sent notification routing 解锁
- Java + Rust analyzer 启动加速 5s → 100ms 量级
- 向后兼容硬要求满足：Request/Notify/Initialize/Shutdown/Close API 不变
- 并发安全：唯一 sender (readLoop) 退出时 close channel，无 send-on-closed panic

### W6.1 deeper bootstrap 状态

W14 解决了 LSP 协议层 + analyzer 等待层。但 **jdt.ls + rust-analyzer 在 isolated 文件模式下
的 detail 空 / 嵌套丢失问题是 LSP server 自身行为**，不在 LSP client 层能修。真跑 snapshot
能否达到 mock 单测的 12 NT / 21 ET 取决于：
- jdt.ls 真正 import 了 .project（W6 fixture 已加 .project + .classpath）
- rust-analyzer cargo metadata 真正跑起来

W14 的真正价值是 **不再卡在硬 sleep 5s**，让 worker 真跑提速 + 让真实 server notification
未来可被进一步使用（W15 docker e2e 时可观察 jdt.ls 实际推什么 notif，决定后续 fine-tune）。

## 派单回顾

- codex (gpt-5.5 high, sandbox workspace-write) 独跑 worktree `feat/w14-lsp-bootstrap`：
  151,460 tokens / ~12 min
- 中途撞 1 次 build FAIL（test 引用 Notifications() 在 method 实现之前）→ codex 自修，
  立刻补 method 实现
- 与 W13 codex 完全并行 disjoint：W13 改 cmd/worker + pkg/worker，W14 改
  pkg/analyzer/lsp + javajdt/analyzer.go + rustanalyzer/analyzer.go
- Claude 主仓：合并 + 三连验证 + worker regression check + commit
