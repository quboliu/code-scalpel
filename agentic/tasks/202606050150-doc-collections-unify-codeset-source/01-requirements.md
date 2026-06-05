# 01 需求分析 —— doc-collections 统一 codeset 来源卡片 + 来源筛选

- task-id: `202606050150-doc-collections-unify-codeset-source`
- 级别：A（前端功能 + 组件改动，单文件 page.tsx）
- 触发来源：用户反馈 `/doc-collections` 的「From my codesets」分组卡片与内置文档卡片格式不一致，要求统一为内置卡片格式，并增强来源筛选区分来源。

## 背景

`/doc-collections` 文章视图下方有独立的「From my codesets」分组（`SpaceFilesSection`），渲染来自 codeset Space 的只读 markdown 文件，用的是一套**紧凑小卡**（FileText 图标 + 文件名 + 项目 pill + file_kind），与上方内置文档的 `DocCard`（图标块 + 标题 + 摘要 + 元信息）外观割裂。

## 目标

1. codeset markdown 文件改用与内置文档**同一套图标块卡片外观**。
2. 合并进同一网格混排（按更新时间排序，置顶内置文档仍在前），去掉独立分组标题。
3. 工具条新增「来源」筛选：全部 / 内置文档 / 来自 codeset。
4. 卡片上用来源徽标区分（codeset 卡用专属图标 + `codeset` 徽标 + 项目名）。

## 非目标 / 约束

- codeset 文件是只读引用（`SpaceFileItem`：id/project_id/project_name/path/name/file_kind/updated_at），**无 tags/字数/置顶/发布/范式**。不得强塞这些控件。
- codeset 卡动作仅保留：点开「在 codeset 中打开」、markdown「提升为文档」（promote）。功能不得丢。
- 标签筛选生效时 codeset 文件不参与（它们无 tags，无法匹配）。
- 仅当存在 codeset 文件时才显示「来源」筛选。

## 验收

- live `/doc-collections`：codeset 文件与内置文档同款卡、同一网格；来源筛选三档可切换且结果正确；codeset 卡有来源徽标可区分；promote / 打开动作可用；console error=0；tsc/next build 通过。
