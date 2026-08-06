# 03 方案设计

## 文档信息

- Task ID: 202606190238-ua-cards-navigation-history-semantics
- 需求标题: Cards 视图导航与访问历史语义对齐 UA
- 日期: 2026-06-19
- 负责人: Codex

## 1. 设计目标

- 将“层级位置”和“访问过的节点”分离成不同语义。
- 对齐 UA：层级 drill/back 控制主画布，节点 history 控制侧栏访问历史。
- 保持现有组件 props 兼容，减少大范围 UI 改动。
- 用纯函数测试锁定行为。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 保留完整 `CardsNavigationContext` history，仅调整少数调用传 `recordHistory=false` | 改动最小 | 仍然是混合语义，后续继续混乱 | 否 |
| B | 新增节点访问历史域模型，history 只存 node id；层级状态仍由 hook 维护 | 语义清楚，兼容现有 UI，可逐步演进 | 需要迁移测试和 descriptor | 是 |
| C | 一次性迁移到 UA 的 Zustand store | 最接近 UA | 影响范围过大，容易和并行 worker 冲突 | 否 |

## 3. 最终方案

### 3.1 方案说明

- `CardsNavigationContext` 继续描述当前可见上下文，用于面包屑和 current descriptor。
- 新增节点访问历史操作：push/pop/jump 的核心单位改为 `nodeId`，只在从一个已选节点切到另一个已选节点时记录旧节点。
- `useCardsNavigation` 内部保留 `activeLayerId`、`activePackageId`、`selectedNodeId` 三个状态，但 `navigationHistory` 改为节点历史派生出的 context 列表，以兼容现有 `CardsNavigationHistoryStrip`。
- 层级后退函数不写入节点访问历史：package -> layer -> overview。
- reveal file/symbol 时推导并进入正确 layer/package；如果当前已有不同 selected node，则把当前 selected node 放入 node history。
- 点击 portal/package/layer 的 drill 行为不污染节点访问历史，除非它显式选择了一个节点。

### 3.2 选择理由

- 这是最接近 UA 原生 store 的语义，同时不会一次性重写整个 Cards 状态系统。
- 以节点 id 为 history 单位，避免完整 context 过期后仍引用旧 layer/package。
- 派生 context 保持 UI 兼容，降低本次切片风险。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 导航历史域模型纯函数 | AFK | — | 1,2,4 | 单元测试 |
| S-2 | hook 接入节点历史和层级 back | AFK | S-1 | 1,2,3 | 单元测试 + TypeScript |
| S-3 | 主线验证与部署冒烟 | AFK | S-2 | 全部 | build + live 前端验证 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | 导航历史域模型 | 将 history 的真实单位从完整 context 调整为节点访问 |
| 代码（模块/接口级） | Cards 导航 hook | reveal / click / back 按新语义更新 |
| 测试 | 导航历史测试 | 覆盖节点 history、层级 back、descriptor |
| 接口 | 无 | 不改后端接口 |
| 配置 | 无 | 不改配置 |
| 部署 | 前端部署 | 完成后部署到 3000 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 无后端接口变更。

### 6.2 数据结构变更

- 前端内部新增节点访问历史纯函数和类型。
- 对外组件 props 尽量保持现状。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: UI 组件仍接收 `CardsNavigationContext[]` 形式的 history。
- 行为变化: history strip 将更偏向节点访问历史，不再展示纯层级面包屑跳转。
- 回滚方式: revert 本任务提交即可恢复旧混合 context 语义。

## 8. 验证方案

- `npm test -- src/__tests__/codesets/ua-cards-navigation-history.test.ts`
- `npx tsc --noEmit`
- 必要时运行相关 Cards 单测。
- 部署 3000 后使用真实页面做症状级冒烟：打开 Cards、搜索节点、点击结果、使用 history/back。
