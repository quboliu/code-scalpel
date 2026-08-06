# 05 交付总结：Phase C1 — Article/Diagrams 自动汇聚 codeset Space 内容（只读）

## 变更说明

实装 Phase C1 只读汇聚：在 `/doc-collections` 和 `/diagram-sets` 两个资产视图下方追加「来自我的 codeset」分组，汇聚用户在任意 codeset Space 存放的 markdown / 图文件。所有改动均为 additive，不触碰现有逻辑。

## 已完成项

### 后端

- `pkg/api/space/service.go`：新增 `ListMyFiles(ctx, userID, ListMyFilesParams) (*ListMyFilesResult, error)`，owner-scoped，跨项目 JOIN projects 取 project_name，按 `updated_at` 倒序，分页，支持 `kinds` 过滤和 `name ILIKE` 模糊搜索，软删除行自动排除。
- `pkg/api/space/handler.go`：新增 `ListMyFiles` handler；在 `RegisterRoutes` 里注册 `GET /space/my-files`（不带 `/projects/:id` 前缀，顶层路由）。handler 从 JWT 取 userID，解析 `kinds`（逗号分隔）、`q`、`page`、`page_size`。
- `pkg/api/space/service_my_files_test.go`：4 个单测（sqlite 内存库）——owner 隔离、kind 过滤、跨项目 + project_name 填充、软删除排除。

### 前端

- `web/app/src/lib/api.ts`：新增 `SpaceFileItem` 和 `SpaceMyFilesResult` 类型；新增 `api.space.listMyFiles(params)` 调用 `GET /space/my-files`。
- `web/app/src/app/(dashboard)/doc-collections/page.tsx`：导入 `SpaceFileItem`；增加 `spaceMarkdownQuery`（只读，不影响现有查询）；追加 `<SpaceFilesSection>` 组件在 articles tab 末尾；新增 `SpaceFilesSection` 函数组件（只读展示，卡片点击跳 `/codesets/[project_id]/space`）。
- `web/app/src/app/(dashboard)/diagram-sets/page.tsx`：导入 `useQuery`、`api`、`SpaceFileItem`、`Skeleton`、`useRouter`、`Layers`；增加 `spaceDiagramQuery`；在 `<main>` 末尾追加 Space 图文件分组卡片（点击跳 codeset space）。
- `web/app/src/lib/i18n.tsx`：新增 `assets.fromCodesets` / `assets.fromCodesets.empty` / `assets.fromCodesets.openCodeset` 中英文案。

## 验证结果

- `go build ./...` 无输出，通过。
- `go test ./pkg/api/space/...` 全部 PASS（含 4 个新测试）。
- `npx tsc --noEmit` 无输出，通过。

## TODO（留 C2）

- `// TODO(phase-c2): lazy promotion / codeset↔Document 绑定` —— Space 文件单独发布到 Market / 绑范式 / 单独 fork 时，建背靠 Space 文件的 Document 行（需 Document 加 `source_space_item_id`）。
- 深链跳转：当 codeset space 页面支持 `?path=xxx` 时，卡片点击可直接定位到具体文件（当前跳 space 根）。

## 闭环结论

Phase C1 完整闭环。三项验证全绿。不动 DB schema、不动 Space 存储、不建 Document 行。回滚即删除新端点 + 前端两个分组。

---

# 附：Slice 3b/4 图范式收尾（S3b @图范式选择器 + S4 Market + Fork）

## 变更说明

实装图范式 ADR 0014 §三 Slice 3b/4：@图范式选择器接入 Draw 工作台；Market 纳入图范式卡片；图范式 Fork 功能（后端+前端）。

## 已完成项

### 后端

**S3b engine 过滤**
- `pkg/api/diagramparadigm/service.go`：`ListParadigms` 签名加 `engine string` 参数，非空时加 WHERE 条件（@图范式选择器按引擎过滤）。
- `pkg/api/diagramparadigm/handler.go`：`ListParadigms` handler 读取 `c.Query("engine")` 透传 service。

**S4 Fork**
- `internal/models/diagram_template.go`：`DiagramTemplate` 加 `ForkedFromTemplateID *uuid.UUID`（幂等迁移，加法演进）。
- `pkg/api/diagramparadigm/service.go`：新增 `ForkParadigm(userID, srcTemplateID)`：
  - 只允许 fork public/system 图范式；非 public → ErrDiagramTemplateNotFound（404，防信息泄漏）。
  - 幂等校验：同一用户对同一源已 fork → ErrForkAlreadyExists（409）。
  - 事务：创建新 owned private 图范式 + v1 版本（body 拷贝源默认版本）+ 设 default_version_id + 记 ForkedFromTemplateID。
- `pkg/api/diagramparadigm/handler.go`：新增 `ForkParadigm` handler + 路由 `POST /diagram-paradigms/:id/fork`；错误映射（404/409/500）。

**S4 Market 纳入图范式**
- `pkg/api/market/dto.go`：新增 `AssetTypeDiagramParadigm = "diagram_paradigm"`。
- `pkg/api/market/service.go`：新增 `listPublicDiagramParadigms`（visibility='public' AND status='active'）+ `diagramParadigmToAsset`；`ListAssets` 聚合新类型。
- `pkg/api/market/handler.go`：`parseAssetType` 接受 `diagram_paradigm`；错误提示更新。

### 前端

**S3b @图范式选择器（AIChat）**
- `web/app/src/app/(dashboard)/workbench/draw/components/chat/AIChat.tsx`：
  - 新增 `selectedParadigm`/`paradigmPickerOpen`/`paradigms`/`paradigmsLoading` 状态。
  - 引擎切换时自动清空已选（防漂移前端闸）。
  - 打开 picker 时调 `api.diagramParadigms.list({ engine: engineId })` 按引擎过滤。
  - 已选态：chip（范式名 + Zap 图标 + X 清除）；未选态：`@图范式` 触发按钮；picker：下拉列表。
  - `doSubmit` 透传 `paradigmVersionId: selectedParadigm?.defaultVersionId`。

**S4 Market 图范式卡**
- `web/app/src/app/(dashboard)/market/page.tsx`：
  - `TYPE_OPTIONS` 加 `diagram_paradigm` 筛选项。
  - `kindIcon`：Palette 图标；`kindColorClass`：indigo 色阶。
  - `canFork = diagram || doc || diagram_paradigm`；`handleFork` 调 `api.diagramParadigms.fork`；409 → toast.info。
  - `openAsset` diagram_paradigm → 跳 `/diagram-sets`（图范式画廊 tab）。

**S4 画廊 Fork（DiagramParadigmWorkspace）**
- `web/app/src/components/diagram-paradigm/DiagramParadigmWorkspace.tsx`：
  - gallery 层加 `handleFork` + `forkingId`；success → invalidate 查询；409 → toast.info。
  - `DiagramParadigmCard` 新增可选 `onFork`/`isForking`；public/system 卡悬停显示「Fork」按钮。

**api.ts**
- `MarketAssetKind` 加 `'diagram_paradigm'`。
- `api.diagramParadigms.fork(id)`：`POST /diagram-paradigms/:id/fork`。

## 验证结果

- `go build ./...`：无输出，通过。
- `go test ./pkg/api/diagramparadigm/ ./pkg/api/market/`：全部 PASS（diagramparadigm 19 项含新增 5 项，market 1 项）。
  - 新增测试：`TestListParadigmsEngineFilter`（4 场景）；`TestForkPublicParadigmSucceeds`、`TestForkPrivateParadigmReturns404`、`TestForkIdempotent`、`TestForkSystemParadigm`。
  - Market 测试更新：total 8→10（新增 2 public paradigm），diagram_paradigm 类型过滤验证。
- `npx tsc --noEmit`（web/app）：无输出，通过。

## 闭环结论

S3b + S4 全部完整闭环。三项验证（go build / go test / tsc --noEmit）全绿。
- @图范式选择器：按引擎过滤列表 → 选中 chip → doSubmit 透传 paradigmVersionId → 后端防漂移（引擎一致性由 drawchat.Run() 处理）。
- Market：diagram_paradigm 卡片（仅 public；system 暂不混入，留 TODO 注释）。
- Fork 安全：private → 404（防信息泄漏）；重复 fork → 409；engine 复制；ForkedFromTemplateID 血缘记录。
