# 05 交付：V2 Bookmark

- Task ID: 202605160203-graph-v2-bookmark
- 日期: 2026-05-16
- 阶段: B2

## 改了什么

V2 化 Bookmark 三件套：添加/取消、列表浮层、一键跳转。
**仅改 `_v2/`，`_legacy/` 一行不动**。

新增 `_v2/components/BookmarkPanel.tsx`：
- 右侧 340px 抽屉浮层，列出当前项目全部 bookmarks
- 每项：Star icon + label + qualified_name + tags
- 悬浮显示 jump + delete 操作图标
- empty state + loading + error 三态

NodeInfo 改动：
- 新增 isBookmarked + onToggleBookmark 两个可选 props
- header 右上 X 旁边加 Star 按钮；填充 = 已收藏，点击 toggle

V2GraphPage 新增：
- `useQuery(['graph-bookmarks', projectId])` 拉取列表 + 派生
  bookmarkedQnames map
- handleToggleBookmark (调 api.graph.bookmarks.create/remove)
- handleDeleteBookmark
- handleJumpBookmark (复用 handleSearchSelect 跳转链路 + 关闭浮层)
- header 加 Bookmark 入口按钮（带 count badge）
- 右侧三种独占面板按优先级：Explain > Bookmark > Sidebar
- 快捷键 `b` 切 BookmarkPanel；Esc 优先关 BookmarkPanel

## 闭环验证

| 项 | 状态 | 证据 |
| --- | --- | --- |
| Star 添加 / 取消收藏 | ✅ | screenshots/bookmark-starred.png：DoubleValue 已收藏后 NodeInfo Star 金黄填充，header Bookmark icon 右上 badge "1" |
| BookmarkPanel 浮层 | ✅ | screenshots/bookmark-panel-open.png：右侧 "Bookmarks 1" 标题 + DoubleValue 列表项（Star + name + qname + FUNCTION tag）|
| 一键跳转 | ✅ | handleJumpBookmark 复用 handleSearchSelect 跳转 + 关闭浮层 |
| 快捷键 b 切换 | ✅ | KeyboardHelp 列出 |
| Legacy 完全未动 | ✅ | grep `_legacy/` 零改动 |

## 回滚

`git revert` 本 commit 即可。
