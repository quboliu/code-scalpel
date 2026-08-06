# 05 交付总结

本轮完成 Profile Card / Space 文档资产接入 `/graph/knowledge`。producer 现在会把最新成功 profile artifact 的 `project-profile.md` 作为 UA `source`，把同版本高价值 Space markdown（当前 live 项目为 `project-readme.md`）作为 UA `article`，并继续与既有 Neo4j facts、Lexicon、Graph Insights 共用同一 UA KnowledgeGraph contract。

实现上新增文档资产 builder 与 Space/Profile loader。Profile 读取以 latest succeeded `artifact_runs(track=profile,status=succeeded,space_item_id IS NOT NULL)` 为主，旧 `profile_role=project_profile` 只作为 fallback；Space 文档读取覆盖 `content_text + project_space_blobs.inline_data`，排除 Lexicon 大文档和 Profile 重复文档，object blob-only 暂不回填正文。

验证已闭环：`go test ./pkg/api/graph` 通过；3000 live 栈已部署；API 输出 `2148` 个节点、`4593` 条边和 `2` 个文档资产节点；真实浏览器 Cards Knowledge 画布渲染完整节点/边，console error 为 `0`。后续应做 native Knowledge node 详情面板，把 `knowledgeMeta.excerpt/path/assetKind` 展示出来。
