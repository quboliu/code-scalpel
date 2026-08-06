# 现状分析

## UA 对照

UA 在 `store.ts` 中维护 `layoutIssues`，并通过 `appendLayoutIssues` 去重。`App.tsx` 将 `graphIssues` 和 `layoutIssues` 合并后传给 `WarningBanner`。`DomainGraphView` 的 ELK layout 返回 issues 时，会追加到 store。

## 本地 Cards 现状

- `CardsWarningBanner` 已实现分组、展开、复制。
- `CardsGraphView` 仅传入 `model.issues`。
- `cardsModel` 的 overview/layer ELK 失败会写入 `model.issues`。
- `cardsDomainElkLayout` catch layout error 后只 `console.warn` 并返回原 slice。

## 问题

领域模式 layout 失败是运行时渲染问题，不在 model 构建期；如果只 fallback，不进 Banner，用户无法从 UI 层知道当前图已经降级。
