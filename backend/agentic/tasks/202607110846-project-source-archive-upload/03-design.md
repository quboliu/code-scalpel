# 03 方案设计 — multipart 转发上传 + 前端引导闭环

## 候选对比

| 方案 | 说明 | 结论 |
| --- | --- | --- |
| A. 修预签名直传（MinIO 公网 endpoint / Caddy 代理 S3） | 基础设施级改动、presign host 双栈配置 | 否：P 级面、当前 100MB 内无直传必要 |
| B. **multipart 转发（选定）** | 浏览器 → 同源 Caddy → 后端 → S3；space 上传同款已验证模式 | ✅ 零基础设施改动，一个端点闭环 |

## 后端

`POST /api/v1/projects/:id/source-archive`（auth 中间件下，upload 包内新增）：

1. `MaxBytesReader(100MB)` → `c.FormFile("file")`
2. 校验扩展名 `.zip`（防呆）
3. `service.UploadSourceArchive(ctx, projectID, userID, reader, size, contentType)`：
   - FindProjectByID + `authz.Can(ActionWrite, Owned(owner))`（与 ConfirmUpload 同款，仅 owner）
   - `s3Client.Upload(ctx, GenerateProjectSourcePath(projectID), reader, size, "application/zip")`（稳定 key 覆盖写）
   - `invalidator.InvalidateProject(projectID)`
4. 返回 `UploadCompleteResponse{Success, ObjectKey}`（复用 DTO）

错误映射：404（项目不存在）/403（非 owner）/400（缺文件、非 zip）/413（超限）。

## 前端

1. `api.projects.uploadSourceArchive(id, file)`：FormData → `fetchRaw('/projects/:id/source-archive', POST)`。
2. 新组件 `SourceUploadCard`（codesets/[id]/_components/）：
   - 出现条件：`project.analysis_status === 'none'` 且 `source_type === 'zip_upload'`（详情页在 ProfileEmptyState 之前渲染它）
   - 形态：居中引导卡（虚线框拖拽区 + 选择文件按钮 + 100MB/zip 提示）
   - 流程：选/拖 zip → 上传（进度用 pending 态）→ 成功后自动 `api.jobs.create(projectId, project.language)` → 切「分析已开始」态并 `invalidateQueries(['project'])` → 详情页由 analysis_status 驱动显示进度（轮询 project，status 变化即刷新）
   - 分析中：显示状态徽章（queued/running）+ 轮询（refetchInterval 3s，直至 completed/failed）
3. GitHub 源类型项目（source_type=git_url）不显示上传卡（创建时已拉取）。

## 兼容与回滚

- 纯新增端点与 UI，无既有契约改动；revert 单 commit 即回滚。
- 既有 presigned 端点保留不动。

## 实施切片

1. 后端 handler/service/路由 + 单测（authz/非 zip/超限走 httptest）
2. 前端 API + SourceUploadCard + 详情页接线
3. 部署双栈 → 新账号浏览器全程（mini-redis.zip，rust）→ e2e 钉子
