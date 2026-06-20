# 方案设计

## 候选方案对比

### 方案 A：维护映射表（新增更多项目名称）
对每个用户项目手动维护映射表。

**缺点**：仍然是硬编码，无法穷举所有用户项目；维护成本高；根因未解决。

### 方案 B（选定）：基于 package 路径顶层段通用分组
取 `packageId.split('/')[0]` 作为 layer 标识，做 prettify（`-`/`_` 换空格、首字母大写）。

**优点**：
- 完全去硬编码，适用任意项目
- 逻辑极简，一目了然
- `archive/zip` → `Archive`，`net/http` → `Net`，`pkg/rag` → `Pkg`，等通用适用
- 空/root packageId → `'Other'` 兜底
- 不破坏现有 GeoJSON 路径（两路均调用同一函数）

**权衡**：
- 单段 package（如 `bufio`）整体变成层名 `Bufio`，颗粒度稍粗；但对于结构图 layer 分组而言，按顶层目录分组已是语义上的合理粒度。
- 不引入层数上限，层数完全由数据驱动。

## 最终方案

```typescript
function layerIdForPackage(packageId: string): string {
    const parts = packageId.split('/').filter(Boolean)
    if (parts.length === 0) return 'Other'
    const segment = parts[0]
    return segment
        .replace(/[-_]/g, ' ')
        .replace(/\b\w/g, (c) => c.toUpperCase())
}
```

## 测试更新策略

只有 `ua-cards-model.test.ts` 直接调用 `buildUaCardsModel`（进而调用 `layerIdForPackage`），其他测试文件均使用手动构造的 layer fixture，不经过 `layerIdForPackage`。

需更新的断言：
| 旧名（硬编码产物）| 新名（parts[0] prettified）| 来源 package |
|---|---|---|
| `Shared Packages` | `Pkg` | `pkg/rag` → parts[0]='pkg' |
| `Web App` | `Web` | `web/app` → parts[0]='web' |

`ua-cards-tour-highlight`、`ua-cards-domain-mode`、`ua-cards-chat-context` 等使用直接设值的 layer fixture，不调用 `layerIdForPackage`，无需修改。

## 变更点

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel.ts`：替换 `layerIdForPackage` 实现（17 行 → 7 行）
- `web/app/src/__tests__/codesets/ua-cards-model.test.ts`：更新 2 处层名断言（`Shared Packages`→`Pkg`，`Web App`→`Web`），涉及 5 个字符串
