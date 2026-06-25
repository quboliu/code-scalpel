# 03 方案设计

## 候选方案

### 方案 A：复制工作区目录

- 做法：直接复制 `web/app` 和除 `web/app` 外目录。
- 优点：简单。
- 缺点：容易带入 `node_modules`、`.next`、`.data`、`.env` 等运行产物，不可接受。

### 方案 B：`git archive HEAD` 导出快照

- 做法：
  - 前端：`git archive HEAD web/app | tar --strip-components=2` 到新前端目录。
  - 后端：`git archive HEAD -- . ':(exclude)web/app'` 到新后端目录。
  - 分别 `git init`、commit、创建远端、push。
- 优点：只导出已跟踪文件；不污染新仓库；不需要删除原仓库内容。
- 缺点：不保留完整历史。

### 方案 C：git filter-repo 保留历史

- 做法：用历史过滤工具拆出两个仓库。
- 优点：可保留历史。
- 缺点：操作复杂，高风险，容易误伤历史；当前用户要求是开发期快速拆仓，不需要这么重。

## 最终方案

选择方案 B。

理由：用户强调开发期，不需要过度流程；同时明确禁止删除仓库。本方案只读当前仓库 HEAD，并在父目录创建两个新仓库，风险最小。

## 实施切片

1. 创建前端和后端本地目录。
2. 使用 `git archive HEAD` 导出前端和后端快照。
3. 为两个新仓库补充最小 README，说明来源和范围。
4. 初始化 Git，提交初始快照。
5. 用 `gh repo create --private` 创建远端并推送。
6. 验证本地/远端状态。
7. 在当前原仓库提交并推送本任务文档。

## 变更点

- 当前原仓库：仅新增 `agentic/tasks/202606251535-split-frontend-backend-repos/*`。
- 父目录：新增两个 sibling Git 仓库。
- GitHub：新增两个 private repos。

## Interface 与配置

- 原仓库 remote 不变。
- 新前端 remote：`origin -> quboliu/code-scalpel`。
- 新后端 remote：`origin -> quboliu/code-scalpel`。
- 新仓库默认分支：`main`。

## 兼容性

- 原仓库完全保留，可继续作为当前主仓库使用。
- 新仓库是独立快照，后续可逐步调整 CI / deployment。

## 回滚方案

本任务不删除任何原始资产。若新仓库创建结果不符合预期：

- 保留原 `code-scalpel` 仓库继续开发。
- 后续可另行创建修正仓库或调整新仓库内容。
- 不执行删除远端或删除本地仓库命令。

## 验证方案

- `git status --short --branch` 验证原仓库状态。
- `git status --short --branch` 验证两个新仓库干净。
- `git remote -v` 验证两个新仓库远端。
- `gh repo view` 验证两个 GitHub repo 存在。
- `git ls-files | wc -l` 验证新仓库已跟踪文件。
- 前端仓库检查 `package.json`、`src/`、`public/` 存在。
- 后端仓库检查 `go.mod`、`cmd/`、`internal/`、`pkg/`、`deployments/` 存在且 `web/app` 不存在。

## 纪律约束

本任务不得执行任何删除仓库、删除 `.git`、删除 worktree、删除远端、`git reset --hard`、清仓式 Git 清理、删卷或删除仓库目录的命令。
