# 部署与验证

## 文档信息

- Task ID: 202604030000-graph-layout-overhaul
- 日期: 2026-04-03

## 构建检查

- **TypeScript 编译**：无法执行（node_modules 未安装），但所有类型变更保持一致性：
  - 新增 `OverflowNode` 类型已导出并在 `GraphState` 中使用
  - `MAX_HORIZONTAL` 常量已导出并在 page.tsx 中引用
  - 移除的 `maxDepth`/`onMaxDepthChange` props 在 GraphToolbar 类型定义和调用端同步移除
  - `createGraphState()` 包含新增的 `overflowNodes` 字段

## 变更验证清单

### 1. 布局算法变更

| 项目 | 验证方式 | 状态 |
|------|---------|------|
| force → dagre | 检查 G6 初始化 layout 配置 | page.tsx:345 已改为 `type: 'dagre'` |
| TB 方向 | 确认 `rankdir: 'TB'` | page.tsx:345 |
| 间距参数 | nodesep=60, ranksep=80 | page.tsx:345 |
| 移除 scheduleStopLayout | 函数已删除，cleanup 中不再引用 | 已确认无残留 |

### 2. 初始视图策略

| 项目 | 验证方式 | 状态 |
|------|---------|------|
| showTopNodes → showHierarchicalView | 全局搜索确认无 showTopNodes 残留 | 已替换 |
| Package 层限制 ≤5 | showHierarchicalView 使用 pickTopByDegree(packages, MAX_HORIZONTAL) | page.tsx:231 |
| 子节点层限制 ≤5 | 每个 Package 的 CONTAINS 子节点 pickTopByDegree(childNodes, MAX_HORIZONTAL) | page.tsx:249 |
| 无 Package 时 fallback | pickTopByDegree(candidates, MAX_HORIZONTAL * 3) | page.tsx:262 |

### 3. 展开 fan-out 控制

| 项目 | 验证方式 | 状态 |
|------|---------|------|
| 展开时子节点 ≤5 | expandNode 使用 unique.slice(0, MAX_HORIZONTAL) | page.tsx:164 |
| 超出创建 overflow | overflowNodes.set(overflowId, ...) | page.tsx:173 |
| 折叠时清理 overflow | collapseNode 中 delete overflow | page.tsx:189-190 |

### 4. Overflow 节点交互

| 项目 | 验证方式 | 状态 |
|------|---------|------|
| 点击 overflow 加载下一批 | handleOverflowClick 实现 | page.tsx:269-286 |
| 左键拦截 overflow | handleNodeClick 中判断 overflowNodes.has(id) | page.tsx:308 |
| 渲染 overflow 节点 | renderVisibleGraph 中 overflowNodes.forEach | page.tsx:132-136 |

### 5. 节点尺寸

| 属性 | 旧值 | 新值 | 文件位置 |
|------|------|------|---------|
| circle | 32px | 48px | page.tsx:129, :346 |
| rect | 40×28 | 64×40 | page.tsx:129 |
| diamond | 36px | 52px | page.tsx:129 |
| labelFontSize | 10 | 13 | page.tsx:346 |
| shortenLabel maxLen | 20 | 25 | types.ts:199 |

### 6. Toolbar

| 项目 | 验证方式 | 状态 |
|------|---------|------|
| depth slider 移除 | GraphToolbar.tsx props 和 JSX | 已移除 |
| page.tsx 不传 maxDepth | GraphToolbar 调用处 | 已移除 |

### 7. 交互回归

| 交互 | 影响 | 状态 |
|------|------|------|
| 左键选中 | 不变，仅增加 overflow 判断 | 保持 |
| 右键菜单 | 不变 | 保持 |
| 双击聚焦 | 增加 overflowNodes.clear() | 保持 |
| 画布点击 | 不变 | 保持 |

## 待运行时验证（需安装依赖后）

1. `npm install && npm run build` 编译通过
2. 加载包含 Package 节点的项目，确认初始视图为层次结构
3. 右键展开高 degree 节点，确认出现 "+N more" 
4. 点击 "+N more" 确认加载下一批
5. 大图性能测试
