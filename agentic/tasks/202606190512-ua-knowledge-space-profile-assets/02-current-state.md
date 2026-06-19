# 02 现状分析

## 已有 Knowledge producer

- `pkg/api/graph/knowledge_graph.go` 输出 `/graph/knowledge`。
- `pkg/api/graph/knowledge_graph_semantic_loader.go` 已负责加载 Lexicon 和 Insights。
- `pkg/api/graph/knowledge_graph_semantic_assets.go` 已负责纯合并语义资产。

## Profile / Space 现状

- Profile Card 由 artifact track `profile` 生成，通常挂到 `ProjectSpaceItem`。
- Space 文档存在 `ProjectSpaceItem` / `ProjectSpaceRevision` 中。
- Space API 目前在 `pkg/api/space`，graph service 不应反向调用 HTTP handler。

## 待确认点

- Profile Card 的最新成功 artifact run 如何稳定定位到 space item。
- Space 文档应选哪些路径/类型，如何限量。
- 文档内容字段是否直接在 `ProjectSpaceRevision.ContentText`，是否可能走 CAS blob。
- 前端 Knowledge 节点 card 对 `article/source` 的内容展示是否已经足够。

## 并行调研结论

- 后端：`ArtifactRun.SpaceItemID` 是最新成功 profile artifact 指向 `ProjectSpaceItem` 的主入口。Graph producer 应按 `track=profile,status=succeeded,space_item_id IS NOT NULL` 查询，并按 `finished_at DESC NULLS LAST, updated_at DESC, created_at DESC` 排序。
- 后端：`ProjectSpaceRevision.ContentText` 覆盖普通 inline 内容；CAS 小对象也可通过 `project_space_blobs.inline_data` 直接回填；object blob-only 暂不在 graph service 里读 MinIO。
- 后端：Space 文档应只取 markdown、project visibility、live current revision，并排除 `artifacts/%/lexicon/%`，避免与 Lexicon nodes 重复。
- 前端：Knowledge canvas 已支持 `article/source` 类型，卡片展示 `kind/degree/label/summary`；本轮只要后端发 `summary` 或 `knowledgeMeta.content` 即可显示。
- 前端缺口：native knowledge node 目前没有专门详情面板，`knowledgeMeta.excerpt` 也不会被完整保留到 render node；这应作为下一轮前端切片处理。

## live 数据

项目 `971fb8c1-fad7-4a8a-b181-33132db7f064`：

- 最新成功 profile artifact run：`984805d5-8f71-4e21-9a06-3f1262a6bcee`。
- profile analysis version：`01d1c0cd-15f4-478f-bf5f-0ec38aff3abb`。
- profile path：`artifacts/01d1c0cd-15f4-478f-bf5f-0ec38aff3abb/profile/project-profile.md`。
- 当前可选同版本文档：`artifacts/01d1c0cd-15f4-478f-bf5f-0ec38aff3abb/readme/project-readme.md`。
