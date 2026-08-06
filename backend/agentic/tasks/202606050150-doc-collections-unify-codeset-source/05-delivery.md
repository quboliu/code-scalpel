# 05 交付总结与闭环

## 任务

`/doc-collections`「From my codesets」分组卡与内置文档卡格式割裂。按用户选定方案 A：codeset markdown 文件统一为内置同款图标块卡片，合并进同一网格混排，工具条新增「来源」筛选区分来源。

## 变更（仅 `web/app/src/app/(dashboard)/doc-collections/page.tsx`）

- 新增 lucide `FolderGit2` import；`sourceFilter` state（all/builtin/codeset）。
- `FeedEntry` 类型 + `feed` memo：内置文档 + codeset 文件按来源筛选纳入，混排，置顶在前再按 `updated_at` 倒序；codeset 文件在标签筛选生效时不参与。
- promote mutation 上移到主组件（成功 invalidate `doc-flat` + `space-my-files-markdown`）。
- 工具条新增「Source」DropdownMenu（仅当存在 codeset 文件时显示；非 all 时高亮）。
- grid map 改遍历 `feed`，按 `kind` 分支：doc→DocCard/DocListItem；codeset→新增 `CodesetFileCard`/`CodesetFileRow`。
- 空态判 `feed.length`，补 codeset 专属文案。
- 移除旧 `SpaceFilesSection` 渲染与组件定义（被取代）。

## 闭环验收

- ✅ codeset 卡与内置文档同款图标块卡，混排同一网格、按时间倒序。
- ✅ 来源筛选三档（全部/内置文档/来自 codeset）结果正确（量化 15/15、10/0）。
- ✅ codeset 卡有来源徽标（codeset + 项目名）可区分；promote / 在 codeset 打开 动作保留可用。
- ✅ tsc 0 错、next build 通过、console error=0。

## 状态

已闭环。

## 可选 follow-up

- list 视图下 codeset 行（CodesetFileRow）已实现但本轮以 grid 为主验证；如需可补 list 视图截图。
