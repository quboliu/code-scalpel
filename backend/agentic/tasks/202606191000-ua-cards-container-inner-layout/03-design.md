# 03 方案设计

## 文档信息

- Task ID: 202606191000-ua-cards-container-inner-layout
- 需求标题: Cards container 内部布局升级
- 日期: 2026-06-19
- 负责人: Codex

## 1. 设计目标

- 把 expanded container 从“全图覆盖框”升级成“有内部局部布局的父容器”。
- 保持当前可见拓扑和边投影的统一逻辑。
- 为后续 UA 动画、缓存、自动展开打基础。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 仅扩大 frame，不改 child 坐标 | 改动最小 | 仍不是 container 内部布局 | 否 |
| B | child 绝对坐标重排到 frame 内但不设 parentId | 视觉改善 | 语义仍不是父子节点，后续动画/extent 难做 | 否 |
| C | child 使用 parentId + extent + 相对坐标 | 语义接近 UA，后续可扩展 | 需要处理尺寸和边兼容 | 是 |

## 3. 最终方案

### 3.1 方案说明

- 为 expanded container 计算内部网格布局：
  - header 区域固定保留；
  - child package 以稳定排序铺在 container 内；
  - container 宽高根据 child 数量、card size、gap 和 padding 计算；
  - child position 改为相对 container 左上角；
  - child node 设置 `parentId=container.id` 与 `extent='parent'`。
- 折叠状态保持上一轮逻辑。
- 边投影保持上一轮逻辑：expanded child 显示真实 child endpoint，collapsed child 显示 container endpoint。

### 3.2 选择理由

- UA 源码也是 expanded container 保留父容器并 materialize child。
- parent/extent 是 React Flow 的原生语义，比 CSS 叠层更干净。
- 内部布局纯函数可测，不依赖 DOM 实测。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 纯函数内部布局 | AFK | — | US-1, US-4 | 单测断言尺寸和相对坐标 |
| S-2 | React Flow parent/extent 接入 | AFK | S-1 | US-1, US-2 | 组件冒烟和截图 |
| S-3 | 边投影回归 | AFK | S-2 | US-3 | 单测所有端点可见 |
| S-4 | 部署验证 | AFK | S-3 | 全部 | 3000 live 冒烟 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | expanded child layout helper | 计算 container 尺寸和 child relative position |
| 代码（模块/接口级） | React Flow parent/extent | expanded child 挂到 container 内 |
| 测试 | layer container 单测扩展 | 覆盖 parentId、bounds 和边端点 |
| 部署 | 前端部署 | 更新 3000 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 无。

### 6.2 数据结构变更

- 不改业务数据；前端 React Flow node 增加运行时 `parentId`、`extent`。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 是。
- 前端兼容: 仅 structural layer overview 受影响。
- 数据兼容: 无持久化变更。
- 部署兼容: 只需重新部署前端。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| child 相对坐标错误 | 展开后节点不可见 | 单测 bounds，live 截图 | DOM node count 与截图 |
| parent/extent 影响 edge 渲染 | 边路径异常 | 保留边端点投影测试，live 冒烟 | edge count 与 console error |
| container 尺寸过大 | 图面拥挤 | 控制最大列数和间距，后续再做 zoom 展开 | 截图视觉密度 |

## 9. 回滚方案

### 9.1 回滚条件

- 展开 container 后节点不可见、页面报错、或 Cards layer overview 无法操作。

### 9.2 回滚步骤

1. 回滚本任务 commit。
2. 重新部署前端。
3. 冒烟验证 Cards 视图。

### 9.3 回滚影响

- 回到上一轮基础 container 行为。

## 10. 验证方案

### 10.1 构建验证

- `npm run build`

### 10.2 测试验证

- `npm test -- ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-detail-level.test.tsx`
- `npm test -- ua-cards-layer-containers.test.ts ua-cards-containers.test.ts ua-cards-model.test.ts ua-cards-navigation-history.test.ts ua-cards-parity-smoke.test.tsx ua-cards-detail-level.test.tsx ua-cards-zoom-expand.test.ts`

### 10.3 冒烟验证

- 打开 3000 Cards 视图。
- 进入 Shared Packages layer。
- 点击 container，确认 child package 有 parent container，截图非空白，console error 为 0。

### 10.4 监控观察点

- DOM 中 expanded container count。
- child package `parentId`/position 是否符合预期。
- console error。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 只升级 expanded container 内部布局。
- 需补充事项: 后续继续实现 layout cache、动画和自动 zoom expansion。
