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
