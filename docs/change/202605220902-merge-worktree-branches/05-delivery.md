# 05 交付总结与闭环：合并所有 Worktree 分支并部署验证

## 文档信息

- Task ID: 202605220902-merge-worktree-branches
- 日期: 2026-05-22
- 负责人: Codex

## 1. 改了什么

本次已将 4 个 worktree 分支内容合入当前 `main`：

- `worktree-agent-aef96f72a320ef12f`
- `worktree-agent-ada25866cd1958aa6`
- `worktree-agent-aff3cef65056f2b6c`
- `feat/overview-enhancement`

合入能力包括：

- Draw Markmap engine。
- Doc Collection Markdown diagram fenced block 渲染，并保留 Things 默认主题。
- Codeset 概览页上传弹窗。
- Space API、Space profile card 和 `/codesets/:id/space` 页面。

此外修复了 3 个前端测试的 graph import 路径，使其指向当前仍存在的 `_legacy/lib`。

## 2. 为什么这么改

4 个 worktree 分支均包含用户要求合入主线的功能内容。由于这些分支基线较旧，直接用旧分支文件覆盖会回退近期主线功能，因此采用逐分支 merge，冲突处以当前 `main` 为基底补入分支能力。

## 3. 改动文件

主要改动范围：

- `cmd/server/main.go`
- `internal/bootstrap/seed_skills.go`
- `internal/models/project_space.go`
- `pkg/agent/engine.go`
- `pkg/agent/space_profile.go`
- `pkg/api/router.go`
- `pkg/api/space/*`
- `web/app/src/app/(dashboard)/codesets/[id]/*`
- `web/app/src/app/(dashboard)/draw/*`
- `web/app/src/components/doc-collection/*`
- `web/app/src/lib/api.ts`
- `web/app/src/lib/i18n.tsx`
- `web/app/src/__tests__/lib/*`
- 多个 `docs/change/*` 历史任务目录
- 本任务目录 `docs/change/202605220902-merge-worktree-branches/`

## 4. 配置 / 接口 / 数据变更

- 公共接口：新增 Space 相关 API：
  - `GET /api/v1/projects/:id/space/tree`
  - `GET /api/v1/projects/:id/space/content`
  - `PUT /api/v1/projects/:id/space/content`
  - `POST /api/v1/projects/:id/space/items`
  - `POST /api/v1/projects/:id/space/upload`
  - `GET /api/v1/projects/:id/space/items/:itemId/revisions`
  - `GET /api/v1/projects/:id/space/profile-card`
  - `GET /api/v1/projects/:id/space/profile-card/status`
- 数据结构：新增 project space 模型。
- 部署配置：未主动修改部署脚本。
- 依赖：沿用已存在的 markmap 依赖与锁文件。

## 5. 验证结果

已通过：

- `/usr/local/go/bin/go test ./...`
- `/usr/local/go/bin/go build ./...`
- `npm test`
- `npm run build`
- Docker 无缓存重建 `server`、`worker`、`frontend`
- Docker 重启 `server`、`frontend`、worker 相关服务
- HTTP 健康检查与关键页面 200
- Space API 冒烟
- Puppeteer 浏览器冒烟，关键页面 Console 无 error

需要说明：

- Docker 首次构建失败是前端 `npm ci` 网络 `ECONNRESET`，重试后通过。
- Docker 前端构建存在 Node 18 engine warning 与 npm audit 既有风险，本任务未扩展到依赖升级。

## 6. 回滚预案

- 合并前基线：`3c1a0d4`。
- 如用户浏览器验收失败，可先保留当前 worktree 分支，针对失败页面定位修复。
- 如需整体回滚，优先使用 revert 回滚本任务 merge/test/docs 提交，再重新构建部署；避免在已推送主线后改写共享历史。

## 7. 已知限制

- 用户浏览器人工验收尚未完成。
- Worktree 目录和分支仍保留，等待用户确认后再删除。
- 依赖审计问题未处理。

## 8. 闭环验收

| 验收项 | 状态 |
| --- | --- |
| 4 个 worktree 分支合入 `main` | ✅ 完成 |
| 冲突解决 | ✅ 完成 |
| 构建与测试 | ✅ 完成 |
| 本地部署 | ✅ 完成 |
| 自动浏览器冒烟 | ✅ 完成 |
| 用户浏览器人工验收 | ⏳ 等待用户确认 |
| 删除 worktree 和分支 | ⏳ 等待用户确认后执行 |

## 9. 上线结论

代码已合并、构建通过、本地部署完成，当前可以交给用户浏览器验收。用户确认无误前，不删除任何 worktree 目录或分支。
