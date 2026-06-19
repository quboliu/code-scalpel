# 方案设计

## 候选方案

### 方案 A：直接渲染完整 `CardsGraphView`，不做 mock

优点：最接近真实组件树。

缺点：ReactFlow 与 jsdom 布局耦合较高，容易把 smoke 门禁变成环境稳定性问题；也可能需要补大量浏览器 API polyfill。

### 方案 B：渲染 `CardsGraphView`，只 mock ReactFlow 和 Cards canvas 层

优点：保留 header、search、sidebar、onboarding、path overlay 和状态流；避开画布布局细节；低耦合、低维护成本。

缺点：不覆盖真实 ReactFlow 节点绘制，只能作为主流程 smoke，不替代画布级测试。

### 方案 C：只拼装 SearchBar、Sidebar、Header 等子组件

优点：实现简单。

缺点：不能验证 `CardsGraphView` 中跨组件状态流，达不到用户主流程 parity smoke 的目标。

## 最终方案

采用方案 B。新增 `ua-cards-parity-smoke.test.tsx`，在测试内：

- 使用 `CardsGraphView` 作为渲染入口。
- mock `@xyflow/react` 的 `ReactFlowProvider` 与 `useReactFlow`，提供 `fitView` / `setViewport` 等空实现。
- mock `CardsGraphCanvas` 为可点击的轻量 canvas stub，暴露当前 view label 和 node count；不 mock header、search、sidebar、path modal、onboarding 等主流程组件。
- 构造一个最小 Cards model fixture，包含 layer、package、file、两个 symbols 和一条 `CALLS` relation。
- 通过 harness 管理 `localeCode`，模拟真实语言切换。

## 实施切片

1. 建立任务文档与命令记录。
2. 新增 smoke 测试文件。
3. 先运行目标测试，按失败信息补齐 fixture 或测试环境 polyfill。
4. 扩大到相关 Cards 测试或 web app 测试命令进行回归。
5. 完成验证文档、交付文档、commit。

## 变更点

- 新增：`web/app/src/__tests__/codesets/ua-cards-parity-smoke.test.tsx`
- 新增：`agentic/tasks/202606190239-ua-cards-parity-smoke/*`

## 接口 / 数据结构变更

无生产接口或数据结构变更。测试 fixture 只在测试文件内构造，不暴露给生产代码。

## 兼容性

- 不修改生产组件和 lib，不影响运行时兼容性。
- 测试使用现有 Vitest / Testing Library 依赖，不新增 package。

## 回滚方案

如 smoke 测试引入不稳定性，可单独 revert 本任务新增测试文件和任务文档；不涉及生产代码回滚。

## 验证方案

- 运行目标测试文件：`npm test -- --run src/__tests__/codesets/ua-cards-parity-smoke.test.tsx`
- 如时间允许，运行相关 Cards 测试子集，确保新增 mock 和 fixture 不影响既有测试。
