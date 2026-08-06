# 05 交付总结与闭环 —— 删除 V2 ProjectOverview 内 dead 的 package filter section

## 文档信息

- Task ID: 202605161045-graph-v2-remove-dead-pkg-filter
- 日期: 2026-05-16

## 变更说明

### 改了什么

删除 V2 知识图谱侧栏 ProjectOverview 的 "包（点击过滤）" 整个 section，连带删除 StatCard "包数量" 的 "点击下方包名以过滤" 副标题、ProjectOverview Props 接口里的 `onSelectPackage?`，以及父组件 V2GraphPage.tsx 里传给该 prop 的空 lambda。

### 为什么这么改

用户冒烟反馈点击无反应。代码确认这是 V2 重构遗留的待办，UI 显示按钮但行为故意 no-op，违反"对用户暴露交互就应当有作用"原则。V2 现有 LayerTabs / Container / Search / Insights Hot Packages 已经覆盖了"按包过滤/聚焦"的实际需求场景，没必要再做一层重合语义。按 CLAUDE.md "完全 dead 的、半残的、冗余的全部干到" 直接删除。

### 改动了哪些文件

| 文件 | 变更 |
| --- | --- |
| `_v2/components/ProjectOverview.tsx` | Props 接口移除 `onSelectPackage?`；删除 "Packages (click to filter)" section；StatCard `sub` 字段改为可选；包数量卡的 sub 删除 |
| `_v2/V2GraphPage.tsx` | 移除 `onSelectPackage={() => {...}}` 这一行 prop 传递 |

### 是否有配置变更/接口变更/数据变更

- 无后端 / API / Schema 变更
- 无 _legacy/ 变更

### 已知限制

无。

## 闭环验收

| 验收项 | 状态 |
| --- | --- |
| 不再渲染 "Packages (click to filter)" section | ✅ |
| StatCard "包数量" 副标题同步删除 | ✅ |
| Props 接口 `onSelectPackage?` 移除 | ✅ |
| V2GraphPage 不再传 onSelectPackage | ✅ |
| `next build` 通过 | ✅ ✓ Compiled successfully |

### 验证证据

- `next build ✓ Compiled successfully`
- 代码 diff 仅涉及 ProjectOverview.tsx 与 V2GraphPage.tsx；不涉及 _legacy/
- 浏览器肉眼复核留待用户冒烟（dev 服务 3010 已就位）

### 遗留问题

无。

### 上线建议 / 是否可发布

可发布。S 级清理，回滚单 commit。
