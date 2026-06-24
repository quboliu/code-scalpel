# 方案设计

## 最终方案

### 交互模型重设计

| 操作 | 行为 |
|------|------|
| 左键单击 | 选中节点 + 高亮 + 显示右侧信息卡 |
| 右键单击 | 弹出上下文菜单（展开/折叠/聚焦/CFG 等） |
| 双击 | 聚焦节点（清空图，以此节点为中心展开） |
| 点击空白 | 取消选中 + 关闭信息卡 + 关闭右键菜单 |

### 右键上下文菜单
- 用 React state 控制 `{ visible, x, y, nodeId }`
- 用 absolute 定位渲染在图容器上方（`z-index` 高于图）
- 监听 `node:contextmenu` 事件获取位置
- 菜单项：
  1. 展开邻居（Expand Neighbors）
  2. 折叠（Collapse）— 仅当节点已展开时显示
  3. 聚焦（Focus）— 等同双击
  4. 查看 CFG — 仅对 Function/Method 类型显示
  5. 隐藏节点（Hide Node）

### 右侧面板操作区
- 在节点详情面板中增加「操作」折叠区域（默认折叠）
- 提供与右键菜单一致的操作按钮
- 用 `<details>` 或 state 控制折叠

## 变更点清单
1. 新增 state: `contextMenu: { visible, x, y, nodeId } | null`
2. 新增 state: `actionsExpanded: boolean`（默认 false）
3. 修改 `handleNodeClick`：移除展开/折叠逻辑，仅保留选中和详情
4. 新增 `handleContextMenu`：处理 `node:contextmenu` 事件
5. 新增右键菜单 JSX 渲染
6. 在详情面板中新增可折叠操作区域
7. 修改 `handleCanvasClick`：增加关闭右键菜单

## 兼容性影响
- 无后端变更
- 无 API 变更
- 纯 UI 交互重构

## 回滚方案
- 回退本次 commit 即可
