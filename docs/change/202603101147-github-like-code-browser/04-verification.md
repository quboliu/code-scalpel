# 04 部署与验证

## 文档信息

- Task ID: `202603101147-github-like-code-browser`
- 需求标题: 仓库文件页升级为 GitHub 风格在线代码浏览器
- 日期: 2026-03-10
- 执行人: Codex
- 部署环境: 本地仓库工作区

## 1. 构建 / 编译检查

| 项目 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前端构建 | `cd web/app && npm run build` | 通过 | Next.js 生产构建成功 |
| Go 编译 | `go test ./...` | 未执行 | 当前环境缺少 `go` 命令 |
| Go 格式化 | `gofmt -w ...` | 未执行 | 当前环境缺少 `gofmt` 命令 |

## 2. 单元测试

| 模块 | 命令 | 结果 | 备注 |
| --- | --- | --- | --- |
| Web App | `cd web/app && npm run build` | 通过 | 同时完成 TS 类型检查 |
| Go 后端 | `go test ./...` | 未执行 | 环境缺少 Go 工具链 |

## 3. 集成测试

| 场景 | 步骤 | 结果 | 备注 |
| --- | --- | --- | --- |
| 前后端联调 | 启动 API + Web 后访问文件页 | 未执行 | 当前回合未启动整套服务 |

## 4. 核心场景冒烟验证

| 场景 | 预期 | 实际结果 | 是否通过 |
| --- | --- | --- | --- |
| 文件页页面编译 | 文件页代码、URL 状态、文案不引发构建失败 | `npm run build` 通过 | 是 |
| 文件内容类型扩展 | 新增字段不破坏前端类型检查 | Next.js build 通过 | 是 |
| 文件页路由产物生成 | `/projects/[id]/files` 作为动态路由成功生成 | 构建产物中存在该路由 | 是 |
| 固定侧栏滚动模型编译 | dashboard 固定布局与文件页独立滚动不引发构建失败 | 本地 build 与 Docker build 均通过 | 是 |
| 文件阅读区主题切换编译 | 深浅背景切换与本地持久化不引发构建失败 | 本地 build 与 Docker build 均通过 | 是 |
| 文件总行数展示编译 | 文件头与元信息栏总行数字段展示不引发构建失败 | 本地 build 与 Docker build 均通过 | 是 |
| 浏览器手工点击验证 | 可浏览树、切换文件、刷新保留 | 未执行 | 否 |

## 5. 部署步骤记录

1. 在本地工作区修改前后端代码与变更文档。
2. 执行 `cd web/app && npm run build`。
3. 执行 `docker compose -f deployments/docker-compose.yml up -d --build frontend` 重建运行中的前端容器。
4. 确认 `frontend` 与 `server` 容器重新启动，`/login` 返回 `200`。

## 6. 实际验证结果

### 6.1 成功项

- 前端生产构建通过。
- Docker 镜像内前端构建也通过。
- 文件页动态路由构建成功。
- TypeScript 类型检查通过，说明前端对新增 DTO 字段和页面状态改造无编译错误。
- 运行中的 `codescalpel-frontend` 容器已重建并切换到新镜像。
- 运行中的 `codescalpel-server` 容器也已按 compose 依赖重新启动。

### 6.2 失败项

- 无明确失败项。

### 6.3 无法验证项

- 原因:
  - 当前终端环境缺少 `go` 与 `gofmt`。
  - 当前回合未执行浏览器手工滚动联调。
- 风险:
  - Go 代码存在低概率格式或编译细节问题未被工具链验证。
  - 页面真实交互尚未通过浏览器手工确认。
- 替代验证:
  - 以前端生产构建作为静态正确性验证。
  - 通过代码审查确认 Go 变更仅为 DTO 扩展与简单字符串统计逻辑。

## 7. 验证证据

- 日志:
  - `npm run build` 输出 `Compiled successfully`
  - `/projects/[id]/files` 出现在 Next.js build 路由表中
  - Docker frontend build 输出 `Compiled successfully`
- 截图:
  - 无
- 输出:
  - `Route (app) ... /projects/[id]/files 5.88 kB 127 kB`
  - `codescalpel-frontend   Up`
  - `HTTP/1.1 200 OK` from `http://localhost:3000/login`
- 链接:
  - [04-verification.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603101147-github-like-code-browser/04-verification.md)

## 8. 验证结论

- 是否满足上线前最小验证要求: 部分满足
- 是否存在阻塞: 存在，Go 工具链与浏览器手工滚动验证未完成，若要正式发布建议补跑
