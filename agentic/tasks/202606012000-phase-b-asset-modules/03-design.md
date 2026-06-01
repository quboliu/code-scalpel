# 03 方案设计：Phase B —— 资产模块「我的资产」化 + Bucket 收口

承接北极星 ADR 0013 + `CONTEXT.md` 资产模型簇。Phase A（范式 reconcile-merge + Market）已上线。本 Phase 收口 Phase A 遗留的**界面语义反转**：把顶层资产模块从「公共只读库 / 旧 Studio 聚合」**退回「我的资产管理（private/public，GitHub 式）」**，并把旧 `/studio` 聚合语义让位给「per-type 资产模块 + Bucket」。

## 一、现状问题（live 不一致）

- `/diagram-sets`：P-public 改成了「公共只读图库」（`scope=public` + readOnly drawer + 「去 Studio 创作」）。**应退回「我的图」**。
- `/doc-collections`：已是范式分支的**双视图**（文档 + 文档范式），偏管理；但**缺 per-doc private/public 切换**入口。
- `/skills`：已有 `visibility`（system/...）判定，基本是「我的 + 系统」。需确认 my-asset 框架 + 可见性切换。
- `/studio`：旧「跨类型聚合我的创作」页 + 顶导航项。新模型下**冗余**（per-type 资产模块已覆盖「我的」），公共浏览在 Market。**移除 /studio 导航**；Bucket（草稿盘藏 Workbench 背后）作为后续 UX 切片，本 Phase 先靠资产模块覆盖「我的草稿」。

## 二、目标 / 非目标

**目标**：
1. `/diagram-sets` → 我的图（owner-scoped，private/public，编辑/发布/下架），去掉公共只读框架。
2. `/doc-collections` 双视图 → 我的文档 + per-doc private/public 切换（复用已有 publish/unpublish）。
3. `/skills` → 确认/补齐「我的 skill + 系统 skill」my-asset 框架 + 可见性。
4. 移除 `/studio` 顶导航项（保留路由与后端不动，避免连带破坏；后续 Phase 再清理或改造为 Bucket）。

**非目标**（留后续 Phase）：Bucket 藏 Workbench 的网盘抽屉 UX；Article/Diagrams 跨 codeset Space 自动汇聚；codeset↔Document 绑定；统一 {owner,visibility} 重构；fork/reference 平台原语；图范式/表范式/表。

## 三、设计

### B-diag（后端 + 前端，可并行子块）
- 后端 `diagramset`：`ListFilter` 增 `scope=mine`（owner-scoped，`owner_id=caller AND source_kind<>builtin`，含私有草稿 + 已发布），mirror 现有 `scope=public`。
- 前端 `/diagram-sets`：传 `scope=mine`；文案改「我的图 / My Diagrams」；恢复编辑/重索引/删除（去 `readOnly`）；每张图加 **private/public 状态徽标 + 发布/下架按钮**（复用 `api.diagramSets.publish/unpublish`）；新建入口指回 `/workbench/draw`。

### B-doc（前端为主）
- `/doc-collections` 文档视图：确认 owner-scoped（我的文档）；每篇加 **private/public 徽标 + 发布/下架**（复用 `api.documents.publish/unpublish`）。范式视图保持。

### B-skills（前端为主，最小，可并行子块）
- `/skills`：确认显示「我的 + 系统」；若缺，加 owner/visibility 过滤 + 可见性切换。

### B-nav（前端，小）
- `top-navbar`：移除 `/studio` 项。保留 `/market`、资产模块项。

## 四、并行策略

- **B-skills** 自包含 → 派 codex 在独立 worktree 做。
- **B-diag**（后端 scope=mine + 前端）由我做（动后端，需把关）。
- **B-doc** + **B-nav** 由我做（前端，集中协调）。
- 各子块文件不重叠（diagramset / skills / doccollection / navbar 分属不同模块）。

## 五、验证

- `go build` + 相关包 `go test` + `tsc` 全绿。
- 隔离栈真实端点：A 建私有图→不进 Market/公共；A 发布→进 Market；`/diagram-sets?scope=mine` 只回我的、含私有草稿；B 看不到 A 私有图。
- puppeteer：`/diagram-sets`「我的图」可见私有+已发布+发布按钮；`/doc-collections` 双视图 + 发布按钮；`/skills` 我的+系统；导航无 /studio。

## 六、兼容/回滚

- 纯 additive（scope=mine 新增；前端页改动）+ 移除一个导航项；可独立回滚。
- 不动 DB schema。A 级。
