# 01 需求分析 — 项目源码包上传补链（Golden Path P0 断点）

## 背景（体检取证）

新用户 Golden Path 体检（注册 → 建 codeset → 上传 ZIP → 分析 → Profile）发现命门级断裂：新建 codeset 弹窗承诺「ZIP 项目先创建，再从项目页面上传源码压缩包」，但：
1. 前端 API 层没有任何上传方法，详情页没有任何上传入口（`input[type=file]` 全站仅 space/explorer 用途）；
2. 后端已有 `POST /projects/:id/upload-url`（预签名）+ `upload-complete`（确认），但预签名 URL 的 host 是 `MINIO_ENDPOINT=minio:9000`（Docker 内部名），浏览器直传必然不可达——**该链路自始不可用**；
3. `POST /projects/:id/analyze`（jobs.create）前端同样零调用者。

即：产品核心旅程「上传源码 → 分析」在 UI 上完全断裂，新用户建完项目即死路。

## 目标

1. 后端新增 `POST /projects/:id/source-archive`（multipart 转发上传）：同源经 Caddy 到后端、后端落 S3 稳定 key，绕开预签名 host 问题（space 上传已验证同款模式，Caddy 免配 100MB）。
2. 前端补齐：上传 API + 详情页上传引导卡（analysis_status=none 时）+ 上传成功自动触发分析 + 任务进度轮询。
3. 新账号真实走通全程（mini-redis rust 包）。

## 非目标

- 不修复预签名直传链路（保留现状端点，后续如需大文件直传再引入 MinIO 公网 endpoint 配置——单独任务）。
- 不做断点续传/分片。

## 用户故事

- 新用户创建 ZIP 项目后，详情页直接给出「上传源码包」引导；拖入/选择 ZIP → 上传 → 自动开始分析 → 看到进度 → 完成后进入 Profile/图谱。

## 影响范围

- 后端：`pkg/api/upload/`（handler+service 各加一方法）、路由注册。新增接口为纯增量（不改既有契约）。
- 前端：`src/lib/api/domains/projects.ts`（+2 方法）、codesets/[id] 详情页 + 新组件 SourceUploadCard。

## 约束与风险

- 上传大小上限 100MB（后端 MaxBytesReader 兜底，Caddy 无请求体上限）；仅 owner 可传（authz 复用现有 upload.Service 判定）。
- 仅接受 zip（MIME/扩展名校验，防呆非安全边界——后续 worker 侧解包有自己的防护）。
- 覆盖语义：稳定 key（GenerateProjectSourcePath），重传即覆盖，与 upload-complete 链路一致。

## 验收标准

1. 新注册账号浏览器全程：建项目 → 详情页上传 mini-redis.zip → 分析任务创建 → 状态推进（排队/运行）→（worker 完成后）实体数 > 0。
2. 非 owner 上传 403；>100MB 413；非 zip 400。
3. `make gate` 与前端 `npm run check` 全绿；e2e 钉子覆盖到「上传成功 + 分析任务已创建」。
