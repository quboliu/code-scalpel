# 05 交付总结与闭环

- **task-id**：202607052120-authz-choke-point
- **状态**：已闭环（评审红线 R1 授权收敛清账，A3 完成）

## 变更说明

1. **新增 `pkg/authz`**（组长亲自实现，安全核心）：`Can(subject, action, resource) bool` 单一授权决策点——owner 全权（与收敛前逐字等价）+ public-read + collaborator 角色扩展 + fail-closed（nil/zero owner 拒）；`Subject` 维度为 org/RBAC/配额预留；`User()` / `Owned()` 构造器；穷举单测锁语义（owner 等价 / IDOR 拒绝 / public / collaborator / nil-zero）。
2. **收敛 23 处显式 owner 比较**（codex 机械替换 + 组长逐行 review）：19 拒绝分支 `if !authz.Can(...)` + 4 正向 bool；14 个 service 文件；各模块 `ErrNotAuthorized` 哨兵与错误映射不变（含 ErrNotFound 隐藏存在性等语义变体）；`binding_service.go:297` 资源间一致性检查明确留守未转。

## 取证订正

评审「92 处散布检查」= `ErrNotAuthorized` 字符串全部出现的过度计数（哨兵定义 + 返回 + handler 映射）。真实显式授权决策点 **23 个**；其余授权走 query 层 `WHERE owner_id = ?` scoping（隐式安全，非本任务面）；collaborator ACL（doc 模块）为独立策略，本期留守。

## 验证结论（详见 04）

- `pkg/authz` 穷举单测 + 全量 api 包测试（真实环境 23 包）全绿；组长逐行 review 23/23（极性/owner 变量/nil 守卫/留守项）；
- **live IDOR 探针（真实部署端点）**：非所有者 B 访问 A 的 project graph → **403**；所有者 A → **200**。收敛后的 authz choke point 在生产端点正确执行 owner 授权，越权面未扩大。
- 主栈 /health 200、登录 200。

## 风险与回滚

- 纯逻辑重构，无 schema/数据/API 变更；收敛前后 owner-only 行为逐字等价；回滚 = revert 单 commit，无数据影响。

## 遗留交接

- collaborator ACL（doc 模块）接入 `Collaborative` 扩展 → 后续；
- org/team/RBAC/配额挂 `Subject` 维度 + `Can` 策略 → Phase 2；
- query 层 owner scoping 未纳入（隐式安全，若future 要统一可加 `authz.Scope` 辅助）。
