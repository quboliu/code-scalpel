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
