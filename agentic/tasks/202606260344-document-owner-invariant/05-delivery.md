# 05 交付总结

本任务已闭环。根因是 markdown seed 文档未写 `documents.owner_id`，Go 零值 UUID 绕过了旧迁移的 `NULL` 回填，导致列表接口按 collection owner 可见，但详情接口按 Document owner 返回 404。已从根源修复：模型创建 guard 禁止缺 owner 文档，markdown seed 显式写 owner/visibility，assetcore 新增 step08 修复历史坏数据并安装 Postgres CHECK 约束。当前本地部署已重建 server，数据库零 owner 行数为 0，seed 文档详情 API 返回 200，浏览器打开 `http://192.168.67.3:3000/doc-collections/7cb11a65-6893-460d-856e-f0823904e046` 可见正文且无无权限提示。后端 `go test ./...` 全量通过。

