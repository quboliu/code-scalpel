# 01 需求分析

## 文档信息

- Task ID: 202606192324-ua-cards-tour-source-aware-desktop
- 需求标题: UA Cards Tour / Learn 桌面 source-aware parity
- 日期: 2026-06-19
- 负责人: Codex Worker G
- 关联需求/工单: 用户直接指派；基线 `main` 已推送到 `e754a020`

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 的 Cards Graph 桌面体验正在对齐 UA（Understand Anything）参考实现。Cards Tour / Learn 是用户理解图谱结构、领域视角、知识视角的引导入口，需要与当前 active source 一致。

### 1.2 触发原因

现有 Tour / Learn 逻辑可能只携带裸 `nodeId` 或默认回退到 structural source，导致用户在 domain / knowledge source 下开始 tour、切换步骤、展开 reference 或高亮节点时跳到错误视图。

### 1.3 当前痛点

- Tour step、highlight、reference reveal 缺少明确 source 合同，容易跨 source 污染。
- 当前 source 没有 tour 时若静默 fallback 到 structural，会造成语义混乱。
- 桌面 parity 需要参考 UA 源码，但移动端 drawer/control 本轮明确不做。

## 2. 目标与非目标

### 2.1 目标

- Tour / Learn 以当前 active source（`structural` / `domain` / `knowledge`）为准。
- 开始 tour、next / previous、reference reveal、highlight 不污染其他 source。
- 当前 source 没有 tour 时呈现稳定空状态，不静默 fallback 到 structural；如存在 projected fallback 必须明确标注。
- tour step / highlight / reveal 结果具备 source-aware 合同，避免只传裸 `nodeId` 后跳错视图。
- 对照 UA 源码补齐桌面行为。
- 补 focused tests，覆盖 structural / domain / knowledge tour source、reference reveal source、视图切换时 tour 状态不串源。

### 2.2 非目标

- 不做移动端 drawer/control。
- 不改 PathFinder、Export、Search、Command、移动端组件，除非编译必须且改动极小。
- 不 push、不部署、不运行 compose。
- 不触碰已有无关脏文件。

## 3. 用户故事（User Stories）

1. 作为桌面 Cards Graph 用户，我希望在 structural 视图启动 tour 时只看到 structural 的步骤和高亮，以便理解结构视角而不被其他 source 干扰。
2. 作为桌面 Cards Graph 用户，我希望在 domain 视图启动 tour 时只看到 domain 的步骤和高亮，以便理解领域视角的分组与节点关系。
3. 作为桌面 Cards Graph 用户，我希望在 knowledge 视图启动 tour 时只看到 knowledge 的步骤和高亮，以便理解知识视角的内容组织。
4. 作为桌面 Cards Graph 用户，我希望 reference reveal 按当前 source 定位节点，以便展开引用后仍停留在正确视图语义中。
5. 作为桌面 Cards Graph 用户，我希望当前 source 没有 tour 时看到稳定空状态，以便知道该视图暂无引导而不是被误导到 structural。
6. 作为维护者，我希望 tour step / highlight / reveal 的数据合同显式携带 source，以便后续改动不会重新引入裸 nodeId 串源问题。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 当前 Cards Graph source、Tour / Learn 启动、next、previous、reference reveal 操作。
- 系统输入: Cards Graph 数据中的 structural / domain / knowledge 节点、边、tour / learn 元数据。
- 依赖输入: UA 参考源码 `/home/quboliu/WorkSpace/Test/Understand-Anything` 的桌面 Cards Tour / Learn 行为。

### 4.2 输出

- 页面/接口输出: 桌面 Cards Learn 面板、tour step、当前高亮节点、reference reveal 定位结果、无 tour 空状态。
- 数据输出: 仅前端状态变化，无持久化数据输出。
- 日志/指标输出: 本轮无新增日志或指标要求。

## 5. 影响范围

### 5.1 涉及模块

- `web/app` Cards Graph 桌面 Tour / Learn 相关 hook、lib、panel 与接线。
- Tour / Learn locale 文案。
- 相关 focused tests。

### 5.2 涉及接口

- 前端内部 hook / lib 数据结构与调用合同；不涉及后端 API。

### 5.3 涉及配置

- 无预期配置变更。

### 5.4 涉及数据/存储

- 无数据库或持久化存储变更。

### 5.5 涉及部署/运维

- 无部署脚本、生产配置、compose 变更。

## 6. 约束条件

- 技术约束: 主要可改 `useCardsTour.ts`、`lib/cardsTour.ts`、`CardsLearnPanel.tsx`、相关 locale 与 tests；`CardsGraphView.tsx` 仅做少量接线。
- 时间约束: 在当前任务内完成最小闭环与 commit。
- 兼容性约束: 不破坏现有 structural tour；移动端暂不做。
- 安全/权限约束: 不 push、不部署、不跑 compose；worktree 必须位于仓库父目录。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| source-aware 类型改动影响现有调用方 | 桌面 Cards Graph 编译或运行失败 | 中 | 控制接线范围，补 focused tests，必要时跑 build |
| 参考 UA 行为与当前数据结构不完全同构 | parity 判断偏差 | 中 | 只对齐桌面可映射行为，文档记录不可映射项 |
| 空状态文案或 fallback 行为不清晰 | 用户误解当前 source 是否有 tour | 中 | 明确区分 no-tour 与 projected fallback，不静默切源 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | source-aware tour selection | structural / domain / knowledge 各自读取当前 source 的 tour 数据，不静默 fallback 到 structural | 1, 2, 3 |
| AC-2 | source-aware navigation and highlight | next / previous / highlight 始终携带并使用当前 tour source | 1, 2, 3, 6 |
| AC-3 | source-aware reference reveal | reveal 结果携带 source 并定位到对应 source 的节点，不只依赖裸 nodeId | 4, 6 |
| AC-4 | no-tour 空状态 | 当前 source 没有 tour 时显示稳定空状态，不造成 structural 语义混淆 | 5 |
| AC-5 | view 切换隔离 | active source 切换后 tour 状态不会错源或污染旧 source | 1, 2, 3, 6 |
| AC-6 | 验证闭环 | 相关 Vitest 通过；必要时 build 通过或记录无法执行原因 | 6 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: UA 参考源码中的桌面 Tour / Learn 行为与当前 Cards Graph 数据合同差异。
- 是否存在阻塞: 暂无。
