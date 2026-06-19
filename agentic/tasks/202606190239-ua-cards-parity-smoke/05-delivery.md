# 交付总结

本任务在独立 worktree 和 `feat/ua-cards-parity-smoke` 分支完成 Cards UA parity smoke / e2e 门禁切片。

## 变更内容

- 新增 `web/app/src/__tests__/codesets/ua-cards-parity-smoke.test.tsx`。
- 测试从 `CardsGraphView` 公共入口渲染 Cards 主流程。
- 通过轻量 mock `@xyflow/react` 避免 jsdom 与 ReactFlow 布局耦合，不 mock header、search、sidebar、onboarding、path modal 等主流程组件。
- 内置最小 Cards graph fixture，包含 layer、package、file、两个 symbol 和一条 `CALLS` 关系。
- 覆盖：
  - dismissed onboarding localStorage 不显示遮罩；
  - 中文默认关键文案；
  - 英文切换关键文案；
  - search 定位真实 symbol 并打开详情；
  - symbol detail level 切换后详情仍保持；
  - relationship panel 可见并展示 `CALLS`；
  - path panel 可打开、选择目标并生成路径结果。

## 未改动项

- 未修改 `CardsGraphView.tsx`、`CardsSidebar`、`cardsModel`、`cardsVisibleGraph`、生产组件或生产 lib。
- 未引入新依赖。
- 未触碰其他 worker 指定路径。

## 验证结果

- 目标 smoke：1 个测试文件通过，1 个测试通过。
- 相关 Cards 子集：5 个测试文件通过，22 个测试通过。

## 闭环结论

需求已闭环。新增 smoke 切片可作为 Cards UA parity 的低耦合主流程门禁；主线集成时如 Cards header、locale、PathFinder 文案或现有其他 worker 的 Cards navigation 改动发生冲突，需要按最终主线文案和状态流更新断言。

## 主线接收状态

- 已接收进 `main`。
- 接收后发现并修正测试 fixture 的 TypeScript 类型问题；该问题不影响运行期测试结果，但会阻塞 `tsc`。
- 主线接收后 smoke 子集测试、TypeScript 和 lint 均通过。
