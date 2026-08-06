# 01 需求分析

## 背景

UA Cards 是 Understand-Anything 风格的代码结构可视化组件。在根因修复 native CodeGraph "函数饿死"问题后，后端 `/graph/code` 现在返回 1629 函数 / 2283 方法 / 1597 调用边（原先只有 36/0/0），符号总量达到约 6284 个。

然而前端出现新症状：下钻进**低 degree 包**（如 `pkg/worker`）时，文件始终显示为 "+N 聚合"，即使切到 `symbol` 详细级别也无法炸开成符号节点。

## 目标

将 `chooseRenderedSymbols` 从**全局 top-1400** 改为**按包 top-K** 预算，保证每个包在下钻视图时都能渲染出符号节点。

## 非目标

- 不修改后端任何代码
- 不修改 overview 层的渲染逻辑（overview 不显示符号节点）
- 不改动边聚合逻辑（`aggregated` 标记跟随符号是否渲染）

## 用户故事

- 作为开发者，当我下钻进 `pkg/worker`（低 degree 包），我希望看到该包内的函数 / 方法符号节点，而不是一堆 "+N 聚合" 的文件节点
- 作为开发者，当我下钻进 `pkg/graph/neo4j`（高 degree 包），我希望仍能正常看到符号节点（不退化）

## 输入 / 输出

- 输入：`CardsPackage[]`（每个包含 `files[]`，每个 file 含 `symbols[]`）
- 输出：`Set<string>`（renderedSymbolIds），保证每个包至少取前 `min(count, 128)` 个符号进入渲染集合

## 约束

- `SYMBOLS_PER_PACKAGE_RENDER_LIMIT = 128`，对齐后端 `maxSymbolsPerPackage=128`
- 视图永远只挂载单个切片（`detailByPackage.get(activePackageId)`），不存在一次挂载全量符号的情况

## 影响范围

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel.ts`：修改 `chooseRenderedSymbols` 函数签名与实现，更新调用点
- `web/app/src/__tests__/codesets/ua-cards-model.test.ts`：新增三个覆盖测试用例

## 风险

- 低：只改前端渲染预算逻辑，不涉及数据协议、路由、鉴权
- 更多符号被渲染后，更少的边会被标为 `aggregated`——这是期望行为（真实调用边更多）

## 验收标准

1. 低 degree 包（如 `pkg/worker`，6 个符号）下钻时，全部符号出现在 renderedSymbolIds 中
2. 超 128 符号的包，渲染数量被限制在 128 以内
3. `model.stats.renderedSymbols` = 各包渲染符号数之和
4. 现有测试全部通过，新增测试绿灯
5. `npm run build` 通过
