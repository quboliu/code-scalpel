# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606010548` |
| 2 | `rg --files web/app \| rg 'api\\.ts\|DocWorkbenchShell\|TopToolbar\|DrawShell\|workbench/doc/page\\.tsx\|studio/page\\.tsx\|i18n\|locale\|messages\|translations'` | 搜索本次相关前端文件 | 成功，定位 API、Studio、Doc、Draw、i18n 文件 |
| 3 | `rg -n "docCreation\|publishDraft\|workbench\\.doc\\.shell\\.publish\|Publish\|Unpublish\|published_revision\|published_version\|has_unpublished\|activeId\|openAsset\|loadDoc\|useSearchParams" web/app` | 搜索现有发布、深链和 activeId 相关实现 | 成功，确认 Doc 原 Publish 接 Export-to-Space、Studio doc 分支仍是 TODO |
| 4 | `ls -la agentic/tasks && ls -la agentic/tasks/202603100322-_template` | 查看任务目录和模板 | 成功，确认模板存在 |
| 5 | `sed -n '1,260p' web/app/src/lib/api.ts` 等多条 `sed` | 阅读 API、Doc、Studio、Draw、i18n 相关源码 | 成功，确认改动点 |
| 6 | `rg -n "function fetchApi\|class .*Error\|status === 409\|DiagramSet\|DocumentItem\|published_version_no\|published_revision_id\|latest_version_no\|authHeaders\|toast\\." web/app/src/lib/api.ts web/app/src -g '*.tsx' -g '*.ts'` | 搜索 ApiError、类型和 409 用法 | 成功，确认可复用 ApiError |
| 7 | `sed -n '1,220p' agentic/tasks/202603100322-_template/01-requirements.md && ... && sed -n '1,120p' agentic/tasks/202603100322-_template/commands.md` | 读取任务模板 | 失败，模板目录没有 `commands.md`；前几份模板内容已输出 |
| 8 | `mkdir -p agentic/tasks/202606010548-studio-s5-publish-entrypoints` | 创建本任务文档目录 | 成功 |
| 9 | `apply_patch` | 新增 01-05 与 commands.md 前置文档 | 成功 |
| 10 | `apply_patch` | 修改 `api.ts`，新增图/文 publish/unpublish 类型与方法 | 成功 |
| 11 | `apply_patch` | 修改 Doc 页面、Doc Shell、Studio 页面，接入深链、Export to Space 和 Doc 公共发布 | 成功 |
| 12 | `apply_patch` | 修改 Draw Shell 与 TopToolbar，接入 Draw 公共发布控件 | 成功 |
| 13 | `apply_patch` | 修改 `i18n.tsx`，新增/调整中英文文案 | 成功 |
| 14 | `rg -n "workbench\\.doc\\.shell\\.exportToSpace\|workbench\\.publish\\.|workbench\\.doc\\.shell\\.publish\|workbench\\.doc\\.publish\\.(title\|submit\|done)" ...` | 检查新旧文案 key 与引用 | 成功，确认引用已切换 |
| 15 | `rg -n "onPublish\|onExportToSpace\|doc\\.shell\\.publish\|Publish to Space\|Published to Space\|workbench\\.doc\\.publish\\.submit\|publishDraft" web/app/src` | 检查旧 Doc Publish 命名残留和 publishDraft 保留 | 成功，确认旧 API 保留、UI 已切换 |
| 16 | `npm run build`（工作目录 `web/app`） | 前端构建、lint/type check、页面生成 | 成功 |
| 17 | `git diff --stat` | 查看改动范围 | 成功，显示 7 个前端文件和任务文档目录变更 |
| 18 | `git diff --check` | 检查 patch 空白问题 | 成功，无输出 |
| 19 | `git status --short` | 查看工作区状态 | 成功，确认本任务文件未提交 |
| 20 | `apply_patch` | 更新验证、交付与命令记录 | 成功 |
| 21 | `git diff --check` | 文档更新后复查 patch 空白问题 | 成功，无输出 |
| 22 | `git status --short` | 文档更新后复查工作区状态 | 成功，确认未提交 |
| 23 | `git diff --stat` | 文档更新后复查前端改动范围 | 成功，前端仍为 7 个文件变更 |
