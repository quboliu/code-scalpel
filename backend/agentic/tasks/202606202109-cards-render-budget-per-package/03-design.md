# 03 方案设计

## 候选方案对比

| 方案 | 描述 | 优点 | 缺点 |
|------|------|------|------|
| A：加特例补丁 | 在低 degree 包下钻时特殊处理，强制渲染所有符号 | 改动小 | workaround，未解根因；维护负担重 |
| B：按包 top-K 预算（本方案） | `chooseRenderedSymbols` 遍历每个包，独立取前 128 个符号 | 根因修复，与后端对齐，干净替换 | 全局 renderedSymbolIds 变大，但视图仍只挂载单切片 |
| C：按文件 top-K 预算 | 每个文件取前 N 个符号 | 更细粒度 | 与后端预算对齐不一致，过度碎片化 |

**选择方案 B**：与后端 `maxSymbolsPerPackage=128` 的预算层级完全对齐；干净替换全局预算；不引入特例逻辑。

## 最终方案

### 常量变更

```typescript
// 删除（不再使用）：
// const SYMBOL_RENDER_LIMIT = 1400

// 新增（对齐后端 maxSymbolsPerPackage=128）：
const SYMBOLS_PER_PACKAGE_RENDER_LIMIT = 128
```

### 函数签名与实现替换

**修改前（line 674-677）：**
```typescript
function chooseRenderedSymbols(symbols: CardsSymbol[]): Set<string> {
    const sorted = [...symbols].sort(compareSymbols)
    return new Set(sorted.slice(0, SYMBOL_RENDER_LIMIT).map((s) => s.id))
}
```

**修改后：**
```typescript
function chooseRenderedSymbols(packages: CardsPackage[]): Set<string> {
    const result = new Set<string>()
    for (const pkg of packages) {
        const symbols = pkg.files.flatMap((f) => f.symbols)
        const sorted = [...symbols].sort(compareSymbols)
        const limit = Math.min(sorted.length, SYMBOLS_PER_PACKAGE_RENDER_LIMIT)
        for (let i = 0; i < limit; i++) result.add(sorted[i].id)
    }
    return result
}
```

### 调用点变更（line 268）

**修改前：**
```typescript
const renderedSymbolIds = chooseRenderedSymbols(parsed.symbols)
```

**修改后：**
```typescript
const renderedSymbolIds = chooseRenderedSymbols(parsed.packages)
```

## 变更点汇总

| 文件 | 变更 |
|------|------|
| `cardsModel.ts:222` | 删除 `SYMBOL_RENDER_LIMIT = 1400`，新增 `SYMBOLS_PER_PACKAGE_RENDER_LIMIT = 128` |
| `cardsModel.ts:268` | 调用点从 `parsed.symbols` 改为 `parsed.packages` |
| `cardsModel.ts:674-683` | `chooseRenderedSymbols` 实现替换 |
| `ua-cards-model.test.ts` | 新增 3 个测试用例 |

## 兼容性

- 高 degree 包（`pkg/graph/neo4j`，27 个符号）：`min(27, 128) = 27`，全部渲染，行为与之前一致
- 低 degree 包（`pkg/worker`，6 个符号）：`min(6, 128) = 6`，全部渲染，**修复 bug**
- 超大包（假设 200 个符号）：取前 128 个（按 degree 排序），有界

## 性能安全性

`CardsGraphView.tsx:441-445`：`graphSlice → model.detailByPackage.get(activePackageId)`，视图永远只挂载**单个包切片**。按包预算不会导致一次性挂载全量符号（6284 节点）；每个下钻切片受 `≤128` 限制。overview 层级（0 符号）不受影响。

## 验证方案

1. `npm test -- ua-cards-model`：所有已有测试 + 新增 3 个测试全绿
2. `npm run build`：类型检查 + 构建通过

## 回滚

此修改无数据结构变更，无需迁移。若需回滚，git revert 对应 commit 即可。
