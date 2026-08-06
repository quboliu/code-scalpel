# 04 部署与验证 · UA Cards 结构模型输入类型扶正（保形重构）

## 环境

- worktree：`code-scalpel-feat-ua-cards-structural-input-rename`，分支 `feat/ua-cards-structural-input-rename`，base `4a18c59e`。
- `web/app` 初始无 `node_modules`，先 `npm ci`（exit 0）。
- `tsconfig` `strict: true`；`include` 覆盖 `**/*.ts(x)`（含测试）。
- 未跑 docker / 部署（按约束，live 两路渲染由主持验收）。

## 验证项与结果

### 1. 类型门禁 `tsc --noEmit`（赋值兼容性核心）

- 改动后全仓 `tsc --noEmit` 报 6 条 error，**全部在无关测试文件**
  （`ua-cards-code-source-api` 元组、`ua-cards-domain-mode` / `ua-cards-mobile-controls`
  的 `CardsFilterState.nodeKinds` 缺 portal/container、`ua-cards-filter-summary`
  的 `CardsGraphModel` cast），与本次改动无关。
- `git stash` 我的改动后在 clean base 再跑 `tsc --noEmit`：同样 6 条；
  `diff`（排序后）**完全一致** → 本次重构引入 **0** 条新类型错误。
- 我触碰的文件（`cardsModel.ts` / `cardsUaCodeAdapter.ts`）、地图路调用点
  `CardsGraphPage.tsx`、`ua-cards-model.test.ts` / `ua-cards-code-source-fallback.test.tsx`
  / 三个 native-adapter 测试 **均无任何类型错误**。
- 结论：`MapGeoJSON` 在 TS 结构化类型下**确实可赋值**给 `CardsStructuralInput`
  （地图路调用点零改动仍编译）；builder 内 `feature.properties as Record<string, unknown> | undefined`
  断言因「目标 ⊆ 源」仍合法，**该行一字未改**。编译器实测确认，非假设。

### 2. 单测 `npx vitest run ua-cards`（保形硬证据）

```
Test Files  58 passed (58)
     Tests  261 passed (261)
```

- **零测试文件改动**，全部既有 ua-cards 用例保持绿 → 两路产出的 `CardsGraphModel`
  行为与改前完全一致（保形）。
- 含 `ua-cards-model.test.ts`（地图路 builder，MapGeoJSON 带 geometry 的 fixture 仍可赋值）、
  三个 native-adapter 测试（断言 `model.*` 全绿 → native 路 model 对等）、
  `ua-cards-code-source-fallback.test.tsx`（两路 fallback 行为不变）。

### 3. 构建门禁 `npm run build`（`next build`）

```
✓ Compiled successfully
  Linting and checking validity of types ...
✓ Generating static pages (34/34)
```

- 无 `Type error` / `Failed to compile`；完整路由表正常输出。
- `next build` 的生产类型检查不被上述 6 条无关测试 error 阻断，构建全绿。

## 「不再产 geometry」核验

- `grep` 改动后两文件：无 `type: 'Point'` / `coordinates` / dummy geometry 字面量；
  仅余解释性注释与中性类型里**可选**的 `geometry?: unknown` 字段声明（builder 永不读取）。
- cardsModel.ts 与 cardsUaCodeAdapter.ts **不再 import `MapGeoJSON`、不再用 `GeoJSON.` 命名空间**
  → cards→map 的类型依赖已彻底解除。

## 结论

类型门禁（零新错误 + 地图路可赋值实测）、保形单测（261 全绿、零测试改动）、
构建门禁（next build 全绿）三项齐过。行为未变，技术债已扶正。
