# 01 需求分析

## 文档信息

- Task ID: 202605301007-workbench-doc-manual-first
- 日期: 2026-05-30
- 任务类型: A 级前端功能硬化
- 父级矩阵: `agentic/tasks/202605301001-workbench-doc-stage0-matrix/prd-closure-matrix.md`

## 背景

Stage 0 矩阵指出 PRD 的 Manual-first 决策尚未标准闭环：用户应能在无草稿时直接写标题或正文，系统立即创建创作草稿。当前 Workbench Doc 空状态偏“点击新建草稿”，不符合“直接开始写”的标准体验。

## 目标

- 无草稿时提供标题和正文输入区，让用户可以直接开始写。
- 用户输入标题或正文后，通过 `/doc-creation/drafts` 创建正式草稿。
- 创建草稿时保留用户输入的标题和正文，不丢内容。
- 保留显式“新建空白草稿”入口。

## 非目标

- 不实现富文本协同编辑。
- 不改变已有草稿的保存语义。
- 不新增后端 API。
- 不处理真实 agent 生成或 patch pipeline。

## 影响范围

- `web/app/src/app/(dashboard)/workbench/doc/page.tsx`
- 本任务档案目录

## 验收标准

- 空状态可输入标题和 Markdown 正文。
- 点击“开始写作”会创建草稿并进入现有编辑工作区。
- 空状态输入为空时仍可通过按钮创建空白草稿。
- 已有草稿场景不受影响。
