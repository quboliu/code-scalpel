# 02 现状分析

## 文档信息

- Task ID: `202603101147-analysis-source-unchanged-guard`
- 需求标题: 运行分析前增加源码未变更校验与二次确认
- 日期: 2026-03-10
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 任务创建服务: `pkg/api/job/service.go`
- 任务创建接口: `pkg/api/job/handler.go`
- 任务 DTO: `pkg/api/job/dto.go`
- 上传确认: `pkg/api/upload/service.go`
- 对象存储客户端: `pkg/storage/s3/client.go`
- 前端触发入口: `web/app/src/app/(dashboard)/projects/[id]/page.tsx`

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `pkg/api/job/service.go` | 创建任务主逻辑 | 是 |
| `pkg/api/job/handler.go` | 返回冲突响应 | 是 |
| `pkg/api/job/dto.go` | 扩展请求与响应结构 | 是 |
| `pkg/storage/s3/client.go` | 读取对象元信息 | 是 |
| `pkg/api/router.go` | 注入 job service 依赖 | 是 |
| `web/app/src/lib/api.ts` | 前端识别冲突响应 | 是 |
| `web/app/src/app/(dashboard)/projects/[id]/page.tsx` | 分析前确认交互 | 是 |
| `web/app/src/lib/i18n.tsx` | 新文案 | 是 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
用户点击 Run Analysis
  -> 前端 POST /projects/:id/analyze
  -> job service 校验项目权限
  -> job service 校验活跃任务冲突
  -> 直接创建 pending job
```

### 2.2 关键调用说明

- `CreateJobRequest` 当前只有 `language` 字段，没有“强制继续”语义。
- `jobs.commit_hash` 字段存在，但当前 ZIP 场景基本未使用。
- 上传确认只校验对象存在，不记录对象元信息到项目或任务。

## 3. 当前实现机制

### 3.1 功能行为

- owner 点击运行分析后，任务会立即创建。
- 仅当同项目同语言存在 pending/processing 任务时返回 409。

### 3.2 关键逻辑

- 当前服务没有读取对象存储元信息。
- 当前前端在任务创建失败时只把错误消息直接展示出来。

### 3.3 已有保护/约束

- 项目存在性与 owner 权限校验已具备。
- 活跃任务并发冲突校验已具备。

## 4. 已知问题

- 没有“源码是否变化”的判断逻辑。
- 用户无法区分“重复分析旧包”和“分析新上传包”。
- 当前前端没有二次确认交互。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Job Service
- S3 Client
- Project Detail Page

### 5.2 相关接口

- `POST /api/v1/projects/:id/analyze`

### 5.3 相关配置

- 无

### 5.4 相关表结构 / 存储结构

- `jobs.commit_hash`: 可复用为源码快照指纹
- S3 对象 `projects/<project-id>/source.zip`: 当前源码 ZIP 稳定对象键

## 6. 上下游影响

### 6.1 上游依赖

- 对象存储必须能返回当前 ZIP 的元信息

### 6.2 下游影响

- 前端任务创建交互需支持“先提示、再确认”

## 7. 现状结论

- 当前方案是否满足需求: 不满足
- 主要缺口: 缺少源码快照比较与用户二次确认能力
- 后续设计重点: 复用对象元信息和 `jobs.commit_hash`，最小代价实现后端校验与前端确认
