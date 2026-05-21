# 02 现状分析

## 文档信息

- Task ID: 202605211020-skill-card-covers
- 需求标题: 为 `/skills` 页面技能卡片添加封面图
- 日期: 2026-05-21
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `web/app/src/app/(dashboard)/skills/page.tsx`
- 关键服务: `pkg/api/agent/handler.go`、`pkg/agent/session.go`
- 关键页面: `SkillCard` 函数和 `SkillDetailModal` / `SkillEditor`
- 配置位置: 技能模型的 `Config string` jsonb 字段

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/skills/page.tsx` | `/skills` 卡片列表与当前 60px 渐变 header | 是 |
| `web/app/src/components/skills/skill-editor.tsx` | 共享技能编辑器，包含表单/JSON/SKILL.md 三视图 | 是 |
| `web/app/src/components/skills/skill-detail-modal.tsx` | 技能详情弹窗，控制 system 只读 | 否 |
| `web/app/src/lib/api.ts` | 前端 Skill 类型定义 | 可能不需要，`config` 已存在 |
| `internal/models/skill.go` | 后端技能模型 | 否 |
| `pkg/api/agent/handler.go` | 技能创建/更新接口 | 否 |
| `pkg/agent/session.go` | 技能复制与更新的存储逻辑 | 是，复制时需保留 `config` |
| `internal/bootstrap/seed_skills.go` | 系统技能 seed | 否 |
| `web/app/public/` | 前端静态素材 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户打开 /skills
  -> api.agent.listSkills()
  -> GET /agent/skills
  -> engine.ListSkills()
  -> store.ListSkills()
  -> page.tsx 渲染 SkillCard
```

```text
用户编辑技能
  -> SkillDetailModal
  -> SkillEditor
  -> api.agent.updateSkill(id, payload)
  -> PUT /agent/skills/:id
  -> engine.UpdateSkill()
  -> store.UpdateSkill()
  -> skills.config 更新
```

### 2.2 关键调用说明

- `/skills` 页面通过 React Query 拉取技能列表。
- `SkillCard` 当前直接使用浅色 Tailwind 渐变作为 header。
- `SkillEditor` 内部通过 `parseConfig()` 把 `skill.config` 字符串转成草稿对象，保存时整体提交 `config`。
- `UpdateSkill` 存储层会拒绝 `visibility = system` 的技能更新。

## 3. 当前实现机制

### 3.1 功能行为

- 卡片顶部固定高度 60px，样式为 `bg-gradient-to-r from-slate-50 to-gray-50`。
- 卡片 header 内显示分类、执行模式和内置标记。
- 编辑器外观字段只有 `icon` 和 `color`。
- JSON 视图展示完整 draft 投影，其中包含 `config`。

### 3.2 关键逻辑

- 技能 `config` 是 jsonb 字符串，前端 draft 中作为 `Record<string, unknown>`。
- 创建技能时 `CreateSkillHandler` 接收 `Config json.RawMessage` 并写入 `Skill.Config`。
- 更新技能时 `UpdateSkillHandler` 对 `config` 做 JSON 序列化后写入。
- 存储层 `UpdateSkill` 明确禁止 system 技能更新。

### 3.3 已有保护/约束

- 内置技能详情弹窗会以 `readOnly={isSystem}` 调用编辑器。
- 编辑器 readOnly 状态会禁用表单控件和 Monaco 编辑器。
- system 技能即使绕过前端，后端存储层也拒绝更新。

## 4. 已知问题

- `/skills` 卡片没有真实封面素材。
- 技能模型没有独立封面字段。
- 技能复制逻辑当前未复制 `Config`，复制后会丢失已有扩展配置，也不利于保留自定义封面。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- 技能列表 UI。
- 技能编辑器表单视图与 JSON 视图。
- 技能复制存储逻辑。
- 前端静态资源。

### 5.2 相关接口

- `GET /agent/skills`: 返回 `config` 字符串。
- `POST /agent/skills`: 可接收 `config`。
- `PUT /agent/skills/:id`: 可更新 `config`。
- `POST /agent/skills/:id/copy`: 当前复制技能但未复制 `config`。

### 5.3 相关配置

无外部配置。

### 5.4 相关表结构 / 存储结构

- `skills.config` 是 jsonb，默认 `{}`。
- 本任务可在其中增加 `cover` 键，例如 `{"cover":"matrix-scan"}`。

## 6. 上下游影响

### 6.1 上游依赖

- 技能列表依赖后端返回的 `config`。
- 编辑器依赖 `SkillEditor` 内部 draft 与 API payload 字段。

### 6.2 下游影响

- 运行技能流程不读取 `config.cover`，不会影响 Agent 执行。
- 复制技能时保留 `config` 会改善已有扩展字段兼容性。

## 7. 现状结论

- 当前方案是否满足需求: 不满足，缺少封面素材、稳定分配和编辑入口。
- 主要缺口: 封面资源、确定性分配函数、`config.cover` 编辑控件、复制时保留 `config`。
- 后续设计重点: 避免数据库结构变更，限制封面选择为本地素材 ID，保持 system 只读。
