# 05 交付：V2 PathFinder

- Task ID: 202605160300-graph-v2-pathfinder
- 阶段: B4

## 改了什么

V2 化 G6 NavigationPanel 的"两节点调用路径"功能。仅改 `_v2/`。

新增 `_v2/components/PathFinderPanel.tsx`：
- 内嵌 NodePicker（点击 button → 弹 search 下拉，fuzzy match allNodes
  取 top 8 结果）
- From / To 两个 NodePicker + ↑↓ swap 按钮 + max depth 输入
- Find / Clear 按钮 + loading / error 三态
- 路径结果：竖向 numbered list (1→2→3...)，每项可点击跳转
- found=false 时显示"建议增加深度"

V2GraphPage 接：
- pathFinderOpen state + header Route 按钮
- handleJumpPathEntity 按 id / qname / name 三档反查 KGNode +
  复用 handleSearchSelect（不关闭浮层，继续看其他步骤）
- 快捷键 `p` 切 PathFinder
- Esc 优先关 PathFinder
- 右侧 5 种独占面板优先级：Explain > Bookmark > Analysis > PathFinder > Sidebar

## 闭环验证

| 项 | 状态 | 证据 |
| --- | --- | --- |
| 浮层 UI 完整 | ✅ | screenshots/pathfinder-ready.png：From(main) + ↑↓ + To(DoubleValue) + Max depth 8 + Find path / Clear |
| 选节点 picker work | ✅ | from/to-pick: 'picked main' / 'picked DoubleValue' |
| API 调用 + 空结果优雅 | ✅ | screenshots/pathfinder-result.png："NO PATH FOUND / No path within the given max depth. Try increasing it." |
| 快捷键 `p` 切换 | ✅ | KeyboardHelp 列出 |
| Legacy 未动 | ✅ | grep |

## 回滚

`git revert` 本 commit。
