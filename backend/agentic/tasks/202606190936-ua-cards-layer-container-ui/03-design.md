# 03 方案设计

## 文档信息

- Task ID: 202606190936-ua-cards-layer-container-ui
- 需求标题: Cards 视图 layer container 可视化
- 日期: 2026-06-19
- 负责人: Codex

## 1. 设计目标

- 在不改变后端数据源的前提下，增加 layer overview 的 UA-like container 表达。
- 保持 Cards 现有 graph pipeline：model slice -> projected visible slice -> filters/search/selection -> React Flow。
- 用纯函数测试锁定 container 展开状态和边端点投影。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在 `CardsNodes` 内部视觉包裹 package | 改动小 | 边、搜索、筛选仍认为 child 可见，无法解决结构问题 | 否 |
| B | 在 `CardsGraphView` 前置生成 container slice | 与现有 pipeline 兼容，边和节点统一可见性 | 需要新增 topology helper 和 kind 兼容 | 是 |
| C | 在模型构建期持久生成 container slice | 可复用性强 | 当前 container 是 UI 展开状态相关，不适合固化到模型 | 否 |

## 3. 最终方案

### 3.1 方案说明

- 新增 `buildCardsLayerContainerSlice` 一类纯函数，将 layer overview 的 package/portal slice 转换成当前 container 展开状态下的可见 slice。
- container 折叠时：隐藏 child package，用一个 container node 替代；相关边投影到 container。
- container 展开时：显示 child package，不显示该 container 替代节点；相关边保持连 child，另一端如仍折叠则投影到 container。
- portal 节点始终保持顶层，不参与 container 派生。
- container 节点只处理展开/折叠，不进入 `nodeToSelection`；点击 package/portal 的原导航逻辑保持不变。

### 3.2 选择理由

- 该方式把“当前可见拓扑”作为正式输入交给搜索、筛选、选中和 React Flow，避免多套边逻辑。
- 纯函数边界清晰，后续可以继续升级为自动 zoom 展开、UA 动画、容器内布局，而不污染主视图。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 纯函数 topology 与边投影 | AFK | — | US-4, US-5 | 单测覆盖折叠/展开/混合 |
| S-2 | container node 类型与本地化/筛选兼容 | AFK | S-1 | US-1 | 构建和组件渲染 |
| S-3 | CardsGraphView 接入展开状态 | AFK | S-1, S-2 | US-1, US-2, US-3 | 前端冒烟点击 container |
| S-4 | 部署与真实页面验证 | AFK | S-3 | 全部 | 3000 部署 + puppeteer 症状验证 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | layer container topology helper | 生成可见 nodes/edges 和 projected edge |
| 代码（模块/接口级） | `CardsNodeKind` 增加 `container` | 筛选、颜色、detail level、本地化兼容 |
| 代码（模块/接口级） | container node renderer | 显示分组名、子节点数、策略和展开状态 |
| 接口 | 无 | 不改 HTTP API |
| 配置 | 无 | 不改配置 |
| 部署 | 前端重新部署 | 更新 3000 |
| 文档 | 任务文档 | 按 AGENTS.md 闭环 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 路径: 无
- 请求: 无
- 响应: 无
- 兼容性: 不影响后端。

### 6.2 数据结构变更

- `CardsNodeKind` 增加 `container`。
- `CardsNodeData` 增加 container UI 需要的可选字段，例如 `containerId`、`childCount`、`containerStrategy`、`isExpanded`、`onToggleContainer`。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 是，GeoJSON 和后端 API 不变。
- 前端兼容: 需要让 filter/detail/search 识别 `container`，默认开启。
- 数据兼容: 不改持久化数据。
- 部署兼容: 仅前端构建部署。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 边投影重复或丢失 | 用户误读关系 | projection helper 单测聚合 count/端点 | 页面 edge count 与 console error |
| container 点击误触发导航 | 视图跳转错误 | node renderer 内阻止事件冒泡，只切换展开 | 前端点击冒烟 |
| container 过度聚合 | layer 信息损失 | 展开后仍显示原 package，后续可加自动展开 | 用户验收反馈 |

## 9. 回滚方案

### 9.1 回滚条件

- Cards structural layer overview 出现空白、导航无法使用、构建失败或明显性能退化。

### 9.2 回滚步骤

1. 回滚本任务 commit。
2. 重新构建前端。
3. 部署到 3000 并冒烟验证原 Cards 视图。

### 9.3 回滚影响

- 只会失去 layer container UI，不影响 Map 视图和后端。

## 10. 验证方案

### 10.1 构建验证

- `npm run build`

### 10.2 测试验证

- `npm test -- ua-cards-containers.test.ts ua-cards-layer-containers.test.ts ua-cards-parity-smoke.test.tsx ua-cards-detail-level.test.tsx ua-cards-zoom-expand.test.ts`

### 10.3 冒烟验证

- 部署到 3000。
- 用真实页面打开 `/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`。
- 点击 layer，确认 container node 出现。
- 点击 container，确认 child package 出现且 console 无 error。

### 10.4 监控观察点

- 浏览器 console error。
- React Flow DOM node/edge count。
- container 展开前后节点数量变化。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只覆盖 structural layer overview 的 container 基础能力。
- 需补充事项: 后续继续做 UA 动画、container 内局部布局、自动 zoom expansion 和更完整交互。
