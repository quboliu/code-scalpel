# 01 需求分析

## 文档信息

- Task ID: 202605152221-graph-react-flow-migration
- 需求标题: 把图谱模块画布层从 G6 canvas 切换到 React Flow，落地原型那种信息卡片节点 + Layer Container + ELK 布局
- 日期: 2026-05-15
- 负责人: utm
- 关联任务: [202605151353-graph-understand-anything-fusion](../202605151353-graph-understand-anything-fusion/05-delivery.md)（已完成 chrome 工作 P1/P2/P3/P5，已 revert P4）

## 1. 需求背景

### 1.1 业务背景

上次任务（融合 Understand-Anything 原型到知识图谱模块）按"折中路径"在 G6 canvas 上做了 5 个阶段。交付后用户当面指出方向偏了：**真正欣赏的是原型那种节点呈现方式、节点排布方式、节点布局方式**——不是黑金主题、侧栏、键盘快捷键这些 chrome。

调研后确认：
- 原型的"节点本体"是 React JSX 写的信息卡片（180-220px、左侧 3px 色条、类型徽章、衬线大字标题、AI summary 描述）
- 原型的"节点排布"是 Layer Container 自动聚合（按文件夹路径或 Louvain 社区分组）
- 原型的"节点布局"是 ELK 算法做层级化避免重叠的有美感布局
- 这些都是 React Flow + DOM 节点的能力，G6 canvas 想模拟的工程量 ≈ 在 React Flow 上重做一次

### 1.2 触发原因

用户原话：「我要求的是要人家的那种节点排布方式，节点布局方式，节点呈现方式，这个是我重中之重需要的。」

### 1.3 当前痛点

- 上次 P4 在 G6 canvas 上做的"换颜色 / 加金棕光晕"完全没解决用户真正在意的"信息卡片视觉"
- G6 canvas 无法画 DOM 卡片，要硬扛得用 G6 v5 的 HTML 节点（性能未知、混合渲染要踩坑）
- 我们要 future-proof 到"成千上万节点"，但原型自己的极限测试也只到 3000——关键不是引擎，是 LOD 范式（Layer + Container 折叠 + Detail Level + Persona 过滤）

## 2. 目标与非目标

### 2.1 目标

- **7 天内拿出第一版能看的节点**——用户原话定的窗口
- 切换画布层到 `@xyflow/react`，移植原型的 7 个节点组件 + ELK 布局 + 容器聚合
- **保留上次任务的 chrome 工作**：P1 主题 / P2 Info\|Files 侧栏 / P3 CodeViewer + 快捷键 / P5 衬线 H1。这些不依赖渲染引擎，新画布接上去就是
- **双引擎并存**：默认进入 React Flow 新视图；`?engine=g6` 让 city-map / Snapshot Diff / CFG / 热力图 / Bookmark / Insights 等旧深度功能仍可访问
- **LOD 范式优先级 > 引擎选择**：默认视图永远显示 50-200 个聚合卡片（layer container 或 cluster 大盒子），用户按需"钻进去"，永远不出现"1 万节点同屏铺开"的反模式

### 2.2 非目标

- 不做 WebGL 远景兜底（Phase B 留作后续 P0-P1，等真到 10000+ 节点级再做）
- 不删除既有 G6 KGGraphRenderer（保留作为 `?engine=g6` 路径的渲染层）
- 不动后端任何接口
- 不重做上次 P1/P2/P3/P5 已完成的 chrome（除非有冲突）
- 不实现原型的 Tour / Persona（v1 暂不做，留 v2）
- 不做手机端适配
- 不实施自研引擎方案（已评估：3-6 个月工期、且大概率做不出比 React Flow 更稳）

## 3. 输入与输出

### 3.1 输入

- 用户输入：图谱页面交互（点选节点、点击 container 展开 / 折叠、切换 Layer Tab、缩放 / 平移、搜索、过滤、ThemePicker）
- 系统输入：现有 `api.graph.get`（KGNode + KGEdge）。新增前端派生：layer 检测 / container 聚合 / ELK layout
- 依赖输入：`@xyflow/react`、`elkjs`、`graphology`、`graphology-communities-louvain`

### 3.2 输出

- 页面输出：
  - 默认 `/codesets/[id]/graph` → React Flow 新视图
  - 顶部 Layer Tabs（自动检测的架构层切换条）
  - 画布：信息卡片节点 + 容器节点 + 折叠 / 展开
  - `?engine=g6` 兜底通道，回到旧 G6 渲染
- 数据输出：无新增持久化；layer / container / ELK 全部前端派生
- 日志输出：无新增

## 4. 影响范围

### 4.1 涉及模块

- `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx`：渲染层切换（默认走新 React Flow，`?engine=g6` 走旧 KGGraphRenderer）
- 新增 `web/app/src/app/(dashboard)/codesets/[id]/graph/_components/v2/`：React Flow 节点组件 + GraphView + Layer Tabs + Container 状态
- 新增 `web/app/src/app/(dashboard)/codesets/[id]/graph/_lib/v2/`：containers.ts（文件夹/Louvain 聚合）+ layerDetector.ts（架构层启发式）+ elkLayout.ts（ELK 适配器）+ edgeAggregation.ts
- `package.json`：新增 4 个依赖
- 既有 G6 KGGraphRenderer、city-map / Snapshot / CFG / 热力图 / Bookmark / Insights 全部保留不动

### 4.2 涉及接口

- 无后端接口变更

### 4.3 涉及配置

- `package.json` +4 deps：`@xyflow/react`、`elkjs`、`graphology`、`graphology-communities-louvain`
- `tailwind.config.js` 复用 P1 主题 token，无需新增

### 4.4 涉及数据/存储

- 无；layer / container / ELK 全部前端派生

### 4.5 涉及部署/运维

- 跟随主仓 docker-compose frontend 重 build；与 Docker frontend 容器同步
- 包体积预估增加 ~400KB（React Flow + ELK + graphology），相对可接受

## 5. 约束条件

- **时间约束**：7 天（用户口头确定）
- **技术约束**：必须 Next 14 + React 18 + Tailwind v3。`@xyflow/react` v12 兼容 React 18，验证过；`elkjs` 是 WASM/JS 双形态，能跑
- **兼容性约束**：
  - `?engine=g6` 让旧用户仍能访问 city-map / Snapshot / CFG 等老能力
  - `?legacy=1` 仍然回退亮色主题（上次任务的回滚通道）
  - i18n 体系不变
- **数据规模约束**：当前生产 ≤500 节点；future-proof 到 3000-5000；超过 5000 走 Phase B WebGL 兜底（本次不实施）

## 6. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| `@xyflow/react` v12 与 Next 14 SSR 兼容性踩坑 | dev 起不来 / hydration mismatch | 中 | Day 1 spike 用 `'use client'` + dynamic import 隔离，验证 SSR 安全 |
| elkjs 在浏览器 worker 里跑（避免阻塞主线程）配置 | 大图布局卡 | 中 | 用原型的 `layout.worker.ts` 模式参考实施；spike 阶段先单线程跑通，再上 worker |
| 双引擎并存的状态同步：selectedNodeId / Sidebar 等如何在两套渲染下都生效 | bug 风险 | 中 | 状态层独立于渲染层；selectedNodeId / detail 等放在 page 顶层，两个引擎都读它 |
| ELK 布局慢（3000 节点可能 5-10s）| 用户感觉卡 | 中 | 加 loading 指示；后续 worker 化；首屏 fitView 之后用户操作不再触发整体重排 |
| Layer 检测启发式（按文件夹 / 关键字）在我们 Go codebase 上不够准 | 分组不对 | 高 | 启发式 → 用户可手动调整 → 后续接 LLM | 当前阶段先用文件夹路径 + Louvain 兜底，不接 LLM |
| 包体积 +400KB 拖慢 LCP | LCP 回退 | 低 | React Flow 主框架 `dynamic import`；ELK 仅大图模式才加载 |
| 用户对 layer / container 的命名 / 聚合粒度不满意 | 需要返工 | 中 | Day 4 接业务数据后立即截图给用户看；提供"按文件夹 / 按社区 / 不分组"三档切换 |

## 7. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 7 天内拿出第一版能看的节点 | Day 7 截图：在 go-etcd / gin 真实数据上呈现"原型那种"信息卡片节点 |
| AC-2 | 信息卡片视觉 | 每个节点：左 3px 色条 + 类型徽章 + 衬线大字标题 + AI summary 描述 + 复杂度小字。180-220px 宽 |
| AC-3 | Layer 容器分组 | 节点按检测到的 Layer 或 Container 自动包在半透明大盒子里，盒子可折叠/展开 |
| AC-4 | ELK 布局 | 节点不重叠、有层级感、边走斜线/折线、整体观感接近原型截图 |
| AC-5 | 性能（中等规模）| 1000 节点 fixture 在 chrome 上首屏 ≤ 3s、缩放 / 平移 ≥ 30fps |
| AC-6 | 性能（大规模 sanity）| 3000 节点 fixture：折叠态 ≥ 50fps；全部展开 ≥ 25fps（用户不会真这么用，但要 sanity） |
| AC-7 | 双引擎并存 | 默认 React Flow；`?engine=g6` 立即切回旧 G6 视图（city-map / Snapshot / CFG 等照常） |
| AC-8 | 旧 chrome 100% 沿用 | P1 主题 / P2 Info\|Files 侧栏 / P3 CodeViewer + 快捷键 / P5 衬线 H1 都正常工作 |
| AC-9 | 真实业务数据可用 | go-etcd-v3.5.16 / gin-v1.10.0 两个项目都能在新引擎下打开并交互 |

## 8. 结论

- 是否进入现状分析：是
- 需确认事项：无（用户已明确"按 Phase A 推进，revert P4，保留 P1/P2/P3/P5 chrome；React Flow + 原型 LOD 范式上车"）
- 是否存在阻塞：否
