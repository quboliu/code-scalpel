# 命令与工具记录

## 文档信息

- Task ID: 202605201028-doc-collections-hf-redesign
- 日期: 2026-05-20

## 命令记录

| # | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `Read` 截图 ×2 | 查看 HF Papers 浏览页 / 详情页参考 | ✅ |
| 2 | `psql SELECT ... FROM documents` | 勘察「框架/示例」配对数据 | ✅ 20 行 = 10 主题 × 2 |
| 3 | `find / grep` doc-collection 前后端文件 | 定位现状实现 | ✅ |
| 4 | `cat migrate_markdown_templates.go` | 读种子配对逻辑 | ✅ |
| 5 | `cat document.go / dto.go / service.go` | 确认 framework 字段与列表接口 | ✅ 列表已返回 markdown |
| 6 | `date '+%Y%m%d%H%M'` | 取 task-id 时间戳 | ✅ 202605201028 |
| 7 | `go build ./internal/... ./cmd/...` | 后端编译检查 | ✅ 通过 |
| 8 | `pg_dump -t documents --data-only` | 迁移前备份 documents 表 | ✅ 20 行存至 /tmp/dc-redesign-backup/ |
| 9 | `go build ./...` | 全量后端编译 | ✅ 通过 |
| 10 | `docker compose build server frontend` | 重建镜像（首次前端构建报类型错误） | ⚠️ formatDate 需 Locale 类型 |
| 11 | 修正 `doc-collections/page.tsx`：DocCard 的 locale 改 Locale 类型 | 类型修复 | ✅ |
| 12 | `docker compose build frontend` | 前端重建 | ✅ Compiled successfully |
| 13 | `docker compose up -d server frontend` | 部署并触发合并迁移 | ✅ MergeDocFrameworkExample merged:10 |
| 14 | `psql SELECT count ... FROM documents` | 核对合并结果 | ✅ 20→10，0 后缀，10/10 有 framework |
| 15 | `curl /document-collections/:id/documents` | 列表接口冒烟 | ✅ 10 篇，含 markdown + framework |
| 16 | `curl /doc-collections` `/doc-collections/:id`（前端） | 页面冒烟 | ✅ 均 200 |
| 17 | `curl POST /documents/:id/extract` | 合并文档上跑结构提取 | ✅ LLM 成功，structure 3169 字 |

## 说明

- 第 8 条备份为防御性措施：合并迁移会删除 10 篇独立「框架」文档。
- 第 10 条为唯一一次构建失败：`formatDate` 形参要求 `Locale` 类型，`DocCard`
  误用 `string`；按错误信息一次修正。
- 第 14、17 条为症状级验证：用户报告的「同名两条目」问题已由数据核对证实消除。
