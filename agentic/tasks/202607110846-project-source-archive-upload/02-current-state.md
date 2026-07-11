# 02 现状分析

## 后端

- `pkg/api/upload/`：`GetUploadURL`（presigned PUT，host=minio:9000 浏览器不可达）、`ConfirmUpload`（校验 S3 对象存在 + InvalidateProject）。`Service{repo, s3Client, cfg, invalidator}` 已具备全部依赖。
- S3 客户端：`pkg/storage/s3/client.go` 有 `Upload(ctx, key, reader, size, contentType)`（PutObject 封装）；`GenerateProjectSourcePath(projectID)` 生成稳定源码包 key。
- 分析触发：`POST /projects/:id/analyze`（jobs），worker 从稳定 key 拉包解析。
- space 模块已有 multipart 上传先例（`c.FormFile("file")` + 大小上限 + 落 S3），模式可复制。

## 前端

- `api.projects` 无上传方法；`api.jobs.create(projectId, language, force)` 存在但零调用。
- 详情页 `codesets/[id]/page.tsx`（105 行）：Profile 卡阅读器 + ProfileEmptyState（生成 Profile / 打开 Space 两个入口），无上传概念。
- `project.analysis_status` 字段可用（'none' 表示从未分析）。
- Caddy 边缘（:8000）对请求体无上限，SSE/上传免配。

## 断点链（体检实录）

注册 ✔（自动登录跳 /codesets）→ 空态 ✔ → 新建弹窗 ✔（真实提交跳详情页）→ **详情页无上传入口 ✘**（页面只有 Generate Profile / Space，对空项目两者皆死路）→ 分析无从触发 ✘。

## 其它体检发现（本任务不修，登记备忘）

- 新账号 Monitor 概览泄漏系统级聚合（Tokens 14d=159.1M、Throughput 图），且 Session success 0/0 显示 0% 橙色；Worker pools 对新账号显示「离线」但容器实际全部 Up（判定逻辑疑基于用户可见任务心跳）。
