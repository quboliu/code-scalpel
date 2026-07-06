# 03 方案设计（P 级，含风险/回滚/灰度/监控）

- **task-id**：202607052120-authz-choke-point
- **分工**：`pkg/authz` 由 Claude **亲自实现**（安全核心 + 穷举单测，已完成）；23 站点的机械文本收敛派 codex，Claude **逐行 review 每处**；部署后 Claude 亲自跑 live IDOR 探针。

## authz 包（已建，见 pkg/authz/authz.go）

`Can(subject, action, resource) bool`——策略：① owner 全权（覆盖当前全部站点，行为等价）；② public 资源放行 read；③ collaborator 按角色；④ 其余 fail-closed。`User(userID)` 构主体、`Owned(ownerID)` 构 owner-only 资源。穷举单测已绿（owner 等价/IDOR 拒绝/public/collaborator/nil-zero fail-closed）。

## 收敛变换（唯一模板，codex 严格照做）

**拒绝分支型（19 处）**：
```go
// 前
if X.OwnerID != userID {
    return ErrNotAuthorized
}
// 后
if !authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(X.OwnerID)) {
    return ErrNotAuthorized
}
```
（`X` 与原变量名一致；`return ErrNotAuthorized` 及其后续行原样保留；`write &&` 之类前置条件保留：`if write && !authz.Can(...)`。）

**正向 bool 型（4 处）**：
```go
// 前： return t != nil && t.OwnerID == userID
// 后： return t != nil && authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(t.OwnerID))
// 前： if ds.OwnerID == userID {
// 后： if authz.Can(authz.User(userID), authz.ActionWrite, authz.Owned(ds.OwnerID)) {
```
（nil 短路守卫 `t != nil &&` 必须保留在前——避免 nil.OwnerID panic。）

**须跳过**：`t.OwnerID != d.OwnerID`（资源间一致性，binding_service.go:296）——绝不转。

## 变更点

- 12 个 service 文件的 23 处比较；每文件加 `import ".../pkg/authz"`；各模块 `ErrNotAuthorized` 哨兵不动。

## 候选对比

| 决策 | 选定 | 理由 |
| --- | --- | --- |
| action 取值 | 统一 ActionWrite | owner-only 下 action 行为中立；统一 = 零判断误差；精确化待 public/collab 接入 |
| 保留各模块哨兵 vs 统一 authz.ErrForbidden | 保留各哨兵 | API 错误映射不变，零兼容风险；收敛的是**决策逻辑**不是错误类型 |
| codex 全收敛 vs Claude 手改 | codex + Claude 逐行 review | 23 处近同模板，机械；review 每行守住安全 |

## 风险评估（P 级）

| 风险 | 等级 | 缓解 |
| --- | --- | --- |
| 逻辑反转（`!` 漏加/多加）→ 授权绕过 | 高 | 模板固定（拒绝分支必带 `!Can`，正向不带）；Claude 逐行 diff review；authz 单测锁语义；live IDOR 探针 |
| 传错 owner 变量 | 中 | 变量名与原比较一致，diff 一眼可核 |
| 误转资源间比较 | 中 | 显式跳过清单；review 确认 296 行未动 |
| nil panic（正向 helper） | 中 | 保留 `t != nil &&` 短路守卫 |

## 回滚方案

- 纯逻辑重构，无 schema/数据/API 变更；回滚 = revert 单 commit；
- 收敛前后行为逐字等价（owner-only），回滚无数据影响。

## 灰度/监控

- 单机无灰度；部署后 live IDOR 探针 + nightly asset_auth/IDOR e2e 兜底；
- 授权拒绝仍走各模块 ErrNotAuthorized（可后续在 Can 加 metric，本期不加）。

## 验证方案

1. authz 穷举单测（已绿）；
2. codex 收敛后：`go build ./...` + `go vet` + 相关包测试 + Claude 逐行 review 23 处 diff + 确认 296 行未动；
3. 部署主栈；
4. **live IDOR 探针**：用户 A 建资源（如 codeset），用户 B token 访问/改 → ErrNotAuthorized/403；A 自己访问 → 正常；
5. /health + 登录 + codesets 冒烟。
