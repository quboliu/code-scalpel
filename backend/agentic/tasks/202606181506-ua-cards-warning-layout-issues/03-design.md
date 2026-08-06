# 方案设计

## 最终方案

新增兼容式 layout result API：

```ts
type CardsDomainLayoutResult = {
  slice: CardsDomainSlice
  issues: CardsGraphIssue[]
}
```

- 新增 `layoutCardsDomainSliceWithIssues(slice, mode)` 返回 result。
- 保留 `layoutCardsDomainSlice(slice, mode)`，内部调用新函数并只返回 `slice`，确保旧测试和调用不破坏。
- 领域 layout 失败时返回 `fatal` issue，category 为 `cards-domain-elk-layout-failed`，同时 fallback 到原 slice。
- `CardsDomainGraphCanvas` 增加 `onLayoutIssues` 回调。
- `CardsGraphView` 新增 `runtimeIssues` 状态，按 `level|category|message` 去重，并与 `model.issues` 合并传给 WarningBanner。

## 风险与回滚

- 风险：运行时 issue 累积过多。缓解：去重追加。
- 回滚：回滚本提交即可，不涉及后端。

## 验证

- 单测覆盖 issue 去重 helper。
- `npx tsc --noEmit`
- `npm run build`
- 部署 3000 后冒烟 Cards 页面，确认无正常 issue 时 Banner 不出现、console error 为 0。
