# 需求分析

## 文档信息

- Task ID: 202605210011-skill-editor-multiview
- 日期: 2026-05-21
- 任务分级: A 级（常规功能开发，多文件改动，不涉及数据库结构与执行引擎变更）

## 需求背景

上一任务（202605202302-skills-card-detail-customize）让 `/skills` 卡片可点开、
自定义技能可编辑。当前编辑器 `SkillEditor` 只是一个表单，且只暴露了部分字段。

用户希望把技能的编辑体验做得更丰富：参考 VSCode 配置（Settings UI ⇄
settings.json）的范式，**同一份技能配置既能用表单改，也能用 markdown / JSON
源码改**，两种方式实时一致。

经讨论确认这是技能能力演进路线（L1 简单 / L2 带知识 / L3 带脚本 / L4 可编排）
中的「阶段一」，本任务**只做阶段一：多视图编辑器**，不涉及附件、脚本沙箱、
编排升级，也不为后续阶段预留设计。

## 目标

1. 技能编辑器升级为三视图：**表单 / JSON / SKILL.md**，三视图编辑同一份草稿，
   切换时保持一致。
2. 表单视图补全当前未暴露的可编辑字段（分类、作用对象、工具白名单、图标、
   颜色、模型等）。
3. JSON 视图是技能的完整可编辑投影，作为「完整真相」视图，所有技能通用。
4. SKILL.md 视图（YAML frontmatter + markdown 正文）针对 freeform 技能，
   与后端既有 `skill_md.go` 的解析格式对齐。

## 非目标

- 不改 `Skill` 数据库表结构。
- 不改技能执行引擎（strategy/freeform 的运行逻辑）。
- 不做技能附件 / 参考文件（L2）、不做脚本执行（L3）、不做编排升级（L4）。
- 不引入新的前端依赖（复用已装的 `@monaco-editor/react`）。
- strategy 技能的 SKILL.md 视图不强求——SKILL.md 对线性 `steps` 表达不自然，
  该视图仅对 freeform 技能开放。

## 输入输出

- 输入：用户在技能详情弹窗 / 项目工作台中的编辑操作（表单控件、JSON 文本、
  SKILL.md 文本）。
- 输出：经三视图任一编辑得到的统一技能草稿，保存为 `createSkill` /
  `updateSkill` 请求。

## 影响范围

- 前端：共享组件 `SkillEditor`（详情弹窗与项目工作台共用）、新增 SKILL.md
  序列化/解析工具。
- 后端：`createSkillRequest` 与 `CreateSkillHandler`、`UpdateSkillHandler` 的
  字段白名单补全（handler 层，不动 model 与引擎）。

## 约束条件

- 遵循 CLAUDE.md 强制工作流，产出全 5 份交付文档。
- 落盘文档使用新加坡中文。
- 不新增前端依赖，避免触碰 `package-lock.json`（宿主机 node22 / 构建容器
  node18 的已知冲突）。
- JSON / SKILL.md 是「唯一真相对象」的视图——参考 VSCode 模型，源码视图与
  表单视图互为投影，不得各自为政。

## 风险点

- 三视图同步的正确性：源码（JSON / SKILL.md）可能存在语法错误，需要明确的
  解析失败处理，避免脏数据覆盖草稿或在错误状态下保存。
- SKILL.md 是有损视图：其 frontmatter 表达不了 `steps` / `execution_mode` /
  `output_format` / `target_type` / `config` / `model` 等字段，需明确该视图
  只覆盖 freeform 相关字段、其余字段保持草稿原值。
- `SkillEditor` 是共享组件，重构须保证详情弹窗与项目工作台两处都不被破坏。

## 验收标准

1. 技能编辑器有「表单 / JSON / SKILL.md」三个视图可切换。
2. 表单视图可编辑：名称、描述、分类、作用对象、执行模式、输出格式、工具白名单、
   步骤（strategy）、提示词、图标、颜色、模型。
3. 在某一视图改动后切到另一视图，改动一致体现（表单改 → JSON 同步，JSON 改 →
   表单同步，SKILL.md 改 → 表单/JSON 同步）。
4. JSON / SKILL.md 文本存在语法错误时，给出明确错误提示，且不允许在错误状态下
   切换视图或保存。
5. SKILL.md 视图仅对 freeform 技能开放；其格式与后端 `skill_md.go` 解析一致。
6. 保存后技能各字段正确落库（含此前未暴露的字段）。
7. 后端 `go build` / `go vet`、前端 `tsc` / `next build` 通过。
8. 详情弹窗与项目工作台（`/codesets/[id]/agent/decks`）两处编辑器均正常工作。
