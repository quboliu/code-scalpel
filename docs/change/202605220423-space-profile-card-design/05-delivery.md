# 交付总结与闭环

## 文档信息

- Task ID: 202605220423-space-profile-card-design
- 日期: 2026-05-22

## 变更说明

本任务将用户关于项目 Space 模块与 `profile-card.md` 的需求落盘，并给出详细设计。没有修改业务代码、配置或数据库结构。

新增文档：

- `01-requirements.md`：需求背景、目标、非目标、约束、风险和验收标准。
- `02-current-state.md`：现有 Overview、Files、Workspace、MarkdownView、Agent Workbench、Skill、Artifact 等模块现状。
- `03-design.md`：详细方案，包括数据模型、API、前端、生成 pipeline、双语策略、Workbench 注册、灰度、监控和验证。
- `04-verification.md`：本次文档任务验证记录。
- `05-delivery.md`：交付闭环。
- `06-review-feedback.md`：Claude/Gemini/独立 agent 评审记录与采纳情况。
- `commands.md`：命令与工具记录。

## 为什么这么设计

核心判断是：`Space` 应该作为项目知识资产的一等领域模型，而不是把现有 Documents、Artifacts 或源码 Files 勉强复用。`profile-card.md` 应该是一份 Space 文件，同时由 Overview 渲染，并由 Workbench 可见的系统 skill 生成。这样可以保证内容唯一、能力透明、生成可追溯、后续可编辑。

## 是否有配置、接口、数据变更

本任务没有实际配置、接口、数据库变更。设计中建议后续新增 Space API、Space 数据表和 `project_profile_card` 系统 skill，后续实现阶段应按 P 级变更执行。

## 已知限制

1. 本次只交付设计，不包含可运行功能。
2. 具体 UI 细节、CSV 编辑器选型、对象存储上传协议可在实施任务中进一步细化。
3. 经外部评审修正后，双语内容采用“物理多文件”设计：`profile-card.md` 为中文默认文件，`profile-card.en.md` 为英文文件，避免多语言正文塞入单个 JSON 字段导致文件语义和编辑一致性问题。

## 闭环验收

| 验收项 | 状态 | 说明 |
| --- | --- | --- |
| 完整复述并落盘需求 | 通过 | 已写入 `01-requirements.md` |
| 分析当前实现 | 通过 | 已写入 `02-current-state.md` |
| 给出详细设计 | 通过 | 已写入 `03-design.md` |
| 覆盖 Overview 默认展示 | 通过 | 设计中明确 Overview 读取 Space profile-card |
| 覆盖中英文双语 | 通过 | 设计中定义 `profile-card.md` / `profile-card.en.md` 两个 Space 文件 |
| 覆盖 Workbench 注册 | 通过 | 设计中定义 `project_profile_card` 系统 skill |
| 记录命令 | 通过 | 已写入 `commands.md` |

## 上线建议

不可直接发布，因为还没有代码实现。经 Gemini 和独立 agent 评审修订后，设计可进入 P 级实施拆分；不建议一次性全量实现，优先完成只读 Space + 手动生成 profile-card，再逐步打开编辑、自动触发和灰度。

## 后续待办

1. 拆分实现 issue：数据模型/API、前端 Space、预览编辑器、profile-card skill、Overview 集成、自动触发。
2. 明确 CSV 编辑器实现方式和大文件限制。
3. 为 `project_profile_card` 生成工具补充测试数据和标准样例。
4. 制定数据库迁移和回滚脚本。
5. 实施前把 `project_space_profile_jobs` worker、Workbench 运行入口、profile group 状态和安全校验列入首批 issue。
