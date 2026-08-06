# 方案设计

## 候选方案

### 方案 A：领域视图忽略筛选

优点：零改动。

缺点：现有问题继续存在，用户体验不一致。

### 方案 B：新增 domain / flow / step 专用筛选

优点：语义最精确。

缺点：会新增一套筛选 UI，偏离当前 Cards 的包/文件/符号体系，也不适合作为小步对标。

### 方案 C：在 domain slice 上复用现有筛选状态

优点：

- 不改 UI。
- 结构视图和领域视图共享筛选入口。
- 可通过函数封装映射规则，后续若新增 domain 专用 filter 可以替换。

缺点：`包 / 文件 / 符号` 与 `domain / flow / step` 不是一一对应，需要明确映射规则。

## 最终方案

采用方案 C。

## 映射规则

- Overview:
  - domain 节点代表 layer 中 package 的聚合，受 `filters.nodeKinds.package` 控制。
  - domain 节点受 `filters.layerIds` 控制。
  - domain 节点复杂度按 layer 计算。
  - domain 边只保留两端节点可见且 edge category 允许的边。
- Detail:
  - flow 节点代表 package，受 `filters.nodeKinds.package` 控制。
  - step 节点代表 file，受 `filters.nodeKinds.file` 控制。
  - flow/step 都受 active layer 与 layerIds 控制。
  - flow 复杂度按 package 计算，step 复杂度按 file 计算。
  - 边只保留两端节点可见且 edge category 允许的边。

## 变更点

- 在 `cardsDomainGraph.ts` 新增 `filterCardsDomainSlice`。
- 给 domain/flow/step node data 补充筛选所需的 `layerId` / `packageId` / `fileId`。
- `CardsDomainGraphCanvas` 接收 `filters`，在 ELK 前过滤 slice。
- `CardsGraphView` 向 domain canvas 传入 `filters`。
- 单测覆盖映射规则。

## 兼容性

- 结构视图不变。
- 筛选关闭所有领域节点时，React Flow 显示空布局；不报错。
- 详情中关闭文件后仅保留 flow 节点，flow-step 边被移除。

## 回滚

移除 `filterCardsDomainSlice` 调用即可恢复为无筛选领域视图。

## 验证方案

- `npm run test -- src/__tests__/codesets/ua-cards-domain-mode.test.ts`
- `npx tsc --noEmit`
- `npm run build`
- 部署 frontend 到 3000。
- `frontend-verify` 打开领域模式，操作筛选按钮并验证节点数量变化、console error。
