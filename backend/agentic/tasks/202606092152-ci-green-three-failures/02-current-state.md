# 02 现状 — 三个失败的根因（一手证据）

## Slice 1 — Go Lint
- CI 日志：`can't load config: the Go language version (go1.24) used to build golangci-lint is
  lower than the targeted Go version (1.25.0)`，golangci-lint **exit code 3**。
- `version: latest` 解析到 golangci-lint **1.64.8**（v1 末代，go1.24 构建）。
- go.mod = `go 1.25.0`；本地 toolchain go1.26.0。
- `.golangci.yml` 为 **v1 格式**（无 `version:`，含 gosimple/exportloopref 等 v1 专属）。
- v1.64.8 是 v1 终版、无 go1.25 构建；要 go1.25+ 支持须上 v2（最新 v2.12.2，配置格式不兼容需迁移）。

## Slice 2 — Frontend Lint
- `web/app` **无 .eslintrc/eslint.config 文件**；`package.json` lint=`next lint`，
  且 `eslint-config-next@14.2.21` + `eslint@8` **已装**（只差配置文件激活）。
- 本地补最小 `.eslintrc.json`(extends next/core-web-vitals) 后 `next lint` 能跑，暴露 **3 个真实 Error**：
  `react-hooks/rules-of-hooks` —— `React.useId` 在 input.tsx / select.tsx / textarea.tsx 中**条件调用**
  （+ 若干 exhaustive-deps warning，不致 fail）。

## Slice 3 — Go Test（pkg/agent）
- CI：`panic: test timed out after 10m0s`；goroutine 栈 `goroutine 404 [sync.WaitGroup.Wait, 9 min]
  pkg/agent.TestEventBroadcasting`。（大量 database/sql connectionOpener 是 **sqlite 空闲池红鲱鱼**。）
- 测试用 **in-memory sqlite + mockLLM/mockExecutor，hermetic、不需真实服务**；本地 `-race` 3.4s 过、
  CI 挂 = **竞态**：`engine.RunAnalyze`（异步起 loop）返回 sessionID 后测试**才** `SubscribeSession`；
  mock 使分析秒完，若 `session_done` 在订阅前 emit，迟到订阅者错过 → `for evt := range ch` 永阻 →
  `wg.Wait()` 挂到超时。CI -race 改调度 + 机器满载放大此竞态。
- `broadcaster.Subscribe`（broadcaster.go:64）只注册 channel，**不处理"会话已终止"的迟到订阅者**；
  `emit` 对已无订阅者的终止事件直接丢。**这是真实产品 bug**：生产前端 RunAnalyze 后才连 SSE，
  会话秒完则 SSE 同样收不到 session_done 而 hang。

## 影响判断
三者互相正交：Slice1=CI 配置；Slice2=前端组件+配置；Slice3=后端 broadcaster 产品修复。可独立实施。
