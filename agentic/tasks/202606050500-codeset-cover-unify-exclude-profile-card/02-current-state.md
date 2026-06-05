# 02 现状分析

## 封面来源差异

- 内置样例文章：种子 `icon="📄"`（`internal/bootstrap/merge_doc_framework_example.go:64`）→ DocCard 显示 📄。
- 接入的 profile-card 文档：`icon=""` → `DocCard` / `DocListItem` 回退链 `doc.icon || firstEmoji(title) || doc.title.charAt(0) || '📄'` 命中 `charAt(0)`=「p」。
- 未接入 codeset 文件卡 `CodesetFileCard` / `CodesetFileRow`：图标用 `FolderGit2`（再一种封面）。

→ 三种封面不统一。

## profile-card 来源

`internal/bootstrap/seed_skills.go`：code-scalpel skill 给每个 codeset 生成画像卡，输出 `profile-card.md`（zh）/ `profile-card.en.md`（en）。非文章，但经 `space.listMyFiles(kinds=markdown)` 聚合进了 Document Library，且被懒接入成 Document。

## 展示链（doc-collections/page.tsx）

- `allDocuments`（含已接入 profile-card 文档）+ `spaceMarkdownFiles`（含 profile-card 文件）→ `feed` 混排。
- 来源 facet 计数：Built-in=allDocuments.length；From codeset=spaceMarkdownFiles.length。

## 改造点（纯前端）

- 封面回退统一 📄（去 charAt(0)）；codeset 卡图标改 📄。
- 过滤 profile-card：来源文件 + 已接入文档（source_space_item_id + 标题匹配）；facet 计数同步。
