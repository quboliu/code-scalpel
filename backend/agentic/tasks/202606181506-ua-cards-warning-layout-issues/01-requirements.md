# 需求分析

## 背景

UA 原生 dashboard 会把图谱校验 issue 和运行时 layout issue 一起汇入 WarningBanner。当前 Cards 的模型构建期 issue 已进入 `model.issues`，但 Cards 领域模式的运行时 ELK layout 失败只 `console.warn` 并 fallback，不会进入 Banner。

## 目标

- 将 Cards 领域模式运行时 ELK layout issue 汇入 `CardsWarningBanner`。
- 保持正常无 issue 时 UI 不变。
- 保持 `layoutCardsDomainSlice` 现有调用兼容。

## 非目标

- 不重写 ELK repair pipeline。
- 不改变模型构建期 issue 结构。
- 不处理 Docker 构建缓存问题。

## 用户故事

- 作为用户，如果 Cards 领域视图布局失败但 fallback 仍渲染，我应在页面上看到可复制的 WarningBanner，而不是只能在 console 里发现问题。

## 影响范围

- `cardsDomainElkLayout`
- `CardsDomainGraphCanvas`
- `CardsGraphView`
- WarningBanner 相关测试

## 验收

- 单测覆盖运行时 issue 合并/去重或 layout result 返回结构。
- 构建、部署、浏览器冒烟通过。
