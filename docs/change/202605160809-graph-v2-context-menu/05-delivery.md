# 05 交付总结与闭环 —— V2 节点右键菜单

## 文档信息

- Task ID: 202605160809-graph-v2-context-menu
- 日期: 2026-05-16

## 变更说明

### 改了什么

为 V2 渲染层添加节点右键菜单，把"聚焦 / 查看源码 / 收藏 / AI 解释 / 按类型派生的 Analysis"等高频节点操作聚合为一个就地浮层。右键时同时把节点选中、sidebar 同步切到 Info tab。

### 为什么这么改

阶段 B 的目标是补 V2 缺失但 G6 曾经有的功能。当前 V2 所有节点操作都依赖"先选中、再去侧栏找按钮"两步，对探索式分析体验很差；右键菜单是把这两步合并为一步的最自然方式。同时遵守"G6 永远静态保留 / V2 独立实现"硬约束，没有从 _legacy/ 复用任何代码。

### 改动了哪些文件

| 文件 | 变更类型 | 说明 |
| --- | --- | --- |
| `_v2/components/NodeContextMenu.tsx` | 新增 | ~170 行，纯展示组件 + outside/Esc 关闭逻辑 + 按 type 派生 Analysis 项 |
| `_v2/components/V2GraphView.tsx` | 改造 | props 加 `onNodeContextMenu?`，新增 RF handler，过滤只对 custom 节点生效，preventDefault |
| `_v2/V2GraphPage.tsx` | 改造 | 新增 contextMenu state、handler、JSX 渲染、Esc 关闭链最前插入 |
| `docs/change/202605160809-graph-v2-context-menu/*.md` | 新增 | 5 份交付文档 |

### 是否有配置变更/接口变更/数据变更

- 无后端 API 变更
- 无 schema 变更
- 无 _legacy/ 改动
- 无环境配置变更

### 是否需要回滚预案

回滚单 commit 即可。菜单完全是叠加层，移除即恢复 B4 之前 V2 状态。

### 已知限制

- View source 项依赖节点的 file_path，没有 file_path 的节点（如 stub 函数）该项不显示 —— 这是预期行为
- 自动验证只覆盖了菜单是否渲染 + 项是否齐全，View source 跳转、outside click 关闭未做自动断言（已记入 04-verification "已知限制"）

## 闭环验收

### 需求是否完成

完成。

### 验收项是否逐条满足

| 验收项 | 状态 |
| --- | --- |
| V2 模式下，layer detail 视图中右键一个业务节点，弹出菜单 | ✅ |
| 菜单 header 显示节点 type + label | ✅ |
| 菜单包含 Focus / Toggle bookmark / AI Explain / 按类型派生的 Analysis 项 | ✅ |
| 节点有 file_path 时显示 View source | ✅（代码层） |
| 点击任意菜单项执行对应行为后菜单关闭 | ✅（每个 MenuButton onClick 调 `onClose()`） |
| Esc 优先关右键菜单 | ✅ |
| 浏览器原生右键菜单不会弹出 | ✅ |
| build pass | ✅ |
| chromium 症状级验证 | ✅ |

### 验证证据

- `next build ✓ Compiled successfully`
- `/tmp/ctxmenu.png` —— 右键 DoubleValue 节点弹出菜单 + sidebar 同步
- menu-diag JSON：`hasMenu: true`，items 6 项齐全

### 遗留问题

无。

### 上线建议 / 是否可发布

可发布。改动局限在 V2 渲染层，与 G6 完全物理隔离，回滚成本低。

### 后续待办

进入 **B6**：V2 Insights 面板（项目级 stats + 高度数节点排行），任务 #34。
