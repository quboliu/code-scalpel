# 02 现状分析：合并所有 Worktree 分支并部署验证

## 文档信息

- Task ID: 202605220902-merge-worktree-branches
- 日期: 2026-05-22
- 负责人: Codex

## 1. 当前工作区状态

当前主工作区：

- 分支：`main`
- HEAD：`3c1a0d4 docs(change): record worktree branch check`
- 与 `origin/main`：同步
- 未跟踪项：
  - `.antigravitycli/`
  - `.claude/worktrees/`
  - `docs/change/202605220855-latest-task-check/`

以上未跟踪项不属于本次合并范围，不应混入提交。

## 2. Worktree 分支清单

| 分支 | Worktree | HEAD | 状态 |
| --- | --- | --- | --- |
| `worktree-agent-ada25866cd1958aa6` | `.claude/worktrees/agent-ada25866cd1958aa6` | `0a1f737` | locked，独有 1 个提交 |
| `worktree-agent-aef96f72a320ef12f` | `.claude/worktrees/agent-aef96f72a320ef12f` | `2046371` | locked，独有 1 个提交 |
| `worktree-agent-aff3cef65056f2b6c` | `.claude/worktrees/agent-aff3cef65056f2b6c` | `c35298e` | locked，独有 1 个提交 |
| `feat/overview-enhancement` | `../feat/overview-enhancement` | `895c8f0` | 跟踪 `origin/feat/overview-enhancement`，独有 6 个提交 |

## 3. 分支内容概览

### 3.1 `worktree-agent-ada25866cd1958aa6`

- 功能提交：`feat(doc-collection): markdown 正文支持渲染图表 fenced block`
- 主要影响：
  - `MarkdownView.tsx`
  - `MarkmapDiagram.tsx`
  - Doc Collection 页面和侧边模块
  - `web/app/package.json` / `package-lock.json`
- 预期冲突：
  - `MarkdownView.tsx` 与当前 Things 主题默认化改动冲突。
  - `package-lock.json` 与近期前端依赖变更冲突。

### 3.2 `worktree-agent-aef96f72a320ef12f`

- 功能提交：`feat(draw): 新增 markmap 思维导图引擎`
- 主要影响：
  - Draw engine registry、prompt、模板、语言支持
  - diagramset DTO 与风格标签
  - `web/app/package.json` / `package-lock.json`
- 预期冲突：
  - `package-lock.json`
  - 历史任务文档 `04-verification.md` add/add 冲突。

### 3.3 `worktree-agent-aff3cef65056f2b6c`

- 功能提交：`feat(codeset): 上传从独立标签页改为概览页弹窗`
- 主要影响：
  - Codeset layout、overview page、upload page
  - 新增 `upload-dialog.tsx`
  - `Dialog` UI 组件
- 预期冲突：
  - 历史任务文档 `04-verification.md` add/add 冲突。

### 3.4 `feat/overview-enhancement`

- 功能提交：
  - `feat(space): harden launch readiness`
  - `docs(space): record implementation commands`
  - `feat(space): add project space profile cards`
  - `docs(space): incorporate profile card review feedback`
  - `docs(space): design profile card workspace`
  - `docs(codewiki): document golang go codewiki analysis`
- 主要影响：
  - 新增 Space API 与模型：`pkg/api/space/*`、`internal/models/project_space.go`
  - Agent space profile：`pkg/agent/space_profile.go`
  - 前端 Space 页面：`codesets/[id]/space/page.tsx`
  - `web/app/src/lib/api.ts` 与 i18n
  - 启动和路由注册
- 风险：
  - 公共接口新增，需要接口、构建与部署验证。

## 4. 调用链与数据流

- Space：前端 `web/app/src/lib/api.ts` 调用后端 `pkg/api/space` 路由，服务层组合项目、agent、文档或分析上下文生成 profile 数据。
- Draw Markmap：前端 Draw engine registry 选择 `markmap` engine，模板和 prompt 输出 markmap 源文本，可能依赖新增前端包渲染。
- Doc Markdown Diagram：`MarkdownView` 识别 fenced code block 并委托 diagram 组件渲染，同时必须兼容当前 Things 主题和 Markdown 扩展。
- Codeset 上传：Codeset 概览页触发上传弹窗，上传页面可能保留为兼容入口或复用弹窗组件。

## 5. 已知问题

- 所有 agent worktree 均基于较旧主线，合并时不能接受分支旧版本覆盖当前主线。
- `git merge-tree` 已预告多个冲突。
- 当前主线刚新增 Things Markdown 主题，`MarkdownView` 是高风险冲突点。
- 本地有未跟踪目录，需要严格控制暂存范围。

## 6. 上下游影响

- 上游：当前 `main`、远端 `origin/main`、worktree 分支内容。
- 下游：本地 Docker 部署、用户浏览器验收、后续 worktree 删除。

## 7. 结论

可以合并，但应逐分支合并、逐步解决冲突。合并后必须执行后端测试、前端构建、容器部署和关键页面冒烟验证。
