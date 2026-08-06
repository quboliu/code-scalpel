# 方案设计

## 候选方案

### 方案 A：继续使用 React Flow 外层 `onNodeDoubleClick`

优点：改动最小。

缺点：上一轮真实浏览器验证已暴露双击入口不稳定，继续沿用会重复踩坑。

### 方案 B：完全保留单击进入详情

优点：操作简单，验证稳定。

缺点：与 UA 源码语义不一致，不利于后续继续对标。

### 方案 C：节点组件内处理单击/双击

优点：

- 与 UA `DomainClusterNode` 源码结构一致。
- 双击命中绑定在实际卡片 DOM 根节点上，更稳定。
- 单击选中、双击 drill in 的语义清晰。

缺点：需要把选择和进入详情 callback 注入节点 data。

## 最终方案

采用方案 C。

## 变更点

- 扩展 `CardsDomainNodeData`，加入：
  - `selected?: boolean`
  - `onSelect?: (nodeId: string) => void`
  - `onOpenDomain?: (domainId: string, sourceNodeId: string) => void`
- `CardsDomainGraphCanvas`：
  - 保留 `activeDomainId` 状态。
  - 由 slice nodes 派生 interactive nodes，注入 `selected` 和 callback。
  - 移除 React Flow 外层 `onNodeClick` / `onNodeDoubleClick`。
- `CardsDomainNodes`：
  - 领域卡片根节点单击调用 `onSelect(sourceNodeId)`。
  - 领域卡片根节点双击调用 `onOpenDomain(domainId, sourceNodeId)`。
  - flow/step 卡片单击调用 `onSelect(sourceNodeId)`。
  - 事件 `stopPropagation()`，避免画布层重复处理。
- `CardsGraphView`：
  - 向 domain canvas 传入当前 `selectedNodeId`。
- CSS：
  - 新增领域卡片选中态。

## 兼容性

- 结构视图不变。
- 领域总览/详情数据派生不变。
- 右侧信息面板仍通过现有 `revealNode` 复用，不新增第二套 selection。

## 回滚

若节点内部事件导致新的交互冲突，可回滚到上一提交 `e87ab5fd` 的 `CardsDomainGraphCanvas` 和 `CardsDomainNodes`。

## 验证方案

- `npm run test -- src/__tests__/codesets/ua-cards-domain-mode.test.ts`
- `npx tsc --noEmit`
- `npm run build`
- 重新部署 frontend 到 3000。
- `frontend-verify`：
  - 切到领域模式。
  - 单击领域节点，确认仍在总览。
  - 双击领域节点，确认进入详情。
  - 返回领域总览。
  - console error 为 0。
