# 需求分析：撤掉当前 Cards 视图实现

## 背景

当前 `feat/graph-cards-view` 分支上已经实现过一版 `view=cards`。用户明确反馈该实现需要先整体丢弃，后续再全面接入 Understand Anything 的 UI 与交互。

## 目标

- 确认当前 Cards 实现是否在独立分支上。
- 移除当前分支上的旧 Cards 前端实现与入口。
- 保留默认地图视图 `/graph` 与 `/graph?view=map` 的能力。
- 保留后续接入 Understand Anything 所需的研究文档，不继续沿用旧 Cards 代码。

## 非目标

- 本次不重新实现新的 Understand Anything 视图。
- 本次不改动默认 MapLibre 地图渲染逻辑。
- 本次不删除 `origin/main` 已存在的 PRD 或研究结论。

## 用户故事

作为产品负责人，我希望先撤掉不合格的 Cards 视图实现，避免后续继续在错误基础上迭代；同时确认它没有进入主分支，方便下一步以 Understand Anything 为准重做。

## 输入输出

- 输入：当前 `feat/graph-cards-view` 分支代码。
- 输出：旧 Cards 入口与实现被移除，构建与相关测试通过，分支提交并推送。

## 影响范围

- 前端图谱 dispatcher：`web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx`
- Cards 旧实现目录：`web/app/src/app/(dashboard)/codesets/[id]/graph/cards/`
- Cards 专用测试：`web/app/src/__tests__/codesets/cards-model.test.ts`

## 约束

- 不回退与默认地图有关的共享诊断改进。
- 不破坏 `?engine=rf` / `?engine=g6` 隐藏逃生口。
- 删除必须落任务文档，并记录验证命令。

## 验收

- `view=cards` 不再加载旧 Cards 组件。
- `graph/page.tsx` 不再引用 `./cards/CardsGraphPage`。
- Cards 旧实现文件不存在。
- 前端测试与构建通过。
