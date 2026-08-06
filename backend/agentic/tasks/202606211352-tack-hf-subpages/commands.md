# commands.md

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && pwd && git status --short` | 获取 task-id 时间戳、确认工作目录和初始工作区状态 | 成功；时间戳 `202606211352`，工作区无 `git status --short` 输出 |
| 2 | `rg --files web/app/src/app web/app/src/components docs _reference/hugging-face-clone/app _reference/hugging-face-clone/ui` | 搜索 mandatory references 与目标文件 | 成功 |
| 3 | `wc -l ...` | 评估 mandatory references 与目标页规模 | 成功；六个目标页约 1360 行 |
| 4 | `rg --files web/app/src/components/hf ...` | 搜索 HF 组件和 Tack 相关文件 | 成功 |
| 5 | `find agentic/tasks/202603100322-_template -maxdepth 1 -type f -print` | 查找任务文档模板 | 成功 |
| 6 | `sed -n ... docs/hf-design-system.md` | 阅读 HF 设计契约 | 成功 |
| 7 | `sed -n ... web/app/src/components/hf/*` | 阅读 HF 共享组件 API | 成功 |
| 8 | `sed -n ... _reference/hugging-face-clone/...` | 阅读 HF clone datasets 与 Button 参考 | 成功 |
| 9 | `sed -n ... web/app/src/app/(dashboard)/codesets/page.tsx ...` | 阅读 golden references | 成功 |
| 10 | `sed -n ... web/app/src/app/(dashboard)/tack/*/page.tsx` | 阅读六个目标页现状 | 成功 |
| 11 | `sed -n ... web/app/src/app/(dashboard)/tack/layout.tsx web/app/src/lib/i18n.tsx web/app/src/lib/api.ts` | 确认父级布局、i18n 和 API 类型/调用 | 成功 |
| 12 | `mkdir -p agentic/tasks/202606211352-tack-hf-subpages` | 创建任务文档目录 | 成功 |
| 13 | `apply_patch` | 新增 `01-requirements.md`、`02-current-state.md`、`03-design.md`、`commands.md` | 成功 |
| 14 | `apply_patch` | HF 化 `tack/tools/page.tsx` | 成功 |
| 15 | `apply_patch` | HF 化 `tack/skills/page.tsx` | 成功 |
| 16 | `apply_patch` | HF 化 `tack/workflows/page.tsx` | 成功 |
| 17 | `apply_patch` | HF 化 `tack/memory/page.tsx` | 成功 |
| 18 | `apply_patch` | HF 化 `tack/hooks/page.tsx` | 成功 |
| 19 | `apply_patch` | HF 化 `tack/llm/page.tsx` | 成功 |
| 20 | `git diff --check` | 检查 whitespace error | 成功；无输出 |
| 21 | `rg -n "from '@/components/ui/(card\|badge\|input)'...` | 检查目标页是否残留旧 Card/Badge/Input 依赖和 amber/yellow/gold 主题 | 成功；无命中（exit 1 表示无匹配） |
| 22 | `rg -n "PageHeader\|FilterRail\|AssetCard..."` | 检查 HF 组件复用情况 | 成功；目标页均有 HF 组件复用 |
| 23 | `rg -n "api\\.agent\\.|api\\.hooks\\.|api\\.observability\\." ...` | 检查目标页 API 调用仍存在 | 成功；原查询和 mutation 调用仍存在 |
| 24 | `git diff --stat && git status --short` | 查看改动范围 | 成功；仅六个目标页和新任务文档目录 |
| 25 | `git diff --name-only` | 确认已跟踪代码改动文件范围 | 成功；六个目标页 |
| 26 | `apply_patch` | 新增 `04-verification.md`、`05-delivery.md` 并补充命令记录 | 成功 |
| 27 | `git diff --check` | 最终 whitespace 检查 | 成功；无输出 |
| 28 | `git status --short` | 最终工作区状态检查 | 成功；六个目标页修改，新任务文档目录未跟踪 |
| 29 | `find agentic/tasks/202606211352-tack-hf-subpages -maxdepth 1 -type f -print` | 确认任务文档齐全 | 成功；六份文档存在 |
| 30 | `git diff --stat` | 查看最终代码 diff 规模 | 成功；代码改动限于六个目标页 |
| 31 | `git diff --check` | 命令记录补齐后的最终 whitespace 检查 | 成功；无输出 |
