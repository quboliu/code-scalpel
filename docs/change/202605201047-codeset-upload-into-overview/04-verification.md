# 部署与验证

## 文档信息

- Task ID: 202605201047-codeset-upload-into-overview
- 日期: 2026-05-20

## 构建/编译检查

### 前端构建

- 命令: `cd web/app && npm install && npm run build`
- 结果: 通过。`next build` 全量类型检查无 error、无 warning。
- 关键证据:
  - `/codesets/[id]/upload` 路由体积由原上传页降为 `154 B`，与其它纯重定向路由（`/graph-templates` 154 B、`/analysis-templates`）一致，证明已变为轻量重定向页。
  - 构建产物路由列表中保留 `/codesets/[id]/upload`，确认旧路由未删除、不会 404。
  - `npm run build 2>&1 | grep -iE "error|warn|fail"`（排除 node_modules）无任何输出。

### 后端构建

- 本任务无后端改动，未执行 `go build`。

## 单元测试

- 本任务为前端 UI 交互改造，仓库该模块无对应前端单测，未新增/执行单测。

## 核心场景代码走查验证

| 验收项 | 验证方式 | 结果 |
| --- | --- | --- |
| 子导航不再出现「上传」标签 | 走查 `layout.tsx`，`tabs` 数组已删除 upload 项，`UploadCloud` import 已移除 | 通过 |
| 概览页页头「上传源码」打开弹窗 | 走查 `page.tsx`，页头按钮由 `<Link>` 改为 `onClick={() => setUploadDialogOpen(true)}` | 通过 |
| 概览页空状态「上传源码」打开弹窗 | 走查 `page.tsx`，空状态按钮同样改为 `onClick` 打开弹窗 | 通过 |
| 弹窗内完整上传流程 | 走查 `upload-dialog.tsx`，`uploadMutation` 完整保留 `getUrl → uploadToS3 → confirm` 调用链与五态渲染 | 通过 |
| 上传成功刷新概览数据 | 走查 `onSuccess` 同时 `invalidateQueries(['project'])` 与 `(['jobs'])` | 通过 |
| 上传中禁止关闭弹窗 | 走查 `handleOpenChange`/`onPointerDownOutside`/`onEscapeKeyDown` 在 `isBusy` 时拦截，`showCloseButton={!isBusy}` 隐藏关闭按钮 | 通过 |
| `/codesets/[id]/upload` 重定向 | 走查 `upload/page.tsx` 为服务端组件 `redirect(`/codesets/${params.id}`)` | 通过 |
| `next build` 通过 | 见上 | 通过 |

## 部署步骤记录

- 本任务为纯前端改动，部署随 web 应用常规构建发布即可，无额外步骤。
- 按任务约束，未运行任何 `docker compose` 命令。

## 实际验证结果记录

- 代码级、构建级验证全部通过。
- 部署级浏览器冒烟（实际打开弹窗、选择 ZIP、观察 Network 上传请求、上传成功后概览刷新、访问旧路由跳转）按任务安排由主 agent 集成后统一执行。

## 待集成验证（部署级，待主 agent 执行）

1. 进入任意代码集详情页，确认顶部子导航无「上传」标签。
2. 概览页点击页头「上传源码」按钮，确认弹出上传弹窗。
3. 在弹窗内选择一个 `.zip` 文件并点击「开始上传」，确认进度推进、成功提示出现，关闭弹窗后概览统计/时间线刷新。
4. 上传进行中点击遮罩与按 Esc，确认弹窗不关闭。
5. 直接访问 `/codesets/<某 id>/upload`，确认浏览器地址跳转到 `/codesets/<某 id>` 概览页，不出现 404。
6. 任务时间线空状态下点击「上传源码」，确认同样打开弹窗。

## 集成阶段验证（主 agent 于 2026-05-20 补充）

三任务并行完成后由主 agent 合并到 main 并统一构建部署：

- 合并：本任务分支 cherry-pick 至 main（commit `fdb60fc`），与另两任务无文件冲突。
- 构建：前端 Docker `npm ci` + `next build` 通过；frontend 镜像构建成功并部署。
- 冒烟：`/codesets/<id>`（概览）HTTP 200；直接访问 `/codesets/<id>/upload` 返回内含
  `NEXT_REDIRECT` 且目标为 `/codesets/<id>`，重定向生效、不 404。
- 待用户浏览器确认：概览页点「上传源码」弹出上传弹窗、弹窗内上传流程、
  上传中遮罩/Esc 不关闭。
