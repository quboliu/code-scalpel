# 01 需求分析：Phase C1 — Article/Diagrams 自动汇聚 codeset Space 内容（只读）

## 背景

当前 `/doc-collections` 页只列独立 Document，`/diagram-sets` 只列 DiagramSet。两者均未汇聚用户在 codeset Space 中存放的文件（`.md`、`.drawio`、`.gv` 等）。用户需要在两个资产视图里同时看到自己放在 codeset Space 里的内容，才能形成「codeset 是创作上下文」的完整体验（ADR 0013 混合存储路线）。

## 目标

Phase C1（只读汇聚，低风险，不动数据模型）：

- 新增 `GET /space/my-files` 端点：列当前用户跨所有项目的 Space 文件，owner-scoped，分页，按 `updated_at` 倒序。
- `/doc-collections` 文章视图追加「来自我的 codeset」分组，展示 Space markdown 文件。
- `/diagram-sets` 追加「来自我的 codeset」分组，展示 Space 图文件（graphviz/drawio/excalidraw/d2/svg）。
- 卡片点击跳转 `/codesets/[project_id]/space`。

## 非目标

- 不做 lazy promotion（C2）。
- 不建 Document 行、不做 codeset↔Document 绑定（C2）。
- 不动 DB schema、不动 Space 存储。

## 用户故事

- 作为用户，当我在某 codeset 的 Space 里写了 `.md` 文档，我希望在 `/doc-collections` 的文章视图里也能看到它，点进去跳转到 codeset Space 继续编辑。
- 作为用户，当我在 codeset Space 里存了 `.drawio` 或 `.d2` 图，我希望在 `/diagram-sets` 里也能看到，点进去跳转到 codeset Space 打开。

## 验收标准

- `go build ./...` 通过。
- `go test ./pkg/api/space/...` 通过（含新增的 4 个 owner 隔离 / kind 过滤 / 跨项目 / 软删除测试）。
- `npx tsc --noEmit` 通过。
- `GET /space/my-files?kinds=markdown` 只回调用者自己的 markdown Space 文件，B 用户看不到 A 用户的。
