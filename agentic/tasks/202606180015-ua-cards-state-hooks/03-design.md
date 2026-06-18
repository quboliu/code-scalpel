# 03 方案设计

## 文档信息

- Task ID: 202606180015-ua-cards-state-hooks
- 需求标题: Cards 视图交互状态层拆分
- 日期: 2026-06-18
- 负责人: Codex

## 1. 设计目标

- 把 Cards 视图交互状态拆成可组合 hooks。
- 保持现有 UI、视觉、数据契约和用户行为不变。
- 让后续 UA 全量功能接入时可以在明确状态边界上扩展。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 引入全局状态库 | 状态集中，可跨组件读写 | 本轮成本高，引入新依赖，容易过度设计 | 否 |
| B | 在 Cards 目录内抽本地 hooks | 不引入依赖，边界清楚，行为改动小 | 仍需主组件组合 hooks | 是 |
| C | 只继续拆 UI 组件 | 视觉拆分快 | 状态复杂度不降，后续仍会堆叠 | 否 |

## 3. 最终方案

### 3.1 方案说明

采用本地 hooks 分层：

- `useCardsNavigation`: 管理 active layer/package、选中节点、文件展开、节点点击和 reveal。
- `useCardsFilters`: 管理筛选状态、筛选面板、active 判断和筛选更新。
- `useCardsSearch`: 管理搜索 query、模式和打开状态。
- `useCardsPathFinder`: 管理路径弹窗、路径结果和高亮集合。
- `useCardsCodeViewer`: 管理代码查看 dock/modal 状态。
- `useCardsOnboarding`: 管理帮助/onboarding 打开、关闭和 localStorage。
- `useCardsKeyboardShortcuts`: 集中处理 Escape 与 `?`。

### 3.2 选择理由

- 不引入新依赖，符合当前代码结构。
- 让 `CardsGraphView` 保持为组装层，降低单文件状态复杂度。
- 每个 hook 都可以后续独立演进，例如路径说明、详情面板、搜索历史、快捷键帮助。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | 抽取 navigation/filter/search/path/code/onboarding hooks | AFK | — | 2,3 | TypeScript 构建 |
| S-2 | 主视图接入 hooks 并保持行为 | AFK | S-1 | 1,2 | Cards 浏览器冒烟 |
| S-3 | 部署与闭环验证 | AFK | S-2 | 1 | 3000 live 冒烟 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Cards 本地 hooks | 新增前端 hooks，不暴露公共 API |
| 代码（模块/接口级） | CardsGraphView | 从状态实现者变为状态消费者和 UI 组装者 |
| 接口 | 无 | 不改后端接口 |
| 配置 | 无 | 不改配置 |
| 部署 | frontend | 重建并部署 3000 |
| 文档 | task 文档 | 记录需求、现状、设计、验证与交付 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 无。

### 6.2 数据结构变更

- 无持久化数据变更。
- 前端内部可新增 hook 返回类型。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: 兼容。
- 前端兼容: Cards 现有行为保持。
- 数据兼容: 无影响。
- 部署兼容: 只需重建 frontend。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| hook 依赖遗漏 | 交互状态不刷新 | TypeScript、lint、真实浏览器冒烟 | console error、DOM 状态 |
| reset 逻辑遗漏 | 路径/筛选状态残留 | 保留 filter/slice reset 语义 | 路径弹窗和高亮 |
| onboarding 影响验证 | 首次会话拦截点击 | 冒烟脚本按真实用户路径关闭 onboarding | 截图与 DOM |

## 9. 回滚方案

### 9.1 回滚条件

- Cards 页面无法加载。
- 核心交互失效。
- Map/Cards 切换失效。

### 9.2 回滚步骤

1. 回滚本任务提交。
2. 重新构建 frontend。
3. 重启 3000 frontend 容器。

### 9.3 回滚影响

- 只影响本轮 Cards 前端重构。

## 10. 验证方案

### 10.1 构建验证

- `NEXT_TELEMETRY_DISABLED=1 npm run build`

### 10.2 测试验证

- `npm run test -- ua-cards-model geojson-api`

### 10.3 冒烟验证

- Cards 页面打开，节点和边渲染。
- 搜索存在。
- 筛选面板可打开。
- 路径弹窗可打开。
- Map/Cards 可切换。
- 代码查看可打开。
- `?` 可打开 onboarding。

### 10.4 监控观察点

- 浏览器 console error。
- HTTP 200。
- Docker frontend 容器状态。

## 11. 设计结论

- 是否可实施: 是。
- 实施边界: 仅 Cards 前端交互状态层。
- 需补充事项: 无。
