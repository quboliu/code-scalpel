# 05 修改说明

## 文档信息

- Task ID: `202603101147-analysis-source-unchanged-guard`
- 需求标题: 运行分析前增加源码未变更校验与二次确认
- 日期: 2026-03-10
- 负责人: Codex

## 1. 改了什么

- 为 `POST /projects/:id/analyze` 增加 `force` 参数。
- 在 ZIP 上传项目中，创建任务前会对当前源码对象生成快照指纹，并与最近一次成功分析的源码指纹比较。
- 源码未变化时返回专用冲突响应 `source_unchanged`。
- 前端项目详情页收到该冲突后会先提示用户确认，再决定是否带 `force=true` 重试。

## 2. 为什么这么改

- 避免用户无意中对同一份源码反复运行分析。
- 降低无意义的 Worker、图写入和缓存构建消耗。
- 同时保留“我就是要重跑”的强制继续路径。

## 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `pkg/storage/s3/client.go` | 修改 | 新增对象元信息读取能力 |
| `pkg/api/job/service.go` | 修改 | 新增源码未变更校验与快照指纹写入 |
| `pkg/api/job/handler.go` | 修改 | 返回专用 `source_unchanged` 冲突响应 |
| `pkg/api/job/dto.go` | 修改 | 扩展请求与冲突响应 DTO |
| `pkg/api/router.go` | 修改 | 为 job service 注入 S3 client |
| `web/app/src/lib/api.ts` | 修改 | 支持 `force` 请求和结构化 ApiError |
| `web/app/src/app/(dashboard)/projects/[id]/page.tsx` | 修改 | 增加未变更确认交互 |
| `web/app/src/lib/i18n.tsx` | 修改 | 增加确认提示文案 |
| `docs/change/202603101147-analysis-source-unchanged-guard/*.md` | 新增 | 补齐本次变更闭环文档 |

## 4. 配置 / 接口 / 数据变更

### 4.1 配置变更

- 是否有: 否
- 详情: 无

### 4.2 接口变更

- 是否有: 是
- 详情:
  - `POST /api/v1/projects/:id/analyze` 新增 `force`
  - 新增 `source_unchanged` 冲突响应结构

### 4.3 数据变更

- 是否有: 是
- 详情:
  - 复用 `jobs.commit_hash` 存储 ZIP 源码快照指纹
  - 无数据库 schema 变更

## 5. 风险与回滚

### 5.1 是否需要回滚预案

- 需要，若分析按钮无法继续创建任务或误提示频繁

### 5.2 回滚方式

- 回退本次 job / frontend 相关变更
- 重建 server 与 frontend 容器

## 6. 已知限制

- 本次未做浏览器端逐步点击录屏式验证。
- 当前比较逻辑仅覆盖 ZIP 上传项目。

## 7. 交付说明

- 代码是否完成: 是
- 文档是否同步: 是
- 验证是否完成: 是
