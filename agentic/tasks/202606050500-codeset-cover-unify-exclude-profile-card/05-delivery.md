# 05 交付总结与闭环

## 任务

用户两点：① 所有 codeset 文章卡封面统一为内置文章卡（截图圈 "2"）那样；② 任何 codeset 的 profile-card（中/英）不入 Document Library，其他文章可入。

## 变更（仅 `web/app/src/app/(dashboard)/doc-collections/page.tsx`）

- 封面统一：DocCard / DocListItem 无 emoji 时回退 📄（删 `title.charAt(0)` 首字母）；CodesetFileCard / CodesetFileRow 图标由 `FolderGit2` 改 📄 → 全部封面一致。
- profile-card 不入库：新增 `isProfileCardName`；`visibleDocuments`（隐藏 source 溯源且标题为 profile-card 的已接入文档）+ `visibleCodesetFiles`（排除 profile-card 来源文件）；feed、来源 facet 计数、`hasCodesetFiles` 全部改用 visible 集。其他 markdown 文章不受影响。

## 闭环验收

- ✅ live：全部卡封面=📄（`docCovers=11`、`letterCovers=0`），与内置文章卡一模一样。
- ✅ profile-card.md/.en.md 不再出现（`profileCardVisible=0`），含已接入的（Built-in 14→10）。
- ✅ 其他 codeset 文章仍加载（From codeset=1）。
- ✅ tsc / next build 通过；console error=0。

## 说明 / follow-up

- 已接入的 profile-card Document 仅隐藏未删（"不加载"=不展示）。如需彻底清库（删 DB 行）或后端层面禁止 profile-card 聚合/接入（`space.ListMyFiles` 排除 + `PromoteFile` 拒绝），可另起 follow-up。

## 状态

已闭环。
