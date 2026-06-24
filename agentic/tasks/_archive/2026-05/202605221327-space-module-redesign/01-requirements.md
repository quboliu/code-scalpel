# 需求分析

## 文档信息

- Task ID: 202605221327-space-module-redesign
- 日期: 2026-05-22
- 任务分级: A 级（多文件前端重写 + 后端文件类型与文件管理扩展）
- 本轮交付范围: 仅产出经 codex 评审的最终方案（01/02/03 + UI 方案 + 评审修订），不改动代码

## 需求背景

`Space` 模块（路由 `/codesets/<id>/space`）是每个 codeset / 项目（例如示例项目 gin）的「知识资产空间」，
存放与该项目相关的产物和资料。当前实现是一个 387 行的单文件页面，能力朴素：

- 仅支持 Markdown / CSV / Graphviz / 图片 / SVG 五类文件。
- Markdown、CSV 的编辑只是一个纯 `<textarea>`，没有任何编辑增强。
- 没有 drawio、excalidraw、d2lang 文件的编辑与预览能力。
- 没有删除、重命名、移动、新建文件夹等文件管理能力。
- UI 是「左树 + 右源码/预览双栏」的最朴素布局，缺乏视觉设计。

用户要求重新设计该模块：把 Space 做成一个能承载多种产物类型、且每种类型都有「良好编辑与预览」的项目资料空间，并对 UI 做整体升级与美化。

## 目标

1. Space 支持以下文件类型，且每种都有良好的编辑与预览：
   - Markdown（`.md` / `.markdown`）
   - drawio（`.drawio`）
   - excalidraw（`.excalidraw`）
   - d2lang（`.d2`）
   - SVG（`.svg`）
   - 位图（`.jpg` / `.jpeg` / `.png`）
   - CSV（`.csv`）
2. Markdown 编辑/预览尽量模仿 Obsidian，并提供三种模式按钮切换：
   - 双栏（源码 + 实时预览）
   - Live Preview（所见即所得）
   - 阅读（纯预览）
3. CSV 编辑/预览支持两种模式：原生 CSV 文本模式、渲染成可编辑表格的模式。
4. drawio / excalidraw / d2lang 的编辑与预览能力复用 `draw` 模块已有的引擎与画布组件。
5. UI 整体升级与美化，UI 设计部分由 agy 产出，方案中整合。
6. 汇总最终方案后交 codex（本地 CLI Agent）评审，评估其评审意见并据此修订方案。

## 非目标

- 本轮不实施任何代码改动（用户明确：只到经 codex 评审的最终方案）。
- 不改动 `profile-card.md` 自动生成 pipeline 的业务逻辑（Space 仍是其落盘目标，编辑器对它复用 Markdown 能力即可）。
- 不引入对象存储（`object` backend）后端实现，沿用现有 `inline` 存储边界（除非评审强烈要求）。
- 不做 Space 文件的多人实时协同编辑。
- 不改动 `draw` 模块本身的功能与路由。

## 输入与输出

- 输入：
  - 现有 Space 前端页面 `web/app/src/app/(dashboard)/codesets/[id]/space/page.tsx`
  - 现有 Space 后端 `pkg/api/space/`、模型 `internal/models/project_space.go`
  - `draw` 模块可复用资产：引擎注册表、Monaco 编辑器面板、drawio / excalidraw 画布、d2 引擎、SVG 预览面板
  - `doc-collection` 可复用资产：`MarkdownView`（已含 Obsidian 渲染）
  - agy 产出的 UI 设计方案
- 输出：
  - `01-requirements.md`（本文件）
  - `02-current-state.md`（现状分析）
  - `03-design.md`（最终方案设计，整合 agy UI 方案与 codex 评审修订）
  - `commands.md`（命令记录）
  - `05-delivery.md`（豁免说明：本轮为纯设计任务，闭环说明）

## 影响范围

虽然本轮不改代码，但方案需明确实施时的影响范围，便于后续立项：

- 前端：`space/page.tsx` 整体重写，新增 Space 专用组件目录；复用 `draw` 模块组件。
- 后端：`pkg/api/space/`（`inferFileKind` 扩展文件类型、新增文件管理路由）、`internal/models/project_space.go`（`file_kind` 取值扩展）。
- API：新增文件类型 enum 取值（drawio / excalidraw / d2）、可能新增删除/重命名/移动/建目录路由——属公共接口变更，实施时应按 P 级处理。
- 数据：`file_kind` 为字符串列，新增取值不需要 schema 迁移。

## 约束条件

- 必须遵循仓库 `CLAUDE.md` 工作流：先分析、后设计、再实施、再验证、最后闭环。
- 落盘文档使用新加坡中文。
- 复用优先：drawio / excalidraw / d2 / Monaco / Markdown 渲染必须复用既有实现，不得另起炉灶。
- 现有 Space 后端约束：`inline` 文本上限 1MB、上传上限 5MB，需在方案中明确是否沿用。
- UI 设计部分必须来自 agy，最终方案必须经 codex 评审。
- 设计须兼容现有 `profile-card.md` 一等文件语义，不破坏 Overview 读取。

## 风险点

1. 后端 `inferFileKind` 不识别 `.drawio` / `.excalidraw` / `.d2`，当前上传会被拒为 `unsupported content`——这是必须先打通的前置项。
2. `draw` 模块的画布组件（drawio iframe、excalidraw）双向绑定逻辑复杂，复用到 Space 的「文件 = revision」持久化模型需要适配层，存在状态同步与防环路风险。
3. drawio 画布依赖外部 `embed.diagrams.net`，离线/内网环境预览受限。
4. Live Preview 所见即所得编辑器工程量大、风险高，需评估是否分阶段。
5. CSV 可编辑表格与原生文本双向同步，存在引号转义、超大文件性能问题。
6. 文件管理（删除/重命名/移动）涉及路径唯一索引、父子关系、`profile-card.md` 等系统文件保护，属高风险接口变更。

## 验收标准

本轮（纯设计）验收标准：

1. 产出 `01/02/03` 三份文档 + `commands.md` + `05-delivery.md`，内容完整、使用新加坡中文。
2. `03-design.md` 必须覆盖：候选方案对比、最终架构、前后端变更点清单、各文件类型编辑器形态、API/数据结构变更、兼容性、回滚、验证方案、分阶段实施建议。
3. `03-design.md` 必须整合 agy 产出的 UI 设计方案。
4. 方案必须经 codex 评审，评审意见与采纳/驳回结论记录在案（`03-design.md` 评审章节或 `06-review-feedback.md`）。
5. 七类文件（md / drawio / excalidraw / d2 / svg / 位图 / csv）的编辑与预览策略在方案中逐一明确。
6. Markdown 三模式、CSV 双模式在方案中有明确界面与交互设计。
