# S2b 前端交付

> 终验回填（2026-07-15）：五批 commit 合入 main 并部署；`npm run gate` 全绿（含 ST smoke 4/4）；frontend-verify 症状级验收 8 项中 7 项 ✅、抽屉 in-situ 截图留 S4 补（详见 04）。S2b 闭环。

## 交付结构

### API 契约与类型

- `openapi/openapi.yaml`
- `src/lib/api-types.gen.ts`
- `src/lib/api/domains/paradigms.ts`
- `src/lib/api/types/paradigms.ts`
- `src/lib/api/index.ts`
- `src/lib/api/types/index.ts`

封装范式列表/详情/更新、历史版本/冻结、反链增删查及资产反查状态。

### 共享视图与灵魂条

- `src/components/paradigms/ParadigmSoulStrip.tsx`
- `src/components/paradigms/ParadigmMarkdown.tsx`
- `src/components/paradigms/ParadigmOriginBadge.tsx`
- `src/components/paradigms/paradigm-ui.ts`
- `src/components/paradigms/index.ts`
- `src/__tests__/components/paradigm-soul-strip.test.tsx`

`ParadigmSoulStrip` 同时承载完整条与紧凑簇，包含三态、重试轮询、就地分节抽屉、证据内链和 S4/S5 disabled 占位。

### 挂载点

- `src/app/(dashboard)/codesets/[id]/layout.tsx`：codeset 详情头部 meta 行下，完整条。
- `src/components/studio/CanvasPane.tsx`：非 spacePath 文档编辑头部，紧凑簇。
- `src/modules/diagram-sets/pages/detail-page.tsx`：图集详情头部，紧凑簇。

挂载仅增加异步展示，不改动 Studio 生成与保存流程。

### 范式模块与详情

- `src/modules/paradigms/manifest.ts`
- `src/modules/paradigms/runtime.ts`
- `src/modules/paradigms/model.ts`
- `src/modules/paradigms/pages/detail-page.tsx`
- `src/modules/paradigms/components/ParadigmEditForm.tsx`
- `src/modules/paradigms/components/ParadigmEditGate.tsx`
- `src/app/(dashboard)/paradigms/[id]/page.tsx`
- `src/__tests__/components/paradigm-detail-edit-confirmation.test.tsx`
- 模块注册与测试的相关变更。

模块是 route-only，不贡献顶层导航。详情页包含分节 Markdown、版本切换、元信息、按资产类型分组的反链、四字段 PATCH 编辑、系统出身确认、冻结和 `.md` 导出。

### My Assets 范式货架与 i18n

- `src/modules/paradigms/pages/list-page.tsx`
- `src/app/(dashboard)/paradigms/page.tsx`
- `messages/zh.json`
- `messages/en.json`

货架卡片显示名称、target_kind、出身、关联数、当前版本和更新时间；提供类型/出身筛选与 S5 disabled 空态。

## 契约适配说明

- 现有范式身份响应未直接给出「当前版本号」；前端以冻结快照的最高版本及其与 live body 的一致性推导展示版本。
- links 响应不含资产展示名；详情页按资产类型补查名称和跳转路径。
- 证据中的 `/documents/{id}` 链接在渲染层规范化为本仓已有的 `/doc-collections/{id}` 路由。
- owner-only by-asset 查询返回 404 时，灵魂条不渲染，避免在非拥有者页面上伪装为提炼失败。

## 设计疑义

1. 本仓当前无统一的 My Assets 资产管理壳，Studio 是创作能力而非资产目录。本切片因此用 route-only `/paradigms` 承载 My Assets 范式类目，不新增顶层导航；未来如引入统一资产壳，应将该页并入。
2. 当前 API 需通过快照推导 live body 的版本号；若后续契约增加 current_version_no，前端应改为直接消费。

上述两点仅记录现状与适配边界，本切片未扩大范围修改导航信息架构或后端契约。

## 验证结果（待回填）

- SoulStrip 定向 Vitest：✅ 1 file / 4 tests 通过。
- 详情编辑确认 Vitest：⏳ 待主代理回填。
- 模块注册 Vitest：⏳ 待主代理回填。
- `npm run gate`：⏳ 待主代理回填。
- 真实页面/视觉终验：⏳ 待主代理回填。

## 提交结果（待环境解锁）

实施计划按「API 域与类型 / SoulStrip 与挂载 / 详情页 module / 货架与 i18n / 任务文档」分批提交，提交正文使用中文并带 footer `task: 202607142230-paradigm-bilink-redesign`。

当前 worktree 对应的 Git 元数据目录不可写，已阻止 `git add`；未虚构 commit，未 push。

## S4b Composer 双选用器与「参照中」交付（2026-07-15）

### 交付结构

- Composer registry / chips：`src/components/composer/` 中的 types、candidate catalog、paradigm registry、serializer、MentionPopover、ReferenceTray、Composer 与 ReferenceBrowserModal。
- 请求接线：`src/components/doc-workbench/`、`src/components/studio/AiPanel.tsx`、`src/lib/studio/{docCreation,drawAgent,drawConversations}.ts`、`src/lib/api/domains/{docCreation,generation}.ts`。
- 参照可见性：`src/components/paradigms/ResolvedReferencesIndicator.tsx` 及 doc workbench、Studio draw/doc、generation run detail 三类挂载点。
- 共享货架卡：`src/components/paradigms/ParadigmShelfCard.tsx`，`/paradigms` 货架与完整选用模态共用。
- 契约与类型：`openapi/openapi.yaml`、`src/lib/api-types.gen.ts`、doc-creation / generation / paradigms 手写类型适配。
- 双语与验证：`messages/{zh,en}.json`、Composer / indicator / API / studio 相关 Vitest，以及 `e2e/studio-st/COVERAGE.md` 的 P-REF-1 症状登记。

### 接线摘要

1. Doc / Draw registry 显式 opt-in 「范式 · 你拥有的」与「资产 · 沿双链取其范式」；Cody、`/` 命令和既有 arm-the-turn 语义未接入/未改动。
2. asset chip 保留 `assetKind` 与 by-asset `total`；wire serializer 只输出 `{kind:"paradigm",id}` 或 `{kind:"asset",asset_kind,id}`，不泄漏 label / count / legacy references。
3. Doc workbench 与 Studio Markdown 的 Create Plan 生产请求已持久化 `paradigm_references`；DrawAgent 每轮 SSE（含重试）携带同一契约，并消费 `references.resolved`。
4. Update Plan PATCH 与直接 generation run POST 的 transport/type/OpenAPI 已接入字段；仓内当前没有这两个 create/update 产品调用面，未伪造第二次 PATCH 或新建超范围 UI。
5. 生成中以已选 chip 显示解析中摘要；服务端 resolved 到达后切换为实际数量与详情列表，无引用时组件返回 `null`。
6. 完整选用模态提供范式/资产两 tab、搜索与卡片网格；选中回填原 Composer chip，其他既有引用仍可从次级入口打开原 BrowseModal。

### 疑义与边界

1. 仓内无 Update Plan 产品调用方；现有两条文档流都是 Create 后立即 Generate。若需端到端验证「显式 `[]` 清空」，需先定案 plan 编辑/恢复表面。
2. 仓内无 `generationApi.create` 产品调用方；run detail 只能显示 worker 写回的 `context_plan.resolved_references`。pending/running 且 resolved 尚未写回时，契约不含可供前端复原的 selected label 快照。
3. 资产候选的 N 只能逐项请求 by-asset，且共享 Composer 用数字索引维护高亮。为避免慢结果 prepend 后 Enter 误选，S4b opt-in 表面仍等待各 kind 完成后一次发布；该 N+1 延迟需后端 bulk count 契约或 identity-based keyboard navigation 才能根治。
4. `npm run gate` 的代码段全绿，但真实栈不可达导致 smoke fail-closed；全量 ST 同样停在 login fetch。本交付未操作 Docker，未跳过门禁。

### 提交状态

计划的四批为「registry 候选与 chips / 序列化与契约 / 参照可见性与发现面 / i18n 与文档」，均应带 footer `task: 202607142230-paradigm-bilink-redesign`。实际 `git add` 因 linked-worktree 管理目录只读失败：`Unable to create .../index.lock: Read-only file system`。未伪造 commit，未 push。

## 终验回填（2026-07-15）

S4b 五批合 main 部署；真实栈 gate + 全量 test:st（46+1 flaky）+ 注入链端到端（resolved_references 回投）+ @ 候选面板实拍全过。S4 完全闭环——用户现可在浏览器 @ 范式/@ 资产创作并见「参照中」。详见 04。

## S5b 圈选手创与融合画布交付（2026-07-15）

- 契约：`/paradigms/draft`、`/paradigms/fuse/draft` 与扩展 Create OpenAPI / generated types；`api.paradigms` 新增 `createDraft`、`createFusionDraft`、`create`。
- 圈选画布：codeset、文档、图集列表只在显式圈选态增加多选和底部「✦ 提取范式」栏，统一落 `/paradigms/draft`；画布左侧源参考流、顶部意图、可编辑 AI 草稿，保存以 `manual` 双链创建并跳详情。
- 融合画布：灵魂条抽屉和范式货架多选均接入 `/paradigms/fuse`；草稿冲突标注可见，继承链默认全选、可勾除，保存写入 `fusion-inherit` 与 source ids。
- 复用与约束：复用 `ParadigmOriginBadge` / `ParadigmShelfCard`，保持亮色和全局唯一 DOM id；未接入 `/` 命令、Cody、Market、迁移或符合度校验。
- 测试：`src/__tests__/components/paradigm-canvases.test.tsx` 覆盖手创、融合序列化与冲突标注；`fusion-paradigm-canvas.test.tsx` 覆盖默认全选、勾除与 `fusion-inherit` 保存负载。
