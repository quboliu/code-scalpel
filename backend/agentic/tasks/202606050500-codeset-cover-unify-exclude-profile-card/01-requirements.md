# 01 需求分析 —— codeset 文章封面统一 + profile-card 不入库

- task-id: `202606050500-codeset-cover-unify-exclude-profile-card`
- 级别：A（前端展示逻辑）
- 触发来源：用户截图标注两点。

## 需求

1. **封面统一**：所有 codeset 文章卡的「封面」（图标块）必须和内置文章卡（截图圈 "2"）一模一样。现状：接入后的 profile-card 文档显示标题首字母「p」（截图圈 "1"），内置文章显示 📄 文档封面（来自 `icon="📄"` 种子）。
2. **profile-card 不入库**：任何 codeset 的 `profile-card.md` / `profile-card.en.md`（中英）都不加载进 Document Library；space 中其他 markdown 文章仍可加载。

## 背景

- 内置样例文章种子带 `icon="📄"`（`merge_doc_framework_example.go`），故 DocCard 显示 📄。
- profile-card 是 code-scalpel skill 给每个 codeset 自动生成的「画像卡」（`seed_skills.go`，output profile-card.md/.en.md），非文章。接入成 Document 后 `icon=""` → DocCard 回退 `title.charAt(0)` = "p"。

## 目标

1. DocCard / DocListItem 无 icon 时回退统一 📄（去掉首字母回退）；codeset 卡（CodesetFileCard/Row）图标由 FolderGit2 改 📄 → 全部封面一致。
2. Document Library 排除 profile-card.md/.en.md：① codeset 来源文件不聚合；② 已接入成 Document 的画像卡（source 溯源 + 标题匹配）隐藏；③ 来源 facet 计数同步。其他 markdown 文章不受影响。

## 非目标 / 约束

- 不删 DB 里已接入的画像卡 Document（仅隐藏，"不加载"=不展示）；可作 follow-up 清理。
- 纯前端；不改后端/接口。

## 验收

- live：所有文章卡封面统一 📄（无「p」首字母卡）；Document Library 无 profile-card.md/.en.md（含已接入的）；来源 facet 计数正确；其他 codeset 文章仍可加载；console error=0；tsc/next build 通过。
