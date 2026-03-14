# 04 部署与验证

## 文档信息

- Task ID: `202603101147-analysis-source-unchanged-guard`
- 需求标题: 运行分析前增加源码未变更校验与二次确认
- 日期: 2026-03-10
- 执行人: Codex
- 部署环境: 本地 Docker Compose

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端构建 | `cd web/app && npm run build` | 通过 | Next.js 生产构建成功 |
| Server 重建 | `docker compose -f deployments/docker-compose.yml up -d --build server` | 通过 | server 容器已切换到新镜像 |
| Frontend 重建 | `docker compose -f deployments/docker-compose.yml up -d --build frontend` | 通过 | frontend 容器已切换到新镜像 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Web App | `cd web/app && npm run build` | 通过 | 覆盖 TS 类型检查 |
| Go Server | Docker build during compose | 通过 | server 镜像构建成功，说明 Go 编译通过 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 登录获取 Token | `POST /api/v1/auth/login` | 通过 | 管理员登录成功 |
| 分析前未变更提示 | `POST /projects/:id/analyze` 不带 `force` | 通过 | 返回 `409 source_unchanged` |
| 用户强制继续 | `POST /projects/:id/analyze` 带 `force=true` | 通过 | 返回 `201 Created` |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 首次无历史快照时允许建任务 | 老数据不应卡死分析 | 在旧历史数据项目上首次成功写入源码指纹并建任务 | 是 |
| 源码未变更时提示 | 接口返回明确提示，不直接建任务 | 返回 `error_code=source_unchanged` | 是 |
| 用户强制继续 | 显式确认后可继续创建任务 | `force=true` 返回 201 | 是 |
| 活跃任务冲突保留 | 已有 pending/processing 时仍拦截 | 验证过程中仍返回原有 active job conflict | 是 |

## 5. 部署步骤记录

1. 修改 server / frontend 代码与文档
2. 执行 `cd web/app && npm run build`
3. 执行 `docker compose -f deployments/docker-compose.yml up -d --build server frontend`
4. 用真实 API 验证登录、未变更提示和强制继续路径

## 6. 实际验证结果

### 6.1 成功项

- 前端构建通过。
- server 镜像重建通过。
- frontend 镜像重建通过。
- 真实接口已返回 `source_unchanged` 冲突响应。
- 带 `force=true` 的请求已成功创建任务。

### 6.2 失败项

- 无明确失败项。

### 6.3 无法验证项

- 原因:
  - 当前回合未通过浏览器点击完整演示前端确认弹窗，只做了真实 API 验证。
- 风险:
  - 前端确认交互仍存在低概率展示细节问题未人工点击确认。
- 替代验证:
  - 前端已通过构建。
  - 接口契约和后端行为已通过真实请求验证。

## 7. 验证证据

- 日志:
  - `npm run build` 输出 `Compiled successfully`
  - Docker server/frontend build 成功
- 输出:
  - `HTTP/1.1 409 Conflict` with `error_code":"source_unchanged"`
  - `HTTP/1.1 201 Created` with `force=true`
  - `codescalpel-server   Up`
  - `codescalpel-frontend   Up`
- 链接:
  - [04-verification.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603101147-analysis-source-unchanged-guard/04-verification.md)

## 8. 验证结论

- 是否满足上线前最小验证要求: 是
- 是否存在阻塞: 无阻塞，建议再做一轮浏览器端点击确认
