# 方案设计

## 文档信息

- Task ID: 202605220558-space-launch-hardening
- 日期: 2026-05-22

## 候选方案对比

| 方案 | 优点 | 缺点 | 结论 |
| --- | --- | --- | --- |
| 只修测试，不补功能 | 快 | Space 图片需求仍不闭环 | 不采用 |
| 引入对象存储上传 | 更适合大文件 | 本轮开发阶段过重，需要签名 URL、对象读取、权限校验 | 暂缓 |
| 增加受限 inline 上传 | 改动小，满足内置图片/图表开发阶段需求 | 不适合大文件 | 采用 |
| 新增独立 profile worker | 状态更规范 | 改动范围更大 | 暂缓，先修现有 Agent 失败回写 |

## 最终方案

1. 修复 `pkg/agent` 测试 schema，使其包含当前 `Skill` 模型需要的 `project_id` 列。
2. 在 Space API 增加 multipart 上传端点：
   - `POST /projects/:id/space/upload`
   - 字段：`file`、可选 `path`、可选 `visibility`
   - Markdown/CSV/Graphviz/SVG 按 UTF-8 文本保存。
   - PNG/JPEG 按 base64 内容保存，响应 `encoding=base64`。
3. Space Service 支持二进制 base64 revision，限制上传大小。
4. 前端 Space 页面增加上传按钮和图片预览：
   - PNG/JPEG 使用 data URL 预览。
   - SVG 优先按文本内容 data URL 预览。
5. Agent 失败时，如果 session 是 `project_profile_card`，将 profile group 和 outbox 更新为 failed。
6. 补充验证文档和命令记录。

## 变更点清单

- `pkg/api/space/dto.go`：扩展内容编码语义。
- `pkg/api/space/service.go`：新增上传、base64 revision、大小限制。
- `pkg/api/space/handler.go`：新增 multipart upload handler。
- `web/app/src/lib/api.ts`：新增 upload 方法。
- `web/app/src/app/(dashboard)/codesets/[id]/space/page.tsx`：新增上传和图片预览。
- `pkg/agent/space_profile.go`、`pkg/agent/engine.go`：失败状态回写。
- `pkg/agent/*_test.go` 或测试 helper：补齐 schema。

## 接口/数据结构/配置变更

- 新增 API：`POST /api/v1/projects/:id/space/upload`
- 不新增配置。
- 不新增表；只使用已新增 Space 表。

## 兼容性影响

开发阶段无历史 Space 数据。已有 inline Markdown/CSV 数据仍按原逻辑读取。PNG/JPEG 用 base64 存储在 revision 的 `content_text` 中，未来迁移到对象存储时可按 `storage_backend` 和 `encoding` 区分。

## 回滚方案

1. 回滚本任务提交。
2. 若已产生开发数据，可清空 `project_space_*` 表后重新分析内置项目。
3. 因无生产历史数据，不需要复杂数据回滚。

## 验证方案

1. `go test ./pkg/agent`
2. `go test ./pkg/api/space ./pkg/api ./internal/models`
3. `go test ./...`
4. `npm run build`
5. 如时间允许，启动本地服务后用 curl 或浏览器验证上传、预览、编辑。
