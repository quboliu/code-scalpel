# 01 需求分析

- **task-id**：202607052120-authz-choke-point
- **级别**：**P**（鉴权授权变更——安全红线）
- **来源**：架构评审红线 **R1** / 债务，一步到位项 **A3**。

## 背景（取证修正了评审的「92 处」）

评审说「92 处散布 OwnerID 手写比较」。取证证实：92 = `ErrNotAuthorized` 字符串全部出现的**过度计数**（含每模块的哨兵定义、handler 错误映射、return 语句）。**真正的显式 owner 比较授权决策点是 ~23 个**：
- 19 个干净 `OwnerID != userID`（owner-only，跨 12 模块）；
- 4 个正向 `OwnerID == userID`（generation/diagramset/diagramparadigm/doccreation）；
- 1 个 `t.OwnerID != d.OwnerID`（资源间一致性检查，**非用户授权，须跳过**）。

其余授权走 query 层 `WHERE owner_id = ?`（隐式安全，看不到别人的行，非本任务目标）；collaborator ACL 集中在 doc 模块（独立策略，本期留守）。

风险本质仍成立：授权决策散落在 N 个站点，漏一处即越权；无统一 policy 层，无法集中审计，org/RBAC/配额无处可挂。

## 目标

1. 建 `pkg/authz` 单一授权 choke point：`Can(subject, action, resource) bool`——subject/action/resource 三维模型，为 org/team/RBAC/配额预留维度（现只实现 owner-only + public-read + collaborator 扩展点）；
2. 把 ~23 个显式 owner 比较授权点收敛到 `authz.Can`——**行为逐字保持**（owner-only 资源 Can = ownerID==userID）；
3. 各模块保留自己的 `ErrNotAuthorized` 哨兵（API 兼容不变）；
4. 资源间一致性检查、query 层 scoping、collaborator ACL **不动**（非本任务面，明确留守）。

## 非目标

- 不实现 RBAC/org/配额执行（只留接口维度）；
- 不改 query 层 `WHERE owner_id` scoping；
- 不重构 collaborator ACL（doc 模块）。

## 用户故事

- 作为安全维护者，「谁能对什么资源做什么」的策略集中在一个包，加 org 成员/角色/配额只改 `Can` 一处，不再逐站点补丁；
- 作为攻击者，拿 A 用户 token 访问 B 用户的资源，仍被拒（行为不变，越权面不扩大）。

## 影响范围

- 新增 `pkg/authz`；改 12 个 service 文件的 ~23 处比较；无 schema、无 API 契约变更。

## 约束与风险（P 级）

- **最高风险**：收敛时逻辑反转或传错 owner → 授权绕过。缓解：authz 包穷举单测；收敛只碰精确 `OwnerID != userID` / `== userID` 模式，逐行 review；资源间比较显式跳过；部署后 live IDOR 探针（A 用户 token 访问 B 资源 → 拒）；nightly asset_auth/IDOR e2e 兜底；
- action 参数对 owner-only 资源不影响结果（owner==subject 恒 true），但它是 seam 契约的一部分（未来挂 public/collaborator 时按 action 门控）——收敛保持行为，seam 面向未来。

## 验收标准

1. `pkg/authz` 穷举单测全绿（owner 命中/未命中/public-read/collaborator 各分支）；
2. ~23 站点全部收敛，`go build ./...` + 相关包测试绿；资源间检查确认未误转；
3. 部署后 live IDOR 探针：A 用户建资源，B 用户 token 访问 → ErrNotAuthorized/403；A 自己访问 → 正常；
4. 主栈 /health + 登录 + 一条 owner-scoped 路径（如 codesets 列表/详情）冒烟正常。
