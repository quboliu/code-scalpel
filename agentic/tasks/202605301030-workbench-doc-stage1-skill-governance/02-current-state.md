# 02 现状分析

## 当前实现位置

- Skill 模型定义在 `internal/models/skill.go`，已包含 `namespace`、`target_type`、`visibility`、`owner_id`、`project_id` 等字段。
- Skill API 入口在 `pkg/api/agent/handler.go`：
  - `PUT /agent/skills/:id` 进入 `UpdateSkillHandler`，最终调用 `SessionStore.UpdateSkill`。
  - `POST /agent/skills/:id/copy` 进入 `CopySkillHandler`，最终调用 `SessionStore.CopySkill`。
- Skill 持久化逻辑在 `pkg/agent/session.go`。

## 已实现能力

- `UpdateSkill` 在更新前读取原 skill，并在 `visibility = system` 时返回错误，阻止直接编辑系统内置 skill。
- `DeleteSkill` 同样拒绝删除系统内置 skill。
- `CopySkill` 会读取原 skill，生成 `private` visibility 的用户副本，并继承 prompt、tools、steps、config、output_format、model 等主体配置。
- `CopySkill` 支持可选 `project_id` 绑定，并会校验目标 project 存在。

## 缺口

- `CopySkill` 当前没有显式复制 `Namespace` 字段。
- 因为 `skills.namespace` 数据库默认值是 `code`，系统 `doc` skill 被复制后可能落入 `code` namespace，导致文档工作台无法稳定把副本识别为文档向能力。
- 系统 skill readonly 虽已有实现，但缺少针对 `UpdateSkill` 的回归测试。
- doc namespace copy 继承同样缺少回归测试。

## 影响范围

- 后端影响范围限定在 `pkg/agent/session.go` 的 skill copy 行为。
- API 路由、请求/响应结构不需要变更。
- 前端不需要变更；前端依赖的是复制后的 namespace 与 visibility 语义稳定。

## 结论

US-38（系统内置 skill 只读）代码层已实现，但缺少测试闭环。US-37（doc namespace 可复制并保持语义）存在明确缺口：复制时未继承 namespace，需要修复并补测试。
