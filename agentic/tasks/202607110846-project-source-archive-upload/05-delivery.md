# 05 交付总结 — Golden Path P0 断点补链（闭环）

## 变更说明

**后端**
- `pkg/api/upload/source_archive.go`（新增）：`POST /projects/:id/source-archive` multipart 转发上传——owner-only（与 ConfirmUpload 同款 authz）、100MB MaxBytesReader、.zip 防呆、落稳定 key（GenerateProjectSourcePath，重传覆盖）、InvalidateProject。绕开 presigned URL host 为 Docker 内部名的先天不可用问题。
- `pkg/api/project/`：`Service.GetItemByID` + GetProject handler 改 `ToResponseWithMetadata`——修复详情端点 `analysis_status` 恒为 none 的缺陷（未聚合 job 元数据，与列表端点行为分叉）。
- `pkg/api/upload/source_archive_test.go`：4 单测。

**前端**
- `api.projects.uploadSourceArchive`（FormData 同源转发）。
- `SourceUploadCard`（新组件）：拖拽/选择 ZIP → 上传 → 自动 `jobs.create` 触发分析 → 「分析中」进度态；分析失败态支持重传。
- 详情页接线：ZIP 项目 `analysis_status ∈ {none, analyzing, failed}` 且无 Profile 时显示上传卡；project 查询按 analyzing 轮询 3s。
- `Project` 类型补 `analysis_status` 字段；e2e 钉子 `e2e/golden-path.spec.ts` + fixtures/mini-redis-0.3.0.zip。

## 闭环验收

04 文档四项全过：新账号浏览器全程打通（注册→创建→上传→分析→Profile 入口解锁，125 实体），e2e 钉子 13.2s 绿，双栈 gate/check 绿。

## 遗留（非阻塞，登记于 02 文档）

- 新账号 Monitor 概览泄漏系统级聚合指标（Tokens/Throughput）+ Worker pools 对新账号误报离线——数据隔离/判定逻辑问题，建议单独任务。
- 既有 presigned 直传端点（upload-url/upload-complete）保留未动；如未来需要 >100MB 直传，再引入 MinIO 公网 endpoint 配置。
