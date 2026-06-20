# 05 交付总结

## 任务目标

对标 UA `showFunctionsInClassView`，在 Cards `detailLevel=symbol` 时新增 **Fn 子开关按钮**，控制 Function / Method 类型 symbol 节点是否在图上可见。

## 变更说明

### 改动文件一览

| 文件 | 类型 | 说明 |
| --- | --- | --- |
| `lib/cardsDetailLevel.ts` | 新增函数 | `isFunctionSymbolKind(kind)` helper，判断 kind=Function/Method |
| `lib/locales.ts` | 新增 locale key | `detailLevel.fn / fnTitleOn / fnTitleOff`（zh + en） |
| `components/CardsDetailLevelToggle.tsx` | 新增可选 props + 条件渲染 | `showFunctions?` + `onToggleFunctions?` + Fn 按钮（symbol 档 + props 均传才渲染） |
| `components/CardsHeader.tsx` | 新增可选 props + 透传 | `showFunctionsInSymbolView?` + `onToggleFunctionsInSymbolView?` 透传给 CardsDetailLevelToggle |
| `components/CardsGraphView.tsx` | 新增 state + callback + 过滤 + 透传 | `useState(true)` + `toggleFunctionsInSymbolView` + baseNodes 过滤 + CardsHeader 透传 |

### 是否动了 cardsModel.ts

**否**，未修改 `cardsModel.ts`。

### 是否动了 CardsHeader.tsx

**是**，仅新增两个可选 props（`showFunctionsInSymbolView?` / `onToggleFunctionsInSymbolView?`）和透传行为，其余接口不变。

### 是否动了 cards.module.css

**否**，Fn 按钮复用现有 `headerButton` / `headerButtonActive` CSS class，无 CSS 变更。

## 验证结论

- vitest：19 tests 全通过（新增 13，已有 6 无退化）
- tsc：变更文件零错误，pre-existing 6 条错误不变
- next build：exit 0，正常完成

## 闭环状态

✅ 已闭环。flag=on 默认行为与现状完全一致（AC-2）；flag=off 隐藏 Function/Method 节点（AC-3）；Fn 按钮仅 symbol 档显示（AC-1）；测试全绿（AC-4）；build 通过（AC-5）。
