# 02 现状分析

## 当前仓库

- 本地路径：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel`
- 当前远端：`git@gh-ha:quboliu/code-scalpel.git`
- 远端 visibility：private
- 当前分支：`main...origin/main`

## 父目录状态

父目录目前不存在目标拆分仓库目录：

- `code-scalpel`：不存在。
- `code-scalpel`：不存在。

## GitHub 状态

- `quboliu/code-scalpel`：不存在。
- `quboliu/code-scalpel`：不存在。
- `gh` 当前有效账号为 `quboliu`，具备 `repo` 权限。

## 文件边界

### 前端主体

- `web/app` 是 Next.js 前端应用，包含：
  - `package.json`
  - `package-lock.json`
  - `src/`
  - `public/`
  - `Dockerfile`
  - Next / Tailwind / Vitest 配置

### 后端主体

- Go 后端与 worker：
  - `cmd/`
  - `internal/`
  - `pkg/`
  - `proto/`
  - `go.mod`
  - `go.sum`
- 运行和部署支撑：
  - `deployments/`
  - `scripts/`
  - `tests/`
  - `skills/`
- 工程文档与 agentic 纪律：
  - `docs/`
  - `agentic/`
  - `AGENTS.md`
  - `CONTEXT.md`

## 排除项

使用 `git archive HEAD` 仅导出已跟踪文件，因此不会带入：

- `web/app/node_modules`
- `web/app/.next`
- `deployments/.data`
- `.env`
- `.api_key`
- 其他未跟踪运行缓存和本地敏感文件

## 已知注意点

后端仓库仍会携带当前 `deployments/docker-compose.yml`，其中 frontend service 引用 `../web/app`。本任务只做仓库物理拆分和远端创建，不顺带改部署拓扑；后续需要单独设计跨仓库 compose 或分别部署。
