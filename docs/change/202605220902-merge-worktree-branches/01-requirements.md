# 01 需求分析：合并所有 Worktree 分支并部署验证

## 文档信息

- Task ID: 202605220902-merge-worktree-branches
- 需求标题: 合并所有 worktree 分支内容到当前主分支并调试部署
- 日期: 2026-05-22
- 负责人: Codex

## 1. 需求背景

当前仓库存在多个 Git worktree，对应若干未合入 `main` 的功能分支。用户希望将所有 worktree 分支内容合并到当前主分支，完成调试部署；用户在浏览器验收无误后，再删除所有 worktree 分支。

## 2. 目标与非目标

### 2.1 目标

- 将以下 worktree 分支内容合入当前 `main`：
  - `worktree-agent-ada25866cd1958aa6`
  - `worktree-agent-aef96f72a320ef12f`
  - `worktree-agent-aff3cef65056f2b6c`
  - `feat/overview-enhancement`
- 解决合并冲突，保留当前 `main` 上已闭环功能，同时整合分支新增能力。
- 执行构建、测试、部署和最小浏览器冒烟验证。
- 提交并推送合并结果，供用户浏览器验收。
- 在交付文档中记录未删除 worktree 分支的等待状态。

### 2.2 非目标

- 本阶段不删除 worktree 目录、不删除本地分支、不删除远端分支。
- 不重写各分支原始功能设计。
- 不把未跟踪本地工具目录混入提交。
- 不承诺完整人工浏览器验收，最终浏览器确认由用户完成。

## 3. 输入与输出

### 3.1 输入

- 当前 `main` 分支：`3c1a0d4`
- 4 个 worktree 分支的现有提交与文件改动。
- 现有 Docker Compose 部署配置与本地运行环境。

### 3.2 输出

- 合并后的 `main` 代码。
- 合并任务的需求、现状、设计、验证、交付和命令记录。
- 构建、测试、部署与冒烟验证结果。
- 等待用户浏览器验收后删除 worktree 分支的后续说明。

## 4. 影响范围

- 前端：Markdown 渲染、Doc Collection、Draw/Markmap、Codeset 概览上传入口、Space 页面与 API 调用。
- 后端：Space API、Agent space profile、启动路由注册、种子技能、diagramset 风格标签。
- 依赖：`web/app/package.json` 与 `package-lock.json` 可能合并新增前端依赖。
- 文档：多个历史任务目录和本任务目录。
- 部署：需要重新构建并更新本地服务容器。

## 5. 约束条件

- 合并前必须先完成需求、现状、设计文档。
- 不得混入 `.antigravitycli/`、`.claude/worktrees/`、`docs/change/202605220855-latest-task-check/` 等与本任务无关或未闭环内容。
- 冲突解决必须以当前 `main` 的最新功能为基底，补入 worktree 分支的新增能力，不得回退近期已上线改动。
- 删除 worktree 和分支必须等待用户浏览器验收确认。

## 6. 风险点

| 风险点 | 影响 | 应对 |
| --- | --- | --- |
| 分支基线较旧 | 合并可能覆盖或冲突近期主线功能 | 使用 `main` 为基底，逐分支合并并人工解决冲突 |
| `MarkdownView` 与 Things 主题近期改动重叠 | Markdown 能力可能回退 | 保留 Things 默认主题，补入 diagram fenced block 渲染能力 |
| `package-lock.json` 多分支冲突 | 前端构建失败 | 以 `package.json` 为事实源，重新执行安装或锁文件修复 |
| Space API 属于公共接口新增 | 可能影响后端路由和前端调用 | 执行 Go 测试、前端构建、接口冒烟和回滚预案 |
| 部署后浏览器行为异常 | 用户验收失败 | 保留回滚路径，先不删除 worktree 分支 |

## 7. 高风险附加要求

- 风险评估：本任务包含公共接口新增和多分支合并，按 P 级处理。
- 回滚方案：如部署失败或用户验收失败，使用合并前 `main` 提交 `3c1a0d4` 回退并重新部署；保留 worktree 分支用于重新拆分修复。
- 灰度/分批发布建议：本地先验证构建、接口和关键页面，再让用户浏览器验收；生产发布前建议先在测试环境验证 Space、Draw、Doc Collection 和 Codeset 上传路径。
- 监控观察点：后端启动日志、Space API HTTP 状态、前端构建错误、浏览器 Console、Docker 容器健康状态。

## 8. 验收标准

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 分支合并 | 4 个 worktree 分支的独有提交内容已整合进 `main` |
| AC-2 | 冲突解决 | `git status` 无未解决冲突，关键功能不回退 |
| AC-3 | 构建测试 | Go 测试与前端构建通过，或明确记录不可完成项 |
| AC-4 | 部署 | 本地服务成功更新，HTTP 冒烟可访问 |
| AC-5 | 浏览器验收准备 | 给出用户可验收的页面和状态说明 |
| AC-6 | 分支清理边界 | 用户确认前不删除 worktree 目录和分支 |

## 9. 结论

需求明确，可进入现状分析与方案设计。由于包含公共接口新增和部署验证，本任务按 P 级处理。
