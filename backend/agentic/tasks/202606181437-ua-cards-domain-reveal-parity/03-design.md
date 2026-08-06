# 方案设计

## 候选方案

### 方案 A：把领域 active domain 提升到全局 navigation

优点：状态语义接近 UA。缺点：会扩大 `useCardsNavigation` 的状态面，影响结构视图、历史、返回逻辑和移动端抽屉，切片过大。

### 方案 B：领域画布从 selectedNodeId 派生 auto-open，同时保留本地 activeDomainId

优点：改动集中，复用现有搜索/选中状态；不会扰动结构视图导航。缺点：需要处理“返回领域总览”与自动进入之间的冲突。

## 最终方案

采用方案 B。

### 核心规则

- 当 `selectedNodeId` 对应 package/file/symbol 时，领域画布自动进入该节点所属 layer。
- 自动进入只在 `selectedNodeId` 改变时触发；用户点击“返回领域”后，同一个选中节点不会立刻把详情重新打开。
- 当 `selectedNodeId` 对应 layer 时，不自动进入详情，只在领域总览中高亮该 domain。
- 领域详情构建接受 pinned package/file：
  - pinned package 不在 top 12 时追加进详情。
  - pinned file 不在该 package top 4 时追加进该 package 的 steps。
- 符号没有领域节点时，使用其所在 file step 作为代理选中。

## 实施切片

1. 扩展 `buildCardsDomainDetail`，支持 `pinnedPackageId` / `pinnedFileId`。
2. 在 `CardsDomainGraphCanvas` 中从 `selectedNodeId` 解析目标 layer/package/file。
3. 领域节点选中态改为 selection-aware：
   - package → flow selected
   - file → step selected
   - symbol → symbol 所在 step selected
   - layer → overview domain selected
4. 补单测覆盖 pinned package/file 和符号代理选中所需的数据路径。
5. 构建、部署、浏览器验证。

## 数据结构变更

- 新增 `CardsDomainDetailOptions`：
  - `pinnedPackageId?: string`
  - `pinnedFileId?: string`

无后端接口变更，无数据库变更。

## 兼容性

- 默认无 pinned item 时，领域详情仍按既有 top-N 规则。
- 结构模式不消费这些新逻辑。
- 原地图视图不受影响。

## 回滚

如果出现领域自动进入行为异常，可回滚本任务提交；上一切片的领域筛选联动不依赖本切片。

## 验证方案

- 单测：验证 pinned package/file 被带入详情，符号 selection 可解析到 file step。
- `npx tsc --noEmit`
- `npm run build`
- 部署 3000 后用 `frontend-verify` 搜索文件，确认领域模式自动进入详情并渲染选中 step。
