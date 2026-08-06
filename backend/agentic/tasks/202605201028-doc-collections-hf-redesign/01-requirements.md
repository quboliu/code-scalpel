# 需求分析

## 文档信息

- Task ID: 202605201028-doc-collections-hf-redesign
- 任务分级: A 级（多文件改动 + 样例数据迁移；无表结构变更、无对外接口变更）
- 日期: 2026-05-20

## 需求背景

`/doc-collections`（文档集）当前存在两个问题：

1. **同名条目重复**：每个主题在 `documents` 表里占用两条记录 —— `xxx (框架)`
   （约 300 字的骨架模板）与 `xxx (示例)`（约 3000~5600 字的完整文章）。
   二者本应是「同一篇文档的正文 + 骨架」，却被种子脚本拆成两条独立文档，
   浏览列表里同名条目重复出现，不合理。
2. **布局陈旧**：浏览页是单列行式列表，详情页是 Monaco 编辑器，
   缺少「先浏览全文、再进入查看」的阅读体验。

## 目标

1. 把同名「框架/示例」两条文档合并为单一文档：示例正文作为文档主体，
   框架内容写入 `documents.framework` 字段（该字段已存在、当前为空）。
2. 浏览页参考 HuggingFace Papers（https://huggingface.co/papers）改造为
   卡片网格，每张卡片展示文档全文预览。
3. 详情页参考 HF 论文详情页改造为两栏布局：左栏文档全文（阅读优先，
   可切换编辑），右栏为「功能模块」面板 —— 首个模块是「框架」，
   并容纳结构提取 / 格式规则 / 推理流等模块，后续可继续追加。

## 非目标

- 不改 `documents` / `document_collections` 表结构（`framework` 列已存在）。
- 不改文档相关对外 API（列表接口已返回 `markdown` / `framework` / `attachments`）。
- 不改文档抽取（structure/format/reasoning）的执行内核。
- 不实现文档的多人协作 / 版本历史等新功能。

## 输入输出

- 输入：现有 `documents` 表中 10 对「框架/示例」样例文档；
  `migrate_markdown_templates.go` 种子逻辑；现有浏览页 / 详情页 / AttachmentsDrawer。
- 输出：合并后单一文档；HF 风格浏览卡片页与详情两栏页；右栏常驻功能模块面板。

## 影响范围

- 数据：`documents` 表样例行合并（20 行 → 10 行），无结构变更。
- 后端：`internal/bootstrap`（新增合并迁移、修正 markdown 种子）。
- 前端：`doc-collections/page.tsx`、`doc-collections/[documentId]/page.tsx`、
  `components/doc-collection/`（新增右栏模块面板，移除滑出抽屉）。

## 约束条件

- 遵循 `internal/bootstrap` 迁移助手范式，迁移须幂等。
- 合并迁移会删除 10 篇独立「框架」文档，须确保其内容已并入合并后文档、不丢失。
- 落盘文档使用新加坡中文。

## 风险点

- 合并迁移误删数据：以「示例正文 + 框架字段」核对，删除前确保已写入。
- 详情页编辑能力回归：阅读优先改造后须保留 Monaco 编辑器入口。

## 验收标准

| ID | 验收项 |
| --- | --- |
| AC1 | `documents` 表中不再有 `(框架)` / `(示例)` 后缀的同名重复条目；每主题仅 1 篇 |
| AC2 | 合并后文档 `markdown` = 原示例正文，`framework` = 原框架内容，二者均不丢失 |
| AC3 | 浏览页为 HF 风格卡片网格，每卡展示文档全文预览，可搜索 / 按标签筛选 |
| AC4 | 详情页两栏：左栏全文（阅读优先，可切换 Monaco 编辑），右栏常驻功能模块面板 |
| AC5 | 右栏首模块为「框架」，并含结构提取 / 格式规则 / 推理流模块，可运行 agent |
| AC6 | 种子 `migrate_markdown_templates.go` 修正为每主题只建 1 篇合并文档 |
| AC7 | `go build` + 前端构建通过；冒烟验证浏览 / 详情 / 运行抽取 |
