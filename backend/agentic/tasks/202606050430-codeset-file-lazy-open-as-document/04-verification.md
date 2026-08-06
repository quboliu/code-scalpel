# 04 部署与验证

## 构建 / 静态检查

- `go build ./...`：OK（exit 0）。
- `npx tsc --noEmit`：exit 0。
- `docker compose build server frontend`（含 next build 门禁）：两镜像 Built，exit 0。
- `docker compose up -d server frontend`：重启主栈；server/frontend 健康就绪。

## 真实 API 验证（打 live `localhost:8080`，非模拟）

测试 item `0be0a95e-…`（admin codeset markdown）：

| 检查 | 结果 |
| --- | --- |
| promote#1 → doc id | `78e654b2-885b-4ef5-9749-9de84557c0c6`，source=`0be0a95e-…` |
| promote#2（同 item） → doc id | `78e654b2-…`（**同一 doc**） |
| 幂等 | ✓ 不再产生重复副本 |
| `source_space_item_id` 暴露 | ✓ = item id |
| GET `/documents/{id}` | `src=0be0a95e-…  mdlen=7029`（含 markdown 预览内容）|

## 症状级前端验证（frontend-verify，1440px）

- 点 codeset 卡「profile-card.en.md」→ URL 变 `/doc-collections/15ce5176-16c9-43f5-be92-9ecf0be05961`，`hasPreview=true`、`bodyLen=10037`、`CONSOLE_ERRORS=0`。
- 截图 `/tmp/codeset-opened-doc.png`：统一文档详情页 —— 标题 + Read/Edit + 字数(1270) + 加标签 + AI suggest + markdown 预览（Spring Framework Core…）+ 右侧 MODULES（Framework/Structure/Format/Reasoning）。

## 结论

codeset 文件已统一接入 `/doc-collections/{id}` 文档体验（预览/编辑/标签/范式），幂等无重复，feed 对已接入文件去重；console error=0。
