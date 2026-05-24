# 现状分析

## 文档信息

- Task ID: 202605210011-skill-editor-multiview
- 日期: 2026-05-21

## 当前实现位置

| 文件 | 角色 |
| --- | --- |
| `web/app/src/components/skills/skill-editor.tsx` | 共享技能编辑器 `SkillEditor`（上一任务抽取） |
| `web/app/src/components/skills/skill-detail-modal.tsx` | 技能详情弹窗，编辑态嵌入 `SkillEditor` |
| `web/app/src/app/(dashboard)/codesets/[id]/agent/decks/page.tsx` | 项目工作台，新建/编辑技能也用 `SkillEditor` |
| `pkg/api/agent/handler.go` | 技能 CRUD handler |
| `internal/models/skill.go` | `Skill` 模型 |
| `internal/bootstrap/skill_md.go` | SKILL.md 文件解析器（启动时灌入 `skills` 表） |

## SkillEditor 现状

`SkillEditor` 是一个纯表单组件，当前可编辑字段：

- name、description、execution_mode、output_format、prompt、steps（strategy）。

**未暴露编辑入口的字段**（`Skill` 模型里存在、表单里没有控件）：

- `slug`、`category`、`target_type`、`icon`、`color`、`model_provider`、
  `model_name`、`config`。
- `allowed_tools`：组件内有 `allowedTools` state 且保存时会提交，但**表单里
  没有任何修改它的 UI**——freeform 技能的工具白名单目前前端实际改不了。

## 后端 CRUD 字段现状

### 创建 `createSkillRequest`（handler.go）

字段：`name / slug / description / category / execution_mode / allowed_tools /
steps / prompt / output_format / icon / color`。

**缺失**：`target_type`、`config`、`model_provider`、`model_name`。

### 更新 `UpdateSkillHandler` 白名单（handler.go）

允许更新：`name / description / execution_mode / prompt / output_format /
icon / color / status / target_type / config`，以及 `steps / allowed_tools`。

**缺失**：`category`、`model_provider`、`model_name`。

> `slug` 不允许更新（技能稳定标识，更新会破坏引用），这一点保持现状。

## SKILL.md 解析现状（`internal/bootstrap/skill_md.go`）

后端启动时扫描 `skills/*/SKILL.md`，解析后 upsert 进 `skills` 表。这是 freeform
内置技能的源格式。权威格式：

```text
---
name: architecture_analyst
description: 资深架构师……
allowed_tools: [list_packages, detect_circular_deps, ...]
category: analysis
icon: Building2
color: blue
---
# 系统提示词正文（markdown）
```

frontmatter struct `skillMarkdownFrontmatter`：`name / description /
allowed_tools / category / icon / color`，正文 = `prompt`，`slug` = 目录名。

含义：
- SKILL.md ↔ skill 的映射**只覆盖 freeform 相关字段**；`steps` /
  `execution_mode` / `output_format` / `target_type` / `config` / `model` 在
  SKILL.md 中无对应表达。
- 该通道目前是**单向的**（文件 → DB），无 DB → 文件的反向序列化，也未暴露给
  前端。

## 前端可用基建

- `@monaco-editor/react` `^4.7.0` 已安装；现有用法可参考：
  `draw/components/CodeEditorPanel.tsx`、`file-browser/monaco-viewer.tsx`、
  `doc-collection/MarkdownSourceEditor.tsx`。
- 前端**无 YAML 库**——SKILL.md frontmatter schema 固定且简单，可手写最小
  序列化/解析器。
- `Skill` TS interface（`api.ts`）字段齐全；`createSkill` 入参为
  `Partial<Skill> & { name: string }`、`updateSkill` 入参为
  `Record<string, unknown>`，类型层面已足够宽，无需改动。

## 数据流 / 调用链

```text
[编辑] SkillEditor 表单 state → handleSave 组装对象
       → api.agent.updateSkill / createSkill
       → PUT/POST /agent/skills → UpdateSkillHandler/CreateSkillHandler
       → engine → SessionStore → skills 表
```

## 已知问题

1. 编辑器只有表单一种视图，无 JSON / markdown 源码编辑能力。
2. 表单未暴露约半数可编辑字段，`allowed_tools` 甚至无任何编辑 UI。
3. 后端 create/update 的字段集合不完整（见上），即便前端补了控件，部分字段
   也会被 handler 丢弃。
4. SKILL.md 与 skill 之间只有单向解析，没有面向编辑器的双向序列化。

## 可能受影响的上下游

- `SkillEditor` 被 `skill-detail-modal.tsx` 与 `decks/page.tsx` 共用，重构后
  两处都要回归验证。
- 后端 handler 字段白名单调整属公共接口的兼容性扩展（只增不减），不影响既有
  调用方。
