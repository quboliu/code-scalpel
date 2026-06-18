# 方案设计

## 候选方案

### 方案 A：继续手写网格，但调 spacing

优点：简单。

缺点：不对齐 UA，且不能根据关系调整。

### 方案 B：复用 Map 视图已有布局坐标

优点：保持大地图空间一致。

缺点：Cards 领域模式的节点语义已是 domain/flow/step，不是 package/file/symbol，直接复用会把领域视图重新绑回色块地图。

### 方案 C：新增 Cards domain ELK adapter

优点：

- 与 UA `DomainGraphView` 一致。
- 不影响结构视图。
- 可以保留 fallback，不让 ELK 异常破坏可用性。

缺点：引入异步布局状态，需要处理首屏和取消。

## 最终方案

采用方案 C。

## 变更点

- 新增 `cardsDomainElkLayout.ts`：
  - 读取 node style 中的 width/height 作为 ELK 尺寸。
  - 根据 mode 设置 layout options：
    - overview：`elk.direction=RIGHT`，适合跨领域关系。
    - detail：`elk.direction=RIGHT`，适合 flow -> step。
  - 过滤 orphan edges。
  - ELK 失败时返回原 slice。
- 修改 `CardsDomainGraphCanvas`：
  - slice 构建后异步执行 ELK。
  - 布局完成前显示轻量 loading 状态。
  - 布局完成后再挂载 React Flow，使 `fitView` 基于最终坐标。
  - 使用取消标记避免旧布局覆盖新布局。
- 新增/扩展单测：
  - overview layout 保留节点/边并生成非手写原点坐标。
  - detail layout 保留 flow/step 节点。

## 兼容性

- 结构视图无影响。
- 领域节点交互无影响。
- ELK 失败 fallback 原始 slice，领域视图仍可用。

## 回滚

可删除 `cardsDomainElkLayout.ts` 并让 `CardsDomainGraphCanvas` 直接使用原始 slice。

## 验证方案

- `npm run test -- src/__tests__/codesets/ua-cards-domain-mode.test.ts`
- `npx tsc --noEmit`
- `npm run build`
- 重新部署 frontend 到 3000
- `frontend-verify` 验证领域总览、双击详情、返回总览、console error
