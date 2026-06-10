# 01 需求 — 修绿 CI 的 3 个预存失败

级别：A（多 slice：CI 配置 + 前端组件 + 后端 agent 产品修复 + 测试）

## 背景
自托管 runner 切换闭环后（task 202606091511），CI 首次能真跑 → 暴露账单封顶 4 天遮住的 3 个
**预存**失败（均本地复现，证非切换引入）。用户要求把这 3 个修绿，让 CI 真正"照旧"该有的绿。

## 三个失败（一手证据）
1. **Go Lint**：golangci-lint 1.64.8（go1.24 构建）拒绝运行——go.mod 目标 `go 1.25.0` > 其构建版本。
2. **Frontend Lint**：web/app 无 eslint 配置文件，`next lint` 弹交互向导→exit 1（本地复现）。
3. **Go Test**：`pkg/agent.TestEventBroadcasting` 在 CI `-race` 下卡 `sync.WaitGroup.Wait` 10 分钟超时
   ——订阅竞态：RunAnalyze 异步启动后才 SubscribeSession，会话秒完则迟到订阅者错过 session_done。

## 目标
3 个失败全部修绿，且修法是标准方案（不糊弄/不七拼八凑）：
- Go Lint：让 lint 在 go1.25+ 项目上能跑（保持现有规则行为）。
- Frontend：补 eslint 配置 + 修真实 lint Error（rules-of-hooks）。
- Go Test：修订阅竞态（含真实产品 bug：迟到 SSE 订阅者会 hang）。

## 非目标
- 不做 golangci-lint v1→v2 大迁移（除非是最简正确路径）；不改 lint 规则集。
- 不重构 agent 引擎；只修订阅竞态这一具体正确性问题。
- dependabot PR 处理另议（需先 CI 绿）。

## 验收
- 本地：`golangci-lint run` 绿、`npm run lint` 绿、`go test -race ./pkg/agent/`（含强制竞态场景）绿。
- CI：push 后 6 个 job 全绿（自托管 runner）。
