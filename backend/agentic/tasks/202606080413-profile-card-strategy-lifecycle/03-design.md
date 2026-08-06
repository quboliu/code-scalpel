# 03 方案设计

## 候选方案

### 方案 A：只抽 `isProjectProfileCardSkill`

新增一个判断函数，替换散落的 slug 比较。

优点：改动最小。

缺点：slug 判断仍散落，profile card 行为没有集中。

### 方案 B：抽 lifecycle no-op Module

新增 `profileCardStrategyLifecycle`：

- `enabled()` 判断是否是 profile card。
- `markPhase(...)`：普通 skill no-op。
- `markFailedIfNeeded(...)`：普通 skill 或 success no-op。
- `finalizeReport(...)`：普通 skill 原样返回 report；profile card 做 sanitize / validate / retry / persist。

优点：通用 strategy Module 不再直接知道 profile card slug，profile card 行为集中。

缺点：新增一个小结构，但它承载真实生命周期规则。

## 最终方案

采用方案 B。

## 实施切片

1. 新增 `pkg/agent/profile_card_strategy.go`。
2. 在 `executeCardStrategy` 创建 `profileCard := newProfileCardStrategyLifecycle(e, deck)`。
3. `executeCardStrategy` 的 failed defer 改用 lifecycle。
4. `runCardStrategySteps` 参数增加 lifecycle，step 后调用 `markPhase(... tools)`。
5. `finalizeCardStrategyOutput` 参数增加 lifecycle，synthesis / persist 流程改用 lifecycle。
6. 补单测覆盖普通 skill no-op 与 profile card validation retry。

## 兼容性

- 底层 `markProjectProfileCardFailed` / `markProjectProfileCardPhase` / `persistProjectProfileCard` 不改。
- session status / event payload 保持不变。
- profile card retry prompt 规则保持不变。

## 回滚方案

无数据库迁移。若出现异常，回滚本 commit 即可恢复散落判断实现。

## 验证方案

- `go test ./pkg/agent ./pkg/api/doccreation`
- `git diff --check`
- `docker compose -f deployments/docker-compose.yml up -d --build server`
- `curl -fsS http://localhost:8080/health`
