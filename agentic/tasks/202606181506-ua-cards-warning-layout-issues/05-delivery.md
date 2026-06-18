# 交付总结

本任务已闭环完成。

## 需求分析摘要

Cards 视图已有 WarningBanner 用于呈现模型装配阶段的 fatal / dropped / auto-corrected 问题，但领域模式的 ELK 运行时布局失败只会写入 `console.warn`，用户界面没有统一告警入口。需求是在不影响正常渲染的前提下，把运行时布局问题并入既有 WarningBanner。

## 现状分析摘要

`CardsDomainGraphCanvas` 原先只消费 `layoutCardsDomainSlice` 返回的布局结果；`cardsDomainElkLayout` 在 catch 中静默回退原始坐标并打印 console warning；`CardsGraphView` 只把 `model.issues` 传给 `CardsWarningBanner`。

## 设计方案摘要

保留既有布局 API 的兼容性，新增带 issue 的布局入口；运行时 issue 在顶层 Cards 视图中去重合并，再与模型 issue 共同传给 WarningBanner。正常布局成功时不产生告警，不改变用户界面。

## 实施内容

- 新增 `cardsRuntimeIssues.ts`，提供运行时 issue 去重合并函数。
- `cardsDomainElkLayout.ts` 新增 `layoutCardsDomainSliceWithIssues`，ELK 失败时返回可展示的 fatal issue，并保留旧 `layoutCardsDomainSlice` 调用兼容。
- `CardsDomainGraphCanvas` 支持 `onLayoutIssues` 回调，把运行时布局问题上抛。
- `CardsGraphView` 汇总 `model.issues` 与 `runtimeIssues` 后统一传入 `CardsWarningBanner`。
- 新增 `ua-cards-runtime-issues.test.ts` 覆盖运行时 issue 去重逻辑。

## 验证结果

- 相关 Vitest：通过。
- TypeScript：通过。
- Next build：通过，只有既有 ESLint warning。
- 3000 前端：已重新构建部署。
- 真实浏览器冒烟：Cards 结构视图与领域视图均正常渲染，console error 为 0，正常路径没有误触发 WarningBanner。

## 闭环结论

已把 Cards 运行时领域布局问题纳入统一 WarningBanner 通道，避免运行时失败只藏在 console 中。正常领域模式未出现误报，部署已更新到 3000。
