# 01-需求：v1.2 W14 — LSP client server-notif routing + workspace import 修复

> task-id：202605262206-v1.2-W14-lsp-workspace-bootstrap
> 等级：A（P 级风险：修共用 LSP client，影响 Java + Rust）

## 背景

W6.1 partial 修了 PACKAGE/ACCEPTS source fallback + shutdown 非致命，但**真跑 snapshot
依然 6-7 NT / 4 ET**，远低于 mock 单测 12 NT / 21 ET。Root cause：
- `pkg/analyzer/lsp/client.go:213-215` 在 readLoop 收到 server-sent notification (msg.ID
  为 nil) 时**直接 continue 丢弃**，分析器没法监听 `language/status` / `initialized` /
  `workspace/loaded` 等 jdt.ls + rust-analyzer 的就绪通知
- `javajdt/analyzer.go:97-101` 用硬 sleep 5s 等 workspace，命中率低
- `rustanalyzer/analyzer.go:94-99` 完全不等

后果：Initialize 完成但 workspace 没真 import → documentSymbol 降级到 outline-only
（detail 空 / 嵌套丢失 / typeHierarchy/callHierarchy 返空）。

## 目标

1. **LSP client** 加 server-notif handler 机制（callback channel 或 handler map）
2. **javajdt + rustanalyzer** 监听 server `language/status state=Ready` 通知，替代硬 sleep
   （超时 fallback 仍用 sleep 5s）
3. **可选**：javajdt 触发 `workspace/executeCommand "java.project.importProject"` 强制 import
4. 修后 mock 单测全过；真跑 snapshot **不强求** Java 12 NT/21 ET 全到位（jdt.ls workspace
   bootstrap 是另一个 layer），但**至少 Initialize-after-ready 时序正确**

## 非目标

- 完全修复 isolated 模式 jdt.ls behavior（jdt.ls 本身的怪癖留 W6 已记录）
- rust-analyzer cargo metadata 初始化（依赖 host 网络 fetch deps）

## 影响范围（P 级 — 共用 LSP client）

- 修改：`pkg/analyzer/lsp/client.go`（**核心**，加 notification handler API）
- 修改：`pkg/analyzer/javajdt/analyzer.go`（用 notif handler 等 ready 信号）
- 修改：`pkg/analyzer/rustanalyzer/analyzer.go`（同上）
- 新增：`pkg/analyzer/lsp/client_test.go` 加 notification routing 单测
- 修改：`pkg/analyzer/javajdt/analyzer_test.go` + `pkg/analyzer/rustanalyzer/analyzer_test.go`
  mock LSP server 发 server-sent notification 验证

## P 级风险评估

- LSP client 是 Java JDT + Rust rust-analyzer 共用基础设施。break 这个文件会 regress
  两个 analyzer 全部 NT/ET 产出
- mitigation：
  - 必须保留现有 Request/Notify/Initialize/Shutdown API 不变（向后兼容）
  - 新增 API `client.OnNotification(method string, handler func(json.RawMessage))` 或
    `client.NotificationCh() <-chan ServerNotification`
  - readLoop 改动只在 ID 为 nil 分支增加处理，不动响应路径
  - 单测覆盖：响应路由保持不变；通知路由新增

## 回滚方案

- 单 commit revert
- 或临时 env var `CS_LSP_NOTIFY_DISABLE=true` 跳过 notif 处理（保留硬 sleep 行为）

## 验收

- `go build/vet/test ./pkg/analyzer/...` PASS
- 新单测：mock LSP server 发 notification → client handler 收到
- mock LSP analyzer_test：发 `language/status state=Ready` → analyzer 不超时
- javajdt + rustanalyzer mock 单测全部仍 PASS
