# 04 部署与验证：合并所有 Worktree 分支并部署验证

## 文档信息

- Task ID: 202605220902-merge-worktree-branches
- 日期: 2026-05-22
- 负责人: Codex

## 1. 验证范围

本次验证覆盖：

- 4 个 worktree 分支是否已合入 `main`。
- Go 后端测试与编译。
- 前端单测与生产构建。
- Docker 镜像重建与本地容器部署。
- Space API、关键页面与浏览器 Console 冒烟。
- 用户浏览器验收前的分支保留状态。

## 2. 合并验证

已合并分支：

| 分支 | 合并提交 | 结果 |
| --- | --- | --- |
| `worktree-agent-aef96f72a320ef12f` | `c4b179e` | ✅ 已合入 |
| `worktree-agent-ada25866cd1958aa6` | `b05d68c` | ✅ 已合入 |
| `worktree-agent-aff3cef65056f2b6c` | `2b4643d` | ✅ 已合入 |
| `feat/overview-enhancement` | `d46f089` | ✅ 已合入 |

`git branch --merged main --list 'worktree-agent-*' 'feat/overview-enhancement'` 显示 4 个目标分支均已被 `main` 包含。

## 3. 冲突与修复

合并中出现并已处理的冲突：

- `web/app/package-lock.json`
- `web/app/package.json`
- `web/app/src/components/doc-collection/MarkdownView.tsx`
- `web/app/src/app/(dashboard)/doc-collections/[documentId]/page.tsx`
- `web/app/src/components/doc-collection/DocSideModules.tsx`
- 3 个历史任务的 `04-verification.md` add/add 冲突

处理原则：

- 保留当前 `main` 的 Things Markdown 默认主题。
- 保留并确认 diagram fenced block / markmap 渲染能力。
- 保留当前主线字体和依赖锁文件结构。
- 历史验证文档保留主线已追加的集成验证记录。

后续测试发现 3 个前端 graph 测试仍引用已迁移的 `graph/_lib/*` 路径，已改为当前运行时代码仍使用的 `graph/_legacy/lib/*`。

## 4. 构建与测试

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| Go 全量测试 | `/usr/local/go/bin/go test ./...` | ✅ 通过 |
| Go 全量编译 | `/usr/local/go/bin/go build ./...` | ✅ 通过 |
| 前端生产构建 | `npm run build` | ✅ 通过，包含 `/codesets/[id]/space` 路由 |
| 前端单测首次运行 | `npm test` | ❌ 3 个 graph 测试引用旧 `_lib` 路径 |
| 前端测试修复后 | `npm test` | ✅ 6 个测试文件、48 条测试通过 |
| 前端最终构建 | `npm run build` | ✅ 通过 |

环境说明：

- 当前工具 shell 的 `PATH` 不含 `/usr/local/go/bin`，直接执行 `go test ./...` 会失败；使用 `/usr/local/go/bin/go` 后验证通过。

## 5. Docker 构建与部署

| 步骤 | 命令 | 结果 |
| --- | --- | --- |
| 首次无缓存构建 | `docker compose -f deployments/docker-compose.yml build --no-cache server worker frontend` | ❌ 前端 `npm ci` 发生网络 `ECONNRESET`，server/worker 被级联取消 |
| 重试无缓存构建 | `docker compose -f deployments/docker-compose.yml build --no-cache server worker frontend` | ✅ server、worker、frontend 镜像构建成功 |
| 重启服务 | `docker compose -f deployments/docker-compose.yml up -d --no-deps server frontend worker generation-worker worker-java-runtime worker-rust-runtime` | ✅ 相关容器已重启 |
| 容器状态 | `docker compose -f deployments/docker-compose.yml ps` | ✅ frontend、server、worker 等服务 Up |

构建观察：

- 前端 Docker `npm ci` 有 Node 18 与部分 dev dependency engine warning，但构建和运行成功。
- `npm ci` 报告现有依赖审计问题：28 个漏洞（11 moderate、17 high）。本任务未处理依赖审计升级，避免扩大合并范围。

## 6. HTTP 与 API 冒烟

| 验证项 | 结果 |
| --- | --- |
| `GET http://localhost:3000/` | ✅ HTTP 200 |
| `GET http://localhost:8080/health` | ✅ `{"status":"healthy"}` |
| 登录 `admin@codescalpel.local / Admin123456!` | ✅ 返回 JWT，长度 327 |
| `GET /api/v1/projects?page=1&page_size=3` | ✅ 返回项目 `Space Launch Demo` |
| `GET /api/v1/projects/:id/space/tree` | ✅ 返回 4 个 space 文件 |
| `GET /api/v1/projects/:id/space/profile-card` | ✅ 返回 `profile-card.md` |
| `GET /api/v1/projects/:id/space/profile-card/status` | ✅ 返回 profile 状态 |
| `/codesets/:id` | ✅ HTTP 200 |
| `/codesets/:id/space` | ✅ HTTP 200 |
| `/draw` | ✅ HTTP 200 |

## 7. 浏览器自动化冒烟

使用 Chromium + Puppeteer，写入登录 token 后访问关键页面。

| 页面 | 验证点 | 结果 |
| --- | --- | --- |
| `/codesets/aa3437ec-b68c-4eef-ba24-6ef332695395` | 页面 200，显示 `Space Launch Demo` | ✅ 通过 |
| `/codesets/aa3437ec-b68c-4eef-ba24-6ef332695395/space` | 页面 200，显示 `profile-card.md` 与 Space 文案 | ✅ 通过 |
| `/draw` | 页面 200，显示 `Markmap` | ✅ 通过 |
| `/doc-collections/69ef600b-ecea-4d3c-a6d8-56a5375ec472` | 页面 200，`.things-markdown` 存在，表格和代码块存在 | ✅ 通过 |

浏览器 Console：

- ✅ 关键页面 `consoleErrors = 0`

## 8. 未完成项

- 用户浏览器人工验收尚未完成。
- Worktree 目录、worktree 分支和远端 feature 分支尚未删除，等待用户确认。

## 9. 验证结论

代码、测试、构建、部署和自动浏览器冒烟均已通过。当前状态可交给用户进行浏览器人工验收；验收通过后再删除 worktree 目录与分支。
