# commands.md — 202607110513-doc-preview-lazy-cache

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | grep preview 路由/服务/DTO（doccollection 包） | 现状取证：定位 GetDocumentPreview 链路 | 成功 |
| 2 | curl 同文档 preview ×3 计时（:8080） | 症状级取证：2.2s/2.9s/2.9s 全 LLM 级且两次 summary 不同 | 成功（证实每请求现算+漂移） |
| 3 | grep PatchDocumentAttachments / applyPublishedSnapshotsForPublic | 确认 jsonb 原子合并语义与 snapshot 只换 Markdown 不换 Attachments | 成功（LRU-2 设计成立） |
| 4 | go test -run "TestPreview\|TestEnrich" | 新增 7 个缓存语义单测 | 绿 |
| 5 | make gate | 后端本地质量门 | 绿（覆盖率 45.5% > 45%） |
| 6 | docker compose build server && up -d server | 热更部署 | 成功 |
| 7 | curl 三连打 + PATCH 失效 + psql 手工摘要 + 有图文档 ×2 | 症状级验收 ①②③④ | 全过（miss 2.96s → hit 1.5ms；编辑失效；手工优先；images 缓存） |
| 8 | psql（第一次 role codescalpel 失败）→ 改 -U postgres | 验收③ 手工摘要注入 | 第一次失败（角色名错），重试成功 |
| 9 | puppeteer shot-preview-cache.cjs 打 :8000 | 验收⑤ 浏览器实际路径 | cached:true，console 0 错误 |
