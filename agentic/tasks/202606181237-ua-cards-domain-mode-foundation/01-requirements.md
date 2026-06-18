# 需求分析

## 背景

UA 原生 dashboard 在有 `domainGraph` 时提供 `domain / structural` 视图切换；`DomainGraphView` 展示 domain cluster，进入 domain 后展示 flows 与 steps。当前 Cards 顶部已有“结构 / 领域”按钮，但按钮是静态展示，没有真实视图切换。

## 目标

- 将 Cards 顶部“结构 / 领域”升级为真实 view mode。
- 结构模式保持现有 Cards graph。
- 领域模式用现有 layer/package/file 数据派生 domain overview/detail：
  - overview：layer 作为 domain cluster。
  - detail：package 作为 flow，文件作为 step。
- 支持点击节点 reveal 到现有信息面板，双击 domain 进入 detail，detail 内可返回 overview。
- 尽量对齐 UA `DomainGraphView` 的视觉和交互骨架。

## 非目标

- 不新增后端 domainGraph API。
- 不生成业务领域语义，不声称 layer 等同真实业务领域。
- 不接入 LLM 生成 business rules。
- 不替代现有结构图。

## 用户故事

- 作为读代码的人，我可以在 Cards 中切到领域视图，以更抽象的 layer/domain 视角看系统。
- 作为读代码的人，我可以进入一个 domain，看其中主要 package flow 与文件 step。
- 作为读代码的人，我点击 domain/flow/step 仍能复用现有信息面板。

## 输入输出

- 输入：`CardsGraphModel.layers/packages/files`、locale、现有 `revealNode`。
- 输出：新的 domain mode React Flow 视图和真实 header toggle 状态。

## 影响范围

- `CardsHeader.tsx`
- `CardsGraphView.tsx`
- 新增 domain graph canvas / node components / adapter。
- `cards.module.css`
- `locales.ts`
- 新增测试。

## 风险

- 如果把 layer 包装成 domain 而不说明，会让用户误以为这是后端业务领域分析结果。
- 如果 domain mode 复用结构图状态过多，会让两个模式互相污染。
- 如果 detail 中展开过多文件 step，会影响性能和可读性。

## 验收

- Header 的“结构 / 领域”按钮可切换真实视图。
- Domain overview 显示 layer clusters。
- 双击/click 进入某个 domain 后显示 package flow 与 file steps。
- 返回按钮可回到 domain overview。
- 节点点击调用 reveal，侧边栏信息能更新。
- 单测、类型检查、构建通过。
- 3000 部署，真实浏览器无 console error。
