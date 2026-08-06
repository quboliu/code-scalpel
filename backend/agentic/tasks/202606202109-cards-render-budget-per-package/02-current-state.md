# 02 现状分析

## 当前实现位置

`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel.ts`

## 关键路径

```
buildUaCardsModel(data)
  → parseStructuralInput(data, issues.add)        // 解析全部符号 → parsed.symbols (CardsSymbol[])
  → chooseRenderedSymbols(parsed.symbols)          // line 268：全局排序取 top-1400
  → buildPackageDetailSlice(pkg, ..., renderedSymbolIds)
      → file.symbols.filter(sym => renderedSymbolIds.has(sym.id))
      → file.renderedSymbolCount = renderedSymbols.length
  ← cardsDetailLevel.ts:36: if (file.renderedSymbolCount > 0) next.add(file.id)
```

## 已知问题

### `chooseRenderedSymbols`（line 674-677）——全局 top-1400 饿死低 degree 包

```typescript
const SYMBOL_RENDER_LIMIT = 1400          // line 222
function chooseRenderedSymbols(symbols: CardsSymbol[]): Set<string> {
    const sorted = [...symbols].sort(compareSymbols)
    return new Set(sorted.slice(0, SYMBOL_RENDER_LIMIT).map((s) => s.id))
}
```

`compareSymbols`（line 679）按 `degree` 降序排列。后端现在返回 ~6284 个符号，高 degree 包（如 `pkg/graph/neo4j`）的符号挤满前 1400 名，低 degree 包（如 `pkg/worker`，degree≈0-2）的符号落在 1400 名之外，因此 `renderedSymbolIds` 中不包含这些符号。

### 下游链式故障

- `buildPackageDetailSlice`（line 884-886）：`file.renderedSymbolCount = 0`（没有符号通过过滤）
- `expandedFileIdsForCardsDetailLevel`（cardsDetailLevel.ts line 35-37）：`if (file.renderedSymbolCount > 0) next.add(file.id)` → 0 个文件被展开
- 前端表现：切到 `symbol` 详细级别，文件节点仍以聚合形式显示

## 调用链（关键数据流）

```
parseStructuralInput
  ↓ symbols: 6284 个（全局，跨所有包）
chooseRenderedSymbols(parsed.symbols)
  ↓ renderedSymbolIds: Set（只含高 degree 包的符号）
buildPackageDetailSlice(pkg/worker, ...)
  ↓ file.renderedSymbolCount = 0（低 degree 包所有文件）
expandedFileIdsForCardsDetailLevel
  ↓ 无文件 ID 被添加到展开集合
前端：文件保持聚合形式，符号节点无法炸开
```

## 上下游影响

- 上游：`parseStructuralInput` 已正确将符号挂到对应 `file.symbols[]`，无需改动
- 下游：`buildPackageDetailSlice` 和 `expandedFileIdsForCardsDetailLevel` 逻辑正确，只需保证 `renderedSymbolIds` 包含当前包的符号即可
- `relations` 中 `aggregated` 标记：更多符号被渲染后，更多调用边将从 aggregated 变为直接边——这是期望结果
- `model.stats.renderedSymbols`（line 382）：直接计数 `renderedSymbolIds` 中有效符号，会随之增大——诚实反映渲染现实

## 性能安全性（已验证）

`CardsGraphView.tsx:441-445`：`graphSlice → model.detailByPackage.get(activePackageId)`，视图永远只挂载**单个包切片**。按包预算不会导致一次性挂载全量符号（6284 节点）；每个下钻切片受 `≤128` 限制。overview 层级（0 符号）不受影响。
