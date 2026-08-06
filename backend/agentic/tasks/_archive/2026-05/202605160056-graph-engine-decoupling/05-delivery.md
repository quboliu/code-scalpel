# 05 交付总结：两套前端引擎物理解耦

- Task ID: 202605160056-graph-engine-decoupling
- 日期: 2026-05-16

## 改了什么

按用户决策"做就做彻底，互不干扰，接受冗余"，把 V2 React Flow 和
G6 city-map 两套前端架构**物理隔离**到两个独立的子目录树，page.tsx
退化为 48 行 dispatcher。

## 目录结构

```
graph/
├── page.tsx                         # 48 行 dispatcher（dynamic import 两套）
├── _v2/                             # V2 完全自包含 (3491 行 / 24 文件)
│   ├── V2GraphPage.tsx
│   ├── components/
│   │   ├── V2GraphView / LayerTabs / nodes/{Custom,Container,LayerCluster}
│   │   ├── Sidebar / NodeInfo / EdgeInfo / ProjectOverview / FileTree
│   │   ├── CodeViewerDrawer / KeyboardShortcutsHelp / ThemePicker
│   │   └── GraphExplainPanel
│   ├── hooks/useKeyboardShortcuts
│   └── lib/{types, buildFileTree, containers, elkLayout, kgNodeAdapter,
│           layerDetector, louvain, v2Types}
└── _legacy/                         # G6 完全自包含 (6062 行 / 32 文件)
    ├── LegacyGraphPage.tsx
    ├── components/
    │   ├── KGGraphRenderer 配套：GraphToolbar / ZoomLevelSwitcher /
    │   │   GraphContextMenu / NavigationPanel / BookmarkPanel /
    │   │   TimelineSlider / GraphStatsSidebar / NodeDetailPanel /
    │   │   EdgeDetailCard / AnalysisResultPanel / CFGModal /
    │   │   InlineCatalogPanel / GraphLegend / ZoomControl /
    │   │   GraphBreadcrumb
    │   └── 共享 chrome 各自复制一份（Sidebar / NodeInfo / EdgeInfo /
    │       ProjectOverview / FileTree / CodeViewerDrawer /
    │       KeyboardShortcutsHelp / ThemePicker / GraphExplainPanel）
    ├── hooks/useKeyboardShortcuts
    └── lib/{types, buildFileTree, analysisToGraph, lodPolicy,
            worldLayout, zoomLevels}
```

## 物理隔离验证

- ✅ _v2/ 没有任何 import 引用 _legacy/ 路径
- ✅ _legacy/ 没有任何 import 引用 _v2/ 路径
- ✅ 两套各自独立 state / handler / 组件 / 算法
- ✅ 默认进入 V2GraphPage（极简 chrome + LayerTabs + Container 折叠）
- ✅ ?engine=g6 进入 LegacyGraphPage（全套 G6 + Snapshot/Analysis/CFG/
  热力图/Bookmark/PathFinder/Insights/Catalog 等深度功能完整保留）

## Bundle size 收益（dynamic import）

| 指标 | 之前 | 之后 |
| --- | --- | --- |
| graph 路由 first load | 562 kB | **1.54 kB** |
| 总 First Load JS | 789 kB | **92.5 kB** |

dispatcher 只下载 1.54 kB；按需加载对应 engine 的 chunk。

## 改了哪些文件

- 新增 `page.tsx`（重写，48 行 dispatcher）
- 新增 `_v2/V2GraphPage.tsx`（385 行，从原 page.tsx 抽出 V2 逻辑）
- 新增 `_legacy/LegacyGraphPage.tsx`（约 1100 行，从原 page.tsx 砍掉 V2 部分）
- git mv 移动 _components/ + _hooks/ + _lib/ 下所有文件到 _v2/ 或 _legacy/
- cp 复制共享 chrome 一份给另一侧
- 修 _v2/ 内部 import 路径（指向 _v2/lib/ / _v2/components/ / _v2/hooks/）
- 修 _legacy/ 内部 import 路径
- 修 `@/components/kg-graph/{GraphRenderer,useGraphState}.ts` 的 import
  指向新的 `_legacy/lib/`

## 闭环验证

| 项 | 状态 | 证据 |
| --- | --- | --- |
| Build 通过 | ✅ | next build 无错 |
| V2 默认 | ✅ | screenshots/v2-default-after-decouple.png |
| G6 兜底 | ✅ | screenshots/g6-fallback-after-decouple.png |
| Bundle size 降到 1.54 kB | ✅ | next build output |
| 两套互不 import | ✅ | grep -rn 验证 |

## 未来路径

- V2 完整移植 Search 跳转 / Bookmark / Analysis / Snapshot / PathFinder 后
- 直接 `rm -rf _legacy/ && rm @/components/kg-graph/` —— 一行命令
  砍 6000+ 行 G6 代码，架构终极干净

## 回滚

`git revert` 本组 commit 即可。但因为两套互不污染，单独 revert
_v2/ 或 _legacy/ 都安全。
