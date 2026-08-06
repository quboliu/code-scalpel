# 需求分析

## 背景

Cards 视图已经有多份组件、hook 与模型层测试，但缺少一条低耦合的 UA parity smoke / e2e 切片，把真实用户主流程串起来验证。并行 worker 要在独立 worktree 内完成，不修改主工作区，也不触碰其他 worker 正在处理的 Cards 生产路径。

## 目标

- 新增一条 Cards UA parity smoke 测试，覆盖真实用户从项目概览、语言切换、搜索定位、详情查看、细节层级切换到关系 / 路径入口的主流程。
- 验证 onboarding 已 dismissed 的 localStorage 状态不会阻塞 Cards 主流程。
- 优先复用现有 Vitest / Testing Library 体系和 Cards 既有组件，不引入重型新依赖。
- 保持改动范围窄，原则上只新增测试文件与必要的极薄测试 helper。

## 非目标

- 不修改 `CardsGraphView.tsx`、`CardsSidebar`、`cardsModel`、`cardsVisibleGraph`、生产组件或生产 lib。
- 不改动其他 worker 路径，例如 cards UA graph types / guards、KnowledgeGraph canvas 原型。
- 不做浏览器级 Playwright 全链路；本切片定位为 jsdom 下的 smoke / e2e 风格门禁。

## 用户故事

作为维护 Cards 视图的开发者，我希望一次测试能模拟真实用户打开 Cards、跳过新手引导、切换语言、搜索真实节点并进入详情，从而在 Cards parity 回归时尽早发现主流程断裂。

## 输入输出

- 输入：一个最小但真实结构完整的 Cards graph model fixture。
- 输出：新增测试断言 Cards 页面关键文案、搜索结果、详情面板、细节层级状态、关系面板和路径面板入口可用。

## 影响范围

- `web/app/src/__tests__/codesets/` 下新增 Cards smoke 测试文件。
- 如需要，`web/app/src/__tests__/codesets/helpers/` 下新增测试 fixture helper。
- `agentic/tasks/202606190239-ua-cards-parity-smoke/` 下新增任务文档。

## 约束

- 必须先完成需求、现状、设计文档后再改代码。
- 文档使用新加坡中文。
- 独立 worktree 与独立分支完成，最终提交带 `task: 202606190239-ua-cards-parity-smoke`。
- 不 revert 或覆盖他人改动。

## 风险

- `CardsGraphView` 依赖 ReactFlow 和浏览器布局能力，jsdom 直接渲染可能不稳定。
- 如果 fixture 过小，测试可能只覆盖假路径；如果 fixture 过大，会提高维护成本。
- 搜索、详情、路径弹窗均跨多个组件，断言应以用户可见状态为主，避免绑定生产内部实现。

## 验收标准

- 新增测试可通过目标 Vitest 命令。
- 测试覆盖中文默认、英文切换、搜索真实 symbol、打开详情、切换 symbol detail、关系面板和路径入口可见、onboarding dismissed 不遮挡主流程。
- 改动不触碰禁止路径。
- worktree 最终干净并完成 commit。
