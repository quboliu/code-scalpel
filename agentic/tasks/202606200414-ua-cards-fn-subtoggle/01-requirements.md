# 01 需求分析

## 文档信息

- Task ID: 202606200414-ua-cards-fn-subtoggle
- 需求标题: UA Cards G2 Fn 子开关（showFunctionsInClassView 对标）
- 日期: 2026-06-20
- 负责人: agent
- 任务级别: S 级（单功能切片，前端视图层改动）

## 1. 需求背景

UA（Understand Anything）在 detailLevel=class（对应本项目 detailLevel=symbol）时，header 会多一个 Fn 开关按钮（`showFunctionsInClassView`），用于控制 function 类型的 symbol 节点是否在图上可见，从而实现"显示类结构但隐藏 function 节点"的中间态浏览体验。

本项目当前的 Cards 视图只有 file / symbol 两档，没有这个子开关，用户无法在保留 symbol 层级的同时隐藏噪音较多的 Function / Method 节点。

## 2. 目标与非目标

### 2.1 目标

- 在 `detailLevel=symbol` 时，header 工具栏渲染 `Fn` 子开关按钮
- 按钮默认 on（showFunctionsInSymbolView=true），与现有行为完全一致
- 按钮 off 时，过滤掉 kind=Function 或 kind=Method 的 symbol 节点
- 仅在视图可见性层过滤，不修改 `buildUaCardsModel`

### 2.2 非目标

- 不修改 `cardsModel.ts` 的 `buildUaCardsModel`（避免与并行切片 α 冲突）
- 不支持键盘快捷键（与 UA 参考实现保持一致：纯 UI 按钮、无快捷键）
- 不持久化到 localStorage（UA 原版也不持久化）

## 3. 用户故事

1. 作为阅读图谱的开发者，我希望在 symbol 档时能一键隐藏 Function/Method 节点，以便只关注 Class/Struct/Interface 等类型结构。
2. 作为开发者，我希望 Fn 按钮仅在 symbol 档出现，在 file 档自动消失，以便界面保持整洁。
3. 作为开发者，我希望 Fn 开关默认为 on，以便切换到 symbol 档时现有行为不变。

## 4. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | Fn 按钮仅 symbol 档显示 | detailLevel=file 时按钮不可见 |
| AC-2 | flag=on 时行为与现状一致 | 所有 symbol 节点正常渲染，包括 Function/Method |
| AC-3 | flag=off 时 Function/Method 节点被过滤 | kind=Function 或 kind=Method 的 symbol 节点 hidden=true |
| AC-4 | 单元测试全绿 | vitest 测试覆盖以上三个验收项 |
| AC-5 | build 通过 | npm run build 无 TS 错误 |
