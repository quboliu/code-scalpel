# 05 交付 — 修绿 CI 三个预存失败（已闭环，待 CI 终验）

## 任务
自托管 runner 切换后 CI 首次能跑，暴露 3 个账单封顶期间遮住的预存失败。按"只走根本解、禁屏蔽"
（见 feedback_root_cause_no_workaround）全部修绿。

## 变更（3 个独立 slice）
1. **Slice 1 Go Lint**：golangci-lint v1.64.8→**v2.12.2**（根治 go 版本门，非绕过）；.golangci.yml
   migrate 到 v2；ci.yml action v6→v7 + pin version。--fix 自动修 56 + codex 按根因修 94 积压 issue
   （我 gatekeep：0 nolint、未屏蔽、独立复验 lint/build/vet/全单测全绿）。含 1 个真实 SA5011 nil-deref
   修复 + 19 处死代码删除 + go1.26 gofmt 重排。
2. **Slice 2 Frontend**：补 `next/core-web-vitals` eslint 配置；修 4 个条件 hook 真 bug + displayName +
   删 dead disable 注释。lint 0 error。
3. **Slice 3 broadcaster**：修迟到订阅者丢终止事件的真实产品 bug（broadcaster 记终止事件 + 迟到补发，
   有界防泄漏）+ 确定性测试。根治 CI TestEventBroadcasting 10min 超时 + 生产 SSE late-subscriber hang。

## 闭环验收
- 本地全绿：golangci-lint 0 issues / go build / go vet / go test ./pkg/... ./internal/... 0 FAIL /
  前端 npm lint 0 error / tsc 0 / pkg/agent -race 不 hang。
- 反作弊核查通过（codex 无 nolint、未动 lint 配置屏蔽）。
- 全部根本解，无任何 workaround/屏蔽。

## 已完成项
3 个 slice 全部修复 + 验证 + 文档。codex 协作产出 lint 清零（task 202606092240），我 gatekeep 复验。

## CI 终验（已闭环，2026-06-10）
首轮 push（8a589343）4 绿 2 红，两红均自托管环境根因（非代码）：
- Go Lint：golangci-lint-action@v7 默认用 GitHub 缓存服务，受账单封顶 → 16min 后 Error: aborted
  （同 setup-go 缓存挂起根因）→ 加 `skip-cache: true`。
- Frontend Test：CI Node 18 缺 node:util styleText（测试依赖需 20.12+）→ ci.yml+security.yml Node 18→20。
- 第 4 个 commit f0a319cd。本地 node v22 验证：前端 lint 0 error / vitest 154 全绿 / next build OK。

**run 27251690858（commit f0a319cd）= 6 job 全绿**：Go Lint / Go Test / Go Build / Frontend Check /
Integration / Agent Eval 全 success。账单仍红 = 自托管绕开 spending-limit 封顶再次证实。**CI 完整恢复绿。**

## 已闭环
4 个 commit（0627b018 broadcaster / de46ad6a 前端 / 8a589343 lint / f0a319cd CI 环境）。三个预存失败
+ 两个自托管环境问题全部根本解修复，CI 6 job 全绿。

## 后续（非本任务）
dependabot PR（16 个）现可被绿 CI 验证后处理。

## 风险/回滚
3 slice 独立可 revert。Slice 1 大 diff（200+ 文件，含 gofmt 重排）但经全单测验证无回归；
gofmt 重排确定性可信。
