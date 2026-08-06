# 04 验证 — 三个 CI 失败修绿（全本地复验）

## Slice 1 — Go Lint（根本解：升级 v2 + 清积压）
- 根因（版本门）：golangci-lint v1.64.8（go1.24 构建）拒 go1.25 项目 → 升级 **v2.12.2**（go1.26 构建）。
  `golangci-lint migrate` 把 .golangci.yml v1→v2；ci.yml `golangci-lint-action@v6→@v7` + `version: v2.12.2`
  （v6 只装 v1）。
- 暴露 152 积压 issue：`--fix` 自动修 56；剩 94 派 codex 按根因修（我 gatekeep）。
- **反作弊核查**：新增 //nolint = 0；.golangci.yml 仅我迁移（无新 disable/exclusion）。
- **独立复验（不信 codex 自报）**：`golangci-lint run` = **0 issues**；`go build ./...` OK；`go vet ./...` OK；
  `go test ./pkg/... ./internal/...` = **0 FAIL**。
- **抽查改法质量**：SA5011 用 evidence nil 守卫真修；errcheck 用 slog.Warn 真处理；19 个 unused 删除
  逐一确认全仓 0 引用（真死代码）。gofmt 重排 78 文件 = go1.26 gofmt 与旧版对齐差异、为 gofmt linter
  必需（确定性可信）。

## Slice 2 — Frontend Lint（根本解：补配置 + 修真实 hook bug）
- 根因：web/app 无 eslint 配置文件。补标准基线 `next/core-web-vitals`。
- 修 4 个**条件 hook 调用**真 bug（input/select/textarea 的 useId、streaming-message 的 useI18n）
  → 全部提到 early-return 前无条件调用；markdown-components forwardRef 补 displayName；
  PlateEditor 2 条指向未启用规则的 dead disable 注释删除（全量启 TS 插件会引爆 120 个 any，非本范围）。
- 复验：`npm run lint` 退出 **0**，0 error（45 warning 不致 fail）；`npx tsc --noEmit` = **0**。

## Slice 3 — Go Test broadcaster（根本解：修迟到订阅者真实产品 bug）
- 根因：`broadcaster.Subscribe` 不处理已终止会话 → RunAnalyze 异步秒完后才订阅，迟到订阅者错过
  session_done 永久阻塞（CI -race 下 TestEventBroadcasting 卡 10min 超时真因；生产 SSE late-subscriber 同病）。
- 修：broadcaster 记住终止事件（有界 256 防泄漏），Subscribe 时若会话已终止立即补发。
- 复验：新增 `TestBroadcaster_LateSubscriberReceivesTerminal`（确定性复刻竞态）+ `...RetentionBounded`
  全 PASS；`go test -race ./pkg/agent/` 3.4s 不 hang。

## 待 CI 终验（自托管 runner）
push 后 6 个 job 应全绿：Go Lint（v2 0 issues）/ Go Test（broadcaster 修复 + 全单测）/
Frontend Check（lint+test+build）/ 其余照常。
