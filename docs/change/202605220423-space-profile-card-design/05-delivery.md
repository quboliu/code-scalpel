# 交付总结与闭环

## 文档信息

- Task ID: 202605220423-space-profile-card-design
- 日期: 2026-05-22

## 变更说明

本任务已完成设计落盘并实现第一版项目 Space 与 profile-card 链路。

前期新增文档：

- `01-requirements.md`：需求背景、目标、非目标、约束、风险和验收标准。
- `02-current-state.md`：现有 Overview、Files、Workspace、MarkdownView、Agent Workbench、Skill、Artifact 等模块现状。
- `03-design.md`：详细方案，包括数据模型、API、前端、生成 pipeline、双语策略、Workbench 注册、灰度、监控和验证。
- `04-verification.md`：本次文档任务验证记录。
- `05-delivery.md`：交付闭环。
- `06-review-feedback.md`：Claude/Gemini/独立 agent 评审记录与采纳情况。
- `commands.md`：命令与工具记录。

本次代码实现：

- 新增 `project_space_items`、`project_space_revisions`、`project_space_profile_groups`、`project_space_profile_jobs` 模型并接入 AutoMigrate。
- 新增项目 Space API：树、内容读取、Markdown/CSV 编辑保存、创建文件、版本列表、profile-card 状态与读取。
- 新增 `/codesets/:id/space` 前端页面，支持 Space 文件树、Markdown/CSV 编辑、Markdown/CSV/Graphviz/SVG 预览。
- Overview 默认读取 Space profile-card，并在存在内容时展示。
- 注册 `project_profile_card` 系统 skill，用户可在 Agent Workbench 的 workflows 能力清单看到。
- API 监听分析任务完成事件，幂等触发中英文 profile-card 生成；Agent session 成功后把内容落到 `profile-card.md` / `profile-card.en.md`。

## 为什么这么设计

核心判断是：`Space` 应该作为项目知识资产的一等领域模型，而不是把现有 Documents、Artifacts 或源码 Files 勉强复用。`profile-card.md` 应该是一份 Space 文件，同时由 Overview 渲染，并由 Workbench 可见的系统 skill 生成。这样可以保证内容唯一、能力透明、生成可追溯、后续可编辑。

## 是否有配置、接口、数据变更

有数据库表新增和 API 新增，属于 P 级高风险变更范围：

- 数据表：`project_space_items`、`project_space_revisions`、`project_space_profile_groups`、`project_space_profile_jobs`。
- API：`/api/v1/projects/:id/space/*`。
- 系统能力：`project_profile_card`。
- 无生产配置变更、无鉴权策略变更、无部署脚本变更。

## 已知限制

1. 当前 Space 文件写入只覆盖 inline UTF-8 文本，PNG/JPEG 对象上传协议尚未实现。
2. CSV 编辑器为基础 textarea + 表格预览，尚未引入专业 CSV grid。
3. 自动生成依赖 API 进程已启用 Agent engine、Neo4j 和 LLM provider；缺少 LLM 时不会自动生成。
4. 真实端到端症状级验证尚未完成，需要集成环境配合。

## 闭环验收

| 验收项 | 状态 | 说明 |
| --- | --- | --- |
| 完整复述并落盘需求 | 通过 | 已写入 `01-requirements.md` |
| 分析当前实现 | 通过 | 已写入 `02-current-state.md` |
| 给出详细设计 | 通过 | 已写入 `03-design.md` |
| 覆盖 Overview 默认展示 | 通过 | 设计中明确 Overview 读取 Space profile-card |
| 覆盖中英文双语 | 通过 | 设计中定义 `profile-card.md` / `profile-card.en.md` 两个 Space 文件 |
| 覆盖 Workbench 注册 | 通过 | 已注册 `project_profile_card` 系统 skill |
| Space 模块可访问 | 通过 | 已新增 `/codesets/:id/space` 页面与 `/projects/:id/space/*` API |
| Markdown/CSV 编辑 | 通过 | 已支持 inline 文本编辑保存与版本记录 |
| 多类型预览 | 部分通过 | Markdown、CSV、Graphviz、SVG 已支持；PNG/JPEG 待对象存储上传链路 |
| Overview 默认展示 | 通过 | 已在 Overview 读取并展示已生成的 profile-card |
| 分析后自动触发 | 代码就绪 | 已监听 job completed 并触发中英文 skill；待集成环境症状级验证 |
| 记录命令 | 通过 | 已写入 `commands.md` |

## 上线建议

建议灰度发布。上线前必须在集成环境完成数据库迁移、真实分析任务、真实 LLM 生成、Overview 展示和 Space 编辑保存的症状级验证。若验证失败，可回滚代码并保留新增表不读写，或按数据库回滚预案移除新增 Space 表。

## 后续待办

1. 补充真实浏览器 E2E：Space 文件预览、Markdown/CSV 保存、Overview 展示、Workbench 可见。
2. 完成 PNG/JPEG 上传与对象存储预览。
3. 修复或迁移既有 `pkg/agent` SQLite 测试 schema，使完整测试套件可运行。
4. 为 profile-card 自动生成补充失败重试和管理界面。
5. 为 CSV 引入更完整的解析/编辑组件。
