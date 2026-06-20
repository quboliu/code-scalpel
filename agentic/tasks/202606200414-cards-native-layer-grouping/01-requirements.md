# 需求分析

## 背景与目标

结构图（Cards Graph）的 layer 分组功能出现功能退化：native CodeGraph 后端返回 193 个 per-package 层 + 224 个 community，但前端结构图只显示 1 层 "Project Support"，层级导航完全失效。

根因已由主持 agent 查实：`cardsModel.ts` 的 `layerIdForPackage(packageId)` 函数硬编码了 code-scalpel 自身仓库的目录名（`agentic`/`web`/`internal`/`pkg`/`cmd`/`deployments`/`docs`/`tests`），任何不匹配的 package 路径一律 fallback 到 `'Project Support'`，导致任意用户项目（zod、fastapi 等）和 Go 标准库 import-path（`archive/zip`/`bufio`/`bytes`/`context`等）全部塌成 1 个层。

## 非目标

- 不加 layer 数量上限（LayerLegend 已支持滚动）
- 不修改 `deriveLayers` 的分组/排序/portal 逻辑
- 不修改后端 API

## 用户故事

- 作为使用 native CodeGraph 查看任意项目的用户，我需要结构图按 package 路径顶层段自动分组为多个 layer，而不是全部塌到 1 个"Project Support"层。

## 影响范围

- `cardsModel.ts` → `layerIdForPackage` 函数（GeoJSON 路径与 native 两路共用）
- `ua-cards-model.test.ts` → 断言旧硬编码层名的测试用例

## 验收条件

1. `layerIdForPackage` 不含任何 code-scalpel 专属分支
2. `pkg/rag` → `'Pkg'`，`web/app` → `'Web'`，`archive/zip` → `'Archive'`，空 packageId → `'Other'`
3. `npm test -- ua-cards` 全绿（259 个用例）
4. `npm run build` 无 TypeScript error
