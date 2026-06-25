# 04 验证记录

## 计划执行项

- 创建本地前端 / 后端仓库目录。
- 导出已跟踪文件快照。
- 初始化 Git 并提交。
- 创建 GitHub private 远端并推送。
- 验证本地仓库干净、远端存在、文件边界正确。

## 实际结果

已完成。

### 本地仓库

- 前端本地仓库：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel`
- 后端本地仓库：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel`
- 前端 `git status --short --branch`：`## main...origin/main`
- 后端 `git status --short --branch`：`## main...origin/main`
- 前端初始提交：`9adcc8d chore: 初始化前端仓库`
- 后端初始提交：`0543925 chore: 初始化后端仓库`

### 远端仓库

- 前端远端：`git@gh-ha:quboliu/code-scalpel.git`
- 后端远端：`git@gh-ha:quboliu/code-scalpel.git`
- GitHub 前端仓库：`quboliu/code-scalpel`，`visibility=PRIVATE`，默认分支 `main`
- GitHub 后端仓库：`quboliu/code-scalpel`，`visibility=PRIVATE`，默认分支 `main`

### 文件边界

- 前端跟踪文件数：`513`
- 后端跟踪文件数：`7669`
- 后端仓库检查：`web/app` 不存在，结果 `backend-no-web-app-ok`
- 前端 / 后端均未跟踪 `.env`、`.api_key`、`node_modules/`、`.next/`

### 轻量功能验证

- 后端执行 `go test -count=1 ./pkg/api/doccreation`：通过，`ok github.com/quboliu/code-scalpel/backend/pkg/api/doccreation 0.111s`
- 前端执行 `node -p ...package.json...`：通过，解析到 `name=code-scalpel-web`、`dev=next dev`、`build=next build`、`test=vitest run`

### 执行中的异常与处理

- 两个新仓库首次 `git commit` 失败：新仓库没有本地 `user.name` / `user.email`。处理方式：读取原仓库 local Git 身份，并只写入两个新仓库的 local config；未改全局配置。
- 后端首次 HTTPS push 失败：GitHub 拒绝 OAuth token 更新 `.github/workflows/ci.yml`，原因是 token 缺少 `workflow` scope。处理方式：把两个新仓库 origin 统一切换为 SSH alias `gh-ha`，后端使用 SSH push 成功。

## 未处理告警

- npm audit / Node engine / frontend lint warning 不在本任务处理。
- 本任务不执行任何仓库删除、删卷或清理类命令。
- 后端仓库仍包含部分可能引用原单体前端路径的部署配置；该部署拓扑整理不是本任务范围，应后续单独处理。
