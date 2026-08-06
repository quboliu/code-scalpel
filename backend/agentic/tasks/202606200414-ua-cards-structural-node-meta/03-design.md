# 03 方案设计

## 候选方案

### 方案 A（采用）：加性 plumbing，单一链路透传
沿已有的 GeoJSON bridge 链路逐层加性补全：
1. adapter → GeoJSON feature properties
2. model 类型 + parseGeoJSON 解析
3. locale + 面板渲染 + CSS

优点：不新增数据路径，与现有 `buildUaCardsModel` 完全解耦；GeoJSON 路径无此数据时面板不渲染（条件渲染 ≠ 降级）。

### 方案 B（放弃）：在 adapter 直接返回扩展 model
绕过 GeoJSON bridge，在 `adaptCardsUaCodeGraph` 里把 `tags`/`languageNotes` 直接注入 `CardsSymbol`。  
缺点：打破 "adapter → GeoJSON → buildUaCardsModel" 单一职责边界，后续 GeoJSON 路径 diff/export 无法复用。

## 最终方案（方案 A）

### 变更点

| 文件 | 变更类型 | 内容 |
|------|----------|------|
| `cardsUaCodeAdapter.ts` | 加性修改 | `symbolFeature()` 末尾按需写入 `properties.tags` / `properties.languageNotes` |
| `cardsModel.ts` | 加性修改 | `CardsSymbol` 新增 `tags?` / `languageNotes?`；`parseGeoJSON` symbol 读取；新增两个 helper 函数 |
| `locales.ts` | 加性修改 | `panel.languageNotes` + `panel.tags`（中英文） |
| `CardsSelectionInfoPanel.tsx` | 加性修改 | 新增 `LanguageNotesSection` / `SymbolTagRow` sub-components；symbol 分支条件渲染 |
| `cards.module.css` | 加性修改 | 新增 `.languageNotesSection` / `.languageNotesToggle` / `.languageNotesToggleHint` / `.languageNotesContent` / `.symbolTagList` |
| `ua-cards-code-native-adapter.test.ts` | 新增测试 | 2 个新 case |
| `ua-cards-selection-info-panel.test.tsx` | 新增测试 | 2 个新 case |

### 接口/数据结构变更
```ts
// CardsSymbol 新增可选字段（加性，不破坏既有序列化）
type CardsSymbol = {
    ...
    tags?: string[]
    languageNotes?: string
}
```

### 兼容性
- GeoJSON 路径：`strArrayProp` / `optionalStrProp` 在 props 无此 key 时返回 `undefined`，`CardsSymbol` 保持 `undefined`，面板条件不渲染。
- 既有测试：`CardsSymbol` 构造不含新字段时 TypeScript 合法（可选字段），不需修改其他测试的 fixture。

### 回滚
所有改动均为加性，回滚只需 revert 本 commit。

### 验证方案
1. vitest 新增 case 全绿
2. TypeScript build 通过
3. 目标测试文件全绿

## 实施切片
S1（本切片）：adapter + model + locale + panel + CSS + tests  
（单一 commit，原子闭环）
