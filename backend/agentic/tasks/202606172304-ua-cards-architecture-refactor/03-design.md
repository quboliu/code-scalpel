# 03 方案设计

## 文档信息

- Task ID: 202606172304-ua-cards-architecture-refactor
- 需求标题: Cards 视图全量接入 Understand Anything 的架构重整
- 日期: 2026-06-17
- 负责人: Codex

## 1. 设计目标

- 把 Cards 从“单体功能验证页”升级为“可持续接入 UA 全量能力的工作台架构”。
- 保持现有功能不回退。
- 为后续功能提供稳定模块边界，降低并发开发冲突。
- 把性能、布局缓存、异步能力、可验证性纳入设计，不做补丁式堆叠。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 在当前 `CardsGraphView.tsx` 继续补功能 | 短期最快 | 单文件继续膨胀，后续不可维护 | 否 |
| B | 一次性全面替换为 UA 源码结构 | 表面接近 UA | 数据模型不匹配，改动过大，回归风险高 | 否 |
| C | 建立 parity matrix 和模块边界，薄切片重构，逐步接入 UA 功能 | 可控、可验证、可并行 | 需要更多前期设计 | 是 |

## 3. 最终方案

### 3.1 方案说明

采用“先架构地基，后功能接入”的方式。

目标分层：

```text
cards/
  app/                # Cards 工作台编排：shell、provider、全局状态入口
  components/         # 纯 UI 组件：header、search、sidebar、modal、nodes
  features/           # 功能块：filter、path-finder、code-viewer、tour、diff、export、theme、keyboard
  graph/              # React Flow 图层、可见图派生、边投影、节点装饰
  model/              # 本项目图谱数据到 Cards domain model 的适配
  layout/             # ELK/force/layout cache/worker 相关
  i18n/               # locale 与语言切换
  docs/               # UA parity matrix 或本任务文档引用
```

首个代码切片不要求一次搬完目录，而是先抽出最关键、低风险的边界：

- `types.ts`: Cards UI 层共享类型，避免组件循环。
- `components/CardsShell.tsx`: header、search、main、sidebar、modal 插槽的工作台外壳。
- `features/filter/`、`features/path-finder/`、`features/code-viewer/` 后续逐步迁移。
- 保留当前 `CardsGraphView` 作为编排入口，但开始把纯 UI 与文档矩阵移出。

### 3.2 选择理由

- 可保持当前功能不回退。
- 抽出边界后，后续 Export/Theme/Diff/Learn 可以并行做。
- 与 UA 源码结构对齐，但不盲目复制其数据加载和 token gate。
- 适合后续接入专门后端 API 或布局 worker。

## 4. 实施切片

| 编号 | 切片标题 | 类型(AFK/HITL) | 被阻塞于 | 覆盖用户故事 | 独立验证方式 |
| --- | --- | --- | --- | --- | --- |
| S-1 | UA parity matrix + Cards 架构地基 | AFK | — | 3,4,5 | 文档 + 单测 + 构建 + 浏览器冒烟 |
| S-2 | 拆分 Search / Header / Sidebar / Modal shell | AFK | S-1 | 2,3,4 | 浏览器验证现有交互不回退 |
| S-3 | 完整 ThemePicker + theme engine | AFK | S-1 | 1,3 | 主题切换截图和持久化验证 |
| S-4 | ExportMenu 全量能力 | AFK | S-1 | 1,3 | PNG/SVG/JSON 导出验证 |
| S-5 | KeyboardShortcutsHelp + shortcut registry | AFK | S-1 | 1,3 | 键盘操作和 modal 验证 |
| S-6 | LearnPanel + persona / tour 正式化 | HITL | S-1 | 1,5 | UX 评审 + 浏览器验证 |
| S-7 | Diff overlay | HITL | S-1 | 1,5 | 需要确定 diff 数据来源 |
| S-8 | DomainGraphView / KnowledgeGraphView | HITL | S-1 | 1,5 | 需要确定领域聚类模型 |
| S-9 | Mobile layout | AFK | S-2 | 1,3 | 移动端 viewport 截图和 DOM 几何 |
| S-10 | Cards 专用后端契约 | HITL | S-1 | 4,6 | API 契约评审、后端测试 |

## 5. 变更点清单

| 类型 | 变更点 | 说明 |
| --- | --- | --- |
| 代码（模块/接口级） | Cards UI 开始拆分成可扩展模块 | 首片保持行为不变 |
| 文档 | 新增 UA parity matrix | 后续功能按矩阵推进 |
| 测试 | 保持现有 Cards 单测和浏览器验证 | 防止重构回退 |

## 6. 接口 / 数据结构 / 配置变更

### 6.1 接口变更

- 首个切片无后端接口变更。

### 6.2 数据结构变更

- 首个切片只做前端类型抽取，不改变后端数据。

### 6.3 配置变更

- 无。

## 7. 兼容性影响

- 向后兼容: `/graph?view=cards` 保持可用。
- 前端兼容: MapLibre 默认视图不变。
- 数据兼容: 继续使用现有 GeoJSON。
- 部署兼容: 继续使用现有 frontend 镜像和 compose 部署方式。

## 8. 风险评估

| 风险 | 影响 | 规避措施 | 监控点 |
| --- | --- | --- | --- |
| 重构回退现有交互 | 用户无法验收 Cards | 每次切片跑单测、构建和浏览器冒烟 | console error、DOM 状态、截图 |
| 模块拆分引入循环依赖 | 构建失败或 runtime 错误 | 类型集中到 `types.ts`，纯 UI 组件避免反向依赖 | Next build |
| 过早抽象 | 增加无用复杂度 | 只抽当前已有功能真实需要的边界 | 代码 diff 和 review |
| 文档矩阵过期 | 后续判断失真 | 每个 UA 功能切片必须更新 matrix | PR/提交检查 |

## 9. 回滚方案

### 9.1 回滚条件

- Cards 页面无法打开。
- Map/Cards 切换失效。
- 搜索、筛选、路径、代码查看任一核心能力明显回退。

### 9.2 回滚步骤

1. 回滚本任务提交。
2. 重新构建 frontend。
3. 部署上一版 3000 frontend。

### 9.3 回滚影响

- 只影响 Cards 架构地基改动，不影响默认 MapLibre 数据和后端服务。

## 10. 验证方案

### 10.1 构建验证

- `NEXT_TELEMETRY_DISABLED=1 npm run build`

### 10.2 测试验证

- `npm run test -- ua-cards-model geojson-api`

### 10.3 冒烟验证

- 打开 3000 `/graph`，切到 Cards。
- 检查 React Flow 可见、Filter/Path/Code Viewer 基础路径可用。
- 检查 console error 为 0。
