# 方案设计

## 候选方案

### 方案 A：等待后端生成 domainGraph

优点：语义最准确。

缺点：阻塞前端 UA 交互对标；当前按钮长期静态无用。

### 方案 B：先用现有 layer/package/file 派生 Domain mode

优点：

- 能立即接上 UA 的 domain/structural 视图切换骨架。
- 不影响结构图。
- 后续有后端 domainGraph 时可替换 adapter，而 UI 交互仍可复用。

缺点：语义是“层级视角”，不是完整业务领域分析。

## 最终方案

采用方案 B。

## 实施切片

1. 新增 `CardsDomainViewMode = 'structural' | 'domain'`。
2. Header mode toggle 接收 `domainViewMode` 和 `onDomainViewModeChange`。
3. 新增 domain adapter：
   - overview nodes：layers。
   - overview edges：按 package relation 聚合 layer 间关系。
   - detail nodes：当前 layer 的 packages + 每个 package 的 top files。
   - detail edges：package -> file。
4. 新增 `CardsDomainGraphCanvas`：
   - 自己管理 `activeDomainId`。
   - overview node 点击 reveal layer，双击进入 detail。
   - detail node 点击 reveal package/file。
   - 返回按钮清空 active domain。
5. 新增 domain node types 和 CSS。
6. 单测覆盖 adapter 与 header 切换。

## 兼容性

- 结构模式完全复用现有 canvas。
- Search/filter/path/export 暂时仍以结构图数据为主，不在本切片重写。
- Domain mode 的节点点击走现有 `revealNode`。

## 验证方案

- `npm run test -- src/__tests__/codesets/ua-cards-domain-mode.test.tsx`
- `npx tsc --noEmit`
- `npm run build`
- 部署 3000。
- 真实浏览器切换领域视图、进入 domain、返回，确认无 console error。
