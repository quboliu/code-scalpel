# 01 需求分析

## 背景

Cards 视图正在逐步对标 Understand Anything。UA 原生有 `WarningBanner`，用于在图谱加载成功但数据或布局存在问题时，给用户一个可展开、可复制的全局告警横幅。

当前 Cards 没有等价能力。模型构建过程中会静默跳过部分无效关系或在布局失败时回退，用户无法知道当前视图是否发生过“丢弃”“自动修正”或“严重错误”。

## 目标

- 在 Cards 视图接入 UA 风格的 WarningBanner。
- 告警必须来自真实 Cards 模型构建/诊断结果，不伪造数据。
- 默认正常图谱不显示横幅。
- 有问题时显示摘要；点击可展开详情；支持复制问题文本。
- 支持中文和 English，默认中文。

## 非目标

- 不改后端接口。
- 不改数据库结构。
- 不重写 Cards 图谱模型。
- 不把 UA 的 `knowledge-graph.json` validation 直接搬入本系统。
- 不把诊断逻辑写死在 UI 组件里。

## 用户故事

1. 作为用户，我希望 Cards 图谱如果加载时发生过数据丢弃或布局回退，页面能直接告诉我，而不是静默展示。
2. 作为开发者，我希望可以一键复制这些诊断信息，方便后续定位数据或布局问题。
3. 作为图谱阅读者，我希望正常图谱不被额外横幅干扰。

## 输入输出

- 输入：`MapGeoJSON` 经 `buildUaCardsModel` 构建得到的 Cards 模型。
- 输出：Cards 页面上方的可展开 WarningBanner，以及模型中的诊断 issue 列表。

## 影响范围

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel.ts`
- Cards 组件与样式。
- Cards locale。
- Cards 相关前端测试。

## 约束

- 所有 issue 必须可追溯到真实模型构建过程。
- UI 不负责判断数据是否有效，只负责展示。
- 不改变现有 map 视图和 Cards 主交互。
- 不把 warning 直接 `console.error` 成浏览器错误，避免污染症状级验证。

## 风险

- 诊断过于激进会造成正常页面一直显示横幅。
- 诊断粒度过细会生成大量重复问题。
- Clipboard API 在部分环境不可用，需要降级但不能导致页面错误。

## 验收

- 无 issue 时 WarningBanner 不渲染。
- 有 issue 时展示摘要、展开列表、复制按钮。
- 中文/英文文案完整。
- `buildUaCardsModel` 测试覆盖正常无 issue 与无效关系 issue。
- 3000 真实页面冒烟通过，console error 为 0。
