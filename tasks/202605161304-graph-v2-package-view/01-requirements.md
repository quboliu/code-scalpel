# 01 需求分析 —— V2 加 Package 视图（默认）+ Layer 启发式降级为可选

## 文档信息

- Task ID: 202605161304-graph-v2-package-view
- 任务等级: A 级（常规任务）
- 日期: 2026-05-16

## 需求背景

用户在真人冒烟阶段提出：当前 V2 顶部 LayerTabs 的 5 个"层"（API Layer / Data Layer / Infrastructure Layer / Utility Layer / Entrypoints）是从启发式 `layerDetector.ts` 派生的（基于路径/包名/节点名关键字匹配），并非 Go 项目自身的结构。Go 项目天然就是 **module → package → file → function** 四层，对开发者来说一上来应该按这个原生层次去看，启发式分类应该让位。

经过设计对齐，确定方案：
- **默认视图**：按 Go 原生包结构组织。顶层 tab 是"模块下的一级包"（如 etcdserver / raft / mvcc / client / pkg / tools / tests / ...）
- **启发式 layer 不删**，降级为可选 view mode：URL 上加 `?view=layer` 切回
- **顶层 tab 聚合策略**：先剥掉模块前缀（如 `go.etcd.io/etcd/server/v3/`），按剥掉后第一段切；节点数 < 5 的小包合并为 "Other"
- **Container 派生**：进入某顶级包后，按"下一段子包"自动切

## 目标

- 在 LayerTabs 上提供 "📦 Packages" / "🏛️ Architecture" 二选一切换器
- 默认 Package 模式：顶层 tab 显示按模块路径派生的一级包，进入后 Container 按下一段子包分组
- Layer 模式（启发式）作为可选，URL `?view=layer` 进入；逻辑保持现状不变
- 切换状态持久化到 URL search param，刷新 / 分享 URL 时保留
- 同步更新 `docs/knowledge-graph-user-guide.md`

## 非目标

- 不动 _legacy/ 任何代码
- 不增加后端 API（完全前端派生）
- 不实现"3 段以上的多级包钻取"（顶层 → 子包 Container 已经够用；再细就让用户用 Search/Files）
- 不做 module 切换（默认就用所有节点最长公共前缀，单 module 项目天然合一）

## 输入输出

- 输入：现有 `KGNode` 列表 + `KGEdge` 列表（含 `qualified_name` / `file_path` / `package`）
- 输出：根据 viewMode 派生 `GraphGroup[]`（统一抽象），喂给 LayerTabs 渲染 + V2GraphView 选 Overview / Detail 时使用

## 影响范围

- 新增：`_v2/lib/packageDetector.ts`
- 新增：`_v2/lib/graphGroup.ts`（统一类型 GraphGroup，避免 LayerTabs/V2GraphView 直接依赖 LayerDef）
- 改造：`_v2/components/LayerTabs.tsx`（加 toggle + 改 props 类型）
- 改造：`_v2/components/V2GraphView.tsx`（双模式分支）
- 改造：`_v2/V2GraphPage.tsx`（URL state + handler 适配 + LayerDef.find 替换）
- 改造：`docs/knowledge-graph-user-guide.md`（同步说明）
- 不动：`_v2/lib/layerDetector.ts`（保留作为 layer mode 实现）
- 不动：`_v2/lib/containers.ts`（现有 commonPrefix + firstSegment 算法天然满足"按子包切 Container"，复用）

## 约束条件

- 不破坏现有 `?engine=g6` Legacy 切换
- 启发式 layer 行为完全保持不变，只是不再默认
- viewMode 切换时必须清空 activeLayerId（因为 id namespace 不通用：`layer:api` vs `pkg:etcdserver`）
- LayerTabs 显示宽度有限，顶层 tab 数量控制（小包合并 + 截断到 ~20 个）

## 风险点

- 非 Go 项目（如 Python/JS）的 `qualified_name` 格式可能不是 `/` 分隔 —— `containers.ts:getNodePathLike` 已经做了 `.` → `/` 转换，但对真包路径可能误判。需在 packageDetector 里做防御。
- 单 module 路径的最长公共前缀可能把"模块名 + 第一段子包"也吃进去，导致剥掉之后第一段直接是 leaf（如所有节点都在 `go.etcd.io/etcd/server/v3/etcdserver/...`）。需要保留至少一段 `/` 让顶层 tab 有意义。
- v3、v4 等 Go module 版本路径段（`/v3/`）会污染分组 —— 加正则过滤。

## 验收标准

- 默认进入 `/codesets/<id>/graph`（URL 不带 view 参数）→ 顶层 tab 显示包名而非启发式层名
- LayerTabs 左侧出现 📦 / 🏛️ 二选一切换器
- 点击 🏛️ → URL 变成 `?view=layer`，tab 切回 API Layer / Data Layer / ... 等启发式层
- 点击 📦 → URL 变成 `?view=package` 或裸 URL，tab 切回包视图
- 切换 viewMode 时，原先选中的 activeLayerId 自动清空（回到 Overview）
- 进入任意顶级包 → Container 自动按子包切（截图与设计 mock 一致）
- 顶级包数量 > 阈值时，节点数 < 5 的小包合并为 "Other"
- `next build` 通过；chromium 截图验证包视图与切换功能
- 用户文档同步更新
