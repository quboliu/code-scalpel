# 方案设计：Graph 页面组件拆分

## 最终方案

在 `graph/` 目录下创建 `_lib/` 和 `_components/` 子目录（Next.js 下划线前缀目录不会被路由解析）。

### 文件拆分清单

| 新文件 | 职责 | 来源行数 |
|--------|------|----------|
| `_lib/types.ts` | 类型定义 + 样式常量 + 工具函数 | ~170 行 |
| `_components/GraphToolbar.tsx` | 搜索栏、包过滤、深度滑块、重置按钮、热力按钮 | ~120 行 |
| `_components/GraphStatsSidebar.tsx` | 左侧栏：操作说明 + 统计面板 + Insights 面板 | ~470 行 |
| `_components/NodeDetailPanel.tsx` | 右侧栏：节点详情/Drilldown 面板 | ~250 行 |
| `_components/EdgeDetailCard.tsx` | 浮动边详情卡片 | ~70 行 |
| `_components/GraphContextMenu.tsx` | 右键上下文菜单 | ~80 行 |
| `_components/GraphLegend.tsx` | 图例覆盖层 | ~30 行 |
| `_components/CFGModal.tsx` | CFG 弹窗 + CFGCanvas 组件 | ~300 行 |
| `page.tsx` | 主页面：状态管理 + 图引擎初始化 + 布局组装 | ~250 行 |

### 设计原则
1. **类型和常量集中**：所有共享类型、样式常量、纯函数工具集中在 `_lib/types.ts`
2. **组件只接收 props**：子组件通过 props 接收数据和回调，不直接访问图状态 ref
3. **图引擎逻辑留在 page**：G6 初始化、事件绑定、状态管理逻辑保留在主页面（因为强依赖多个 ref 和闭包）
4. **不引入新抽象**：不创建 custom hook，避免过度抽象

### 兼容性影响
- 无接口变更
- 无路由变更
- 无数据结构变更

### 回滚方案
- git revert 即可回滚

### 验证方案
- `npm run build` 构建通过
- 检查 `page.tsx` 行数
