# 01 需求分析

## 文档信息

- Task ID: 202606172304-ua-cards-architecture-refactor
- 需求标题: Cards 视图全量接入 Understand Anything 的架构重整
- 日期: 2026-06-17
- 负责人: Codex
- 关联需求/工单: 对话需求，用户要求从架构层面完整、干净、可持续地接入 Understand Anything 全量功能

## 1. 需求背景

### 1.1 业务背景

当前项目已有 MapLibre 色块地图视图，也已有第一版 `view=cards`，用于把 package、file、symbol 和关系边用 Understand Anything 风格呈现。用户的长期目标是把 Understand Anything 的全量 UI 与交互能力接入本系统，但底层数据必须接入本项目的知识图谱。

### 1.2 触发原因

Cards 首版已经验证了方向，但实现开始向单文件堆叠演化。继续在 `CardsGraphView.tsx` 内堆 Export、Theme、Diff、Learn、Mobile、Keyboard 等功能，会导致维护成本、性能风险和并发开发冲突快速上升。

### 1.3 当前痛点

- Cards 视图核心组件过大，单文件承担状态、布局、渲染、弹窗、搜索、筛选、源码查看、路径查找和 onboarding。
- CSS 单文件过大，主题、布局、节点、面板、弹窗样式未分层。
- 状态管理以组件内 `useState/useMemo/useCallback` 为主，难以支撑全量 UA 功能。
- UA parity 缺少正式矩阵，无法逐项判断哪些能力已对齐、哪些仍缺失。
- 后续功能如果继续就地补丁，会形成不可维护的“功能堆”。

## 2. 目标与非目标

### 2.1 目标

- 建立 Cards 全量接入 UA 的长期架构边界。
- 建立 UA parity matrix，作为后续功能补齐的事实清单。
- 首个代码切片先做结构性重整，拆出稳定模块边界，保持现有功能不回退。
- 支撑后续按模块接入 ExportMenu、ThemePicker、KeyboardShortcutsHelp、LearnPanel、Diff overlay、Domain view、Mobile layout、WarningBanner 等能力。
- 性能设计从一开始纳入：大图不能全量硬渲染，布局和展开需要缓存、局部化、可测。
- 并发设计从一开始纳入：后续多 agent 或多开发者可以按模块并行实现，不互相踩单体文件。

### 2.2 非目标

- 本切片不一次性补完所有 UA 功能。
- 本切片不改后端数据库结构。
- 本切片不改变默认 MapLibre 地图行为。
- 本切片不删除已可用的 Cards 功能。
- 本切片不引入新的大规模视觉 redesign；UI 表达继续以 UA 对齐为目标。

## 3. 用户故事

1. 作为代码图谱用户，我希望 Cards 视图逐步具备 Understand Anything 的完整工作台能力，以便用统一交互理解项目结构和关系。
2. 作为代码图谱用户，我希望现有搜索、筛选、路径、代码查看、视图切换功能在重构后不回退，以便继续使用当前已验收能力。
3. 作为开发者，我希望 Cards 视图有清晰模块边界，以便后续能独立开发 Export、Theme、Diff、Learn、Mobile 等功能。
4. 作为开发者，我希望状态、布局、渲染和数据适配分层，以便性能问题可以定位在明确层级，而不是在单体组件里猜测。
5. 作为维护者，我希望有 UA parity matrix，以便每一项“是否与 Understand Anything 一致”都有可追踪证据。
6. 作为系统维护者，我希望未来涉及 LLM 解说、差异分析、导览生成等异步能力时有缓存和并发控制设计，以便避免重复生成和请求风暴。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 以架构层面完整接入 Understand Anything，全量、干净、可扩展，不做补丁堆叠。
- 系统输入: 现有 Cards 视图、现有 Map GeoJSON、现有文件内容 API、现有前端构建与部署链路。
- 依赖输入: Understand Anything 开源源码，路径 `/home/quboliu/WorkSpace/Test/Understand-Anything/understand-anything-plugin/packages/dashboard/src`。

### 4.2 输出

- 页面输出: Cards 现有功能保持可用。
- 数据输出: 首个切片不新增后端数据。
- 文档输出: 任务文档、UA parity matrix、架构设计说明。
- 代码输出: Cards 目录结构重整，抽出可扩展模块边界。

## 5. 影响范围

### 5.1 涉及模块

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx`
- Cards 相关测试。

### 5.2 涉及接口

- 首个切片不新增外部 API。
- 继续复用 Map GeoJSON 与文件内容 API。

### 5.3 涉及配置

- 首个切片不改配置。

### 5.4 涉及数据/存储

- 首个切片不改数据库和持久化 schema。

### 5.5 涉及部署/运维

- 前端构建和 3000 部署需要验证。
- 不触碰数据库卷。

## 6. 约束条件

- 技术约束: 保持 Next.js + React Flow 现有技术栈；全量 UA 能力必须接入本项目数据，不直接依赖 UA 自有数据加载方式。
- 时间约束: 大任务拆成多个可验证切片，首片只做架构地基和不回退重构。
- 兼容性约束: `/graph` 默认 MapLibre 不变，`?view=cards` 保持可用。
- 安全/权限约束: 浏览器验证凭证只走环境变量，不落盘；不泄漏 token。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 重构引入功能回退 | 用户无法验证已有 Cards 功能 | 中 | 先做结构性提取，保持外部行为不变；用单测、构建和浏览器冒烟兜底 |
| 单次改动过大 | 难以 review 和回滚 | 中 | 按薄切片提交；本轮只建立地基，不一次性接完所有功能 |
| UA 语义与本项目数据不匹配 | 组件复制后无真实数据支撑 | 高 | 先建立适配层和 parity matrix，明确每项能力的数据来源 |
| 大图性能下降 | 浏览器卡顿 | 中 | 保留当前 symbol budget、可见图派生和 edge 投影；后续引入 worker/layout cache |
| 并发开发冲突 | 多人改同一大文件 | 高 | 拆分目录和组件，降低热点文件 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 架构文档 | 有明确的分层设计、切片计划和回滚方案 | 3,4,5 |
| AC-2 | UA parity matrix | 列出 UA 关键组件/能力、当前状态、差距和后续切片 | 5 |
| AC-3 | 行为不回退 | `/graph?view=cards` 可打开，Map/Cards 切换、搜索、筛选、路径、代码查看仍可用 | 1,2 |
| AC-4 | 模块边界 | Cards 核心不再继续把新增地基堆进单体；至少拆出 shell/types/parity 或等价结构 | 3,4 |
| AC-5 | 测试构建 | 相关前端测试通过，Next build 通过 | 2 |
| AC-6 | 真实前端验证 | 3000 或验证环境浏览器冒烟无 console error | 2 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无；用户已明确允许架构级重构和必要重写。
- 是否存在阻塞: 无。
