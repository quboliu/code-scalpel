# 05 交付总结

## 变更说明

根因修复 UA Cards 低 degree 包无法下钻炸开符号节点的问题。

将 `cardsModel.ts` 中 `chooseRenderedSymbols` 从**全局 top-1400 排序**改为**按包 top-128 预算**：

| 变更 | 详细 |
|------|------|
| `SYMBOL_RENDER_LIMIT = 1400` 删除 | 替换为 `SYMBOLS_PER_PACKAGE_RENDER_LIMIT = 128` |
| `chooseRenderedSymbols(symbols: CardsSymbol[])` | 改为 `chooseRenderedSymbols(packages: CardsPackage[])`，遍历每个包独立取前 128 个符号 |
| 调用点 `parsed.symbols` | 改为 `parsed.packages` |
| 新增 3 个测试用例 | 低 degree 全渲染 / per-package 上限 128 / 总渲染数等于各包之和 |

## 闭环验收

- `npm test -- ua-cards-model`：6/6 通过（含 3 个新增用例）
- `npm test -- ua-cards`：280/280 通过，无回归
- `npm run build`：编译通过，类型检查通过

## 关键决策

- `SYMBOLS_PER_PACKAGE_RENDER_LIMIT=128` 与后端 `maxSymbolsPerPackage=128` 对齐，不是拍脑袋的数字
- 全局 `SYMBOL_RENDER_LIMIT=1400` 彻底移除，不留"以防万一"的死代码
- 视图永远只挂载单个包切片（`detailByPackage.get(activePackageId)`），按包预算不引入性能风险
- 边聚合逻辑（`aggregated` 标记）无需修改：更多符号渲染 → 更少边聚合，是正确行为

## 状态

已闭环。改动留在工作树，待 host review 后提交。
