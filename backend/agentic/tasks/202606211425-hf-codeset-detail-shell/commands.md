# 命令与工具记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 获取 task-id 时间前缀 | 成功，输出 `202606211425` |
| 2 | `git status --short` | 检查初始工作区状态 | 成功，初始无输出 |
| 3 | `ls agentic/tasks/202603100322-_template` | 查看任务文档模板 | 成功，确认模板文件列表 |
| 4 | `sed -n '1,260p' web/app/src/app/(dashboard)/codesets/[id]/layout.tsx` | 读取目标 layout 文件 | 失败，shell 未转义括号路径 |
| 5 | `sed -n '1,260p' web/app/src/app/(dashboard)/codesets/[id]/page.tsx` | 读取目标 overview 文件 | 失败，shell 未转义括号路径 |
| 6 | `sed -n '1,320p' web/app/src/app/(dashboard)/codesets/[id]/_components.tsx` | 读取目标共享组件文件 | 失败，shell 未转义括号路径 |
| 7 | `sed -n '1,260p' docs/hf-design-system.md` | 读取 HF 设计系统规范 | 成功 |
| 8 | `sed -n '1,260p' "web/app/src/app/(dashboard)/codesets/[id]/layout.tsx"` | 读取目标 layout 文件 | 成功 |
| 9 | `sed -n '1,260p' "web/app/src/app/(dashboard)/codesets/[id]/page.tsx"` | 读取目标 overview 文件首段 | 成功 |
| 10 | `sed -n '1,380p' "web/app/src/app/(dashboard)/codesets/[id]/_components.tsx"` | 读取目标共享组件文件首段 | 成功 |
| 11 | `sed -n '1,260p' "web/app/src/app/(dashboard)/codesets/page.tsx"` | 读取 codesets 列表金标准页 | 成功 |
| 12 | `sed -n '260,620p' "web/app/src/app/(dashboard)/codesets/[id]/page.tsx"` | 读取 overview 中段 | 成功 |
| 13 | `sed -n '380,760p' "web/app/src/app/(dashboard)/codesets/[id]/_components.tsx"` | 读取共享组件后段 | 成功 |
| 14 | `sed -n '1,260p' "_reference/csghub/frontend/src/components/shared/RepoTabs.vue"` | 读取 CSGHub 详情 tab 参考 | 成功 |
| 15 | `sed -n '1,260p' "_reference/hugging-face-clone/app/datasets/TabsLayout/index.client.tsx"` | 读取 HF clone active tab 参考 | 成功 |
| 16 | `sed -n '620,1040p' "web/app/src/app/(dashboard)/codesets/[id]/page.tsx"` | 读取 overview JSX 后段 | 成功 |
| 17 | `wc -l ...` | 查看目标文件行数 | 成功 |
| 18 | `rg "export function|export const|export type" "web/app/src/app/(dashboard)/codesets/[id]/_components.tsx"` | 核对共享组件导出清单 | 成功 |
| 19 | `rg "from '@/components/hf|components/hf" web/app/src/components/hf web/app/src/app/(dashboard)/codesets -n` | 查找 HF 组件用法 | 失败，shell 未转义括号路径 |
| 20 | `rg "from '@/components/hf|components/hf" web/app/src/components/hf "web/app/src/app/(dashboard)/codesets" -n` | 查找 HF 组件用法 | 成功 |
| 21 | `sed -n '1,220p' web/app/src/components/hf/Tag.tsx` | 读取 `hf/Tag` API | 成功 |
| 22 | `sed -n '1,220p' web/app/src/components/hf/PageHeader.tsx` | 读取 `hf/PageHeader` API | 成功 |
| 23 | `sed -n '1,220p' web/app/src/components/hf/EmptyState.tsx` | 读取 `hf/EmptyState` API | 成功 |
| 24 | `sed -n '1,220p' web/app/src/components/hf/AssetCard.tsx` | 读取 `hf/AssetCard` API | 成功 |
| 25 | `sed -n '1,220p' agentic/tasks/202603100322-_template/01-requirements.md` | 读取需求模板 | 成功 |
| 26 | `sed -n '1,220p' agentic/tasks/202603100322-_template/02-current-state.md` | 读取现状模板 | 成功 |
| 27 | `sed -n '1,260p' agentic/tasks/202603100322-_template/03-design.md` | 读取设计模板 | 成功 |
| 28 | `sed -n '1,180p' agentic/tasks/202603100322-_template/commands.md` | 读取命令模板 | 失败，模板目录无此文件 |
| 29 | `sed -n '1,220p' agentic/tasks/202603100322-_template/04-verification.md` | 读取验证模板 | 成功 |
| 30 | `sed -n '1,220p' agentic/tasks/202603100322-_template/05-delivery.md` | 读取交付模板 | 成功 |
| 31 | `rg "interface Project|type Project" web/app/src/lib -n` | 查找 Project 类型 | 成功 |
| 32 | `rg "projectOverview|layout..." web/app/src/lib web/app/src -n` | 查找相关 i18n key 和引用 | 成功 |
| 33 | `sed -n '45,95p' web/app/src/lib/api.ts` | 读取 Project/Job 类型字段 | 成功 |
| 34 | `mkdir -p agentic/tasks/202606211425-hf-codeset-detail-shell` | 创建任务目录 | 成功 |
| 35 | `apply_patch` | 新增 01/02/03/commands 初版任务文档 | 成功 |
| 36 | `sed -n '1,220p' web/app/src/components/ui/button.tsx` | 确认 Button 支持 `asChild` | 成功 |
| 37 | `apply_patch` | 修改 `layout.tsx` 为 HF 实体头与 tab nav | 成功 |
| 38 | `sed -n '1,180p' web/app/src/components/ui/card.tsx` | 确认 Card className 可覆盖 | 成功 |
| 39 | `apply_patch` | 修改 `page.tsx` imports、状态 icon、统计卡和 section helper | 成功 |
| 40 | `apply_patch` | 修改 overview 产物状态卡片样式 | 成功 |
| 41 | `apply_patch` | 给产物状态区补 locale 分支和英文文案 | 成功 |
| 42 | `apply_patch` | 修改 overview 顶部操作区为 HF 白底卡片 | 成功 |
| 43 | `sed -n '620,760p' "web/app/src/app/(dashboard)/codesets/[id]/page.tsx"` | 审阅 overview 顶部 JSX | 成功 |
| 44 | `sed -n '760,860p' "web/app/src/app/(dashboard)/codesets/[id]/page.tsx"` | 审阅 overview 中段 JSX | 成功 |
| 45 | `apply_patch` | 修改产物状态调用、项目画像 section 和卡片样式 | 成功 |
| 46 | `sed -n '840,940p' "web/app/src/app/(dashboard)/codesets/[id]/page.tsx"` | 审阅 timeline JSX | 成功 |
| 47 | `sed -n '940,1010p' "web/app/src/app/(dashboard)/codesets/[id]/page.tsx"` | 审阅 timeline 结尾 JSX | 成功 |
| 48 | `apply_patch` | 修改 timeline 为 HF section 和 `EmptyState` | 成功 |
| 49 | `rg "Badge|getStatusColor|variant=\"warning\"|amber|yellow" "web/app/src/app/(dashboard)/codesets/[id]/page.tsx"` | 检查 overview 去金和旧 helper 残留 | 成功，仅剩必要 `Badge` |
| 50 | `rg "产物状态|重跑|知识图谱|..." "web/app/src/app/(dashboard)/codesets/[id]/page.tsx"` | 检查新增/保留硬编码中文是否有英文分支 | 成功，确认均有 locale 分支或为注释 |
| 51 | `rg "amber|yellow|Badge|getStatusColor|bg-black|text-white" ...layout/page` | 检查 layout/page 去金和 active pill | 成功 |
| 52 | `rg "amber|yellow|bg-muted|bg-card|rounded-md|variant=\"warning\"|..." "_components.tsx"` | 搜索共享组件待收敛样式 | 成功 |
| 53 | `apply_patch` | 修改 `_components.tsx` 状态色、WorkspaceTabButton、SummaryTile | 成功 |
| 54 | `apply_patch` | 修改 `_components.tsx` WorkflowStepTimeline 样式 | 成功 |
| 55 | `apply_patch` | 修改 `_components.tsx` Run/Artifact/RunSummary 样式 | 成功 |
| 56 | `apply_patch` | 修改 `_components.tsx` Evidence/Feedback/StudioTopNav/QuickLink 样式 | 成功 |
| 57 | `rg "amber|yellow|variant=\"warning\"|bg-muted|bg-card|rounded-md" "_components.tsx"` | 检查共享组件去金和旧背景残留 | 成功，无匹配，退出码 1 表示无结果 |
| 58 | `sed -n '1,220p' "web/app/src/app/(dashboard)/codesets/[id]/layout.tsx"` | 静态审阅 layout 最终结构 | 成功 |
| 59 | `sed -n '620,1010p' "web/app/src/app/(dashboard)/codesets/[id]/page.tsx"` | 静态审阅 overview 最终结构 | 成功 |
| 60 | `rg "export function|export const|export type" "_components.tsx"` | 核对共享组件导出清单 | 成功，导出保持不变 |
| 61 | `rg "href: \`/codesets/\\$\\{codesetId\\}|..." "layout.tsx"` | 核对 tab href 和 active 逻辑 | 失败，反引号 quoting 错误 |
| 62 | `rg 'href: \`/codesets/\\$\\{codesetId\\}|...' "layout.tsx"` | 用单引号重跑 tab href 和 active 逻辑检查 | 成功 |
| 63 | `rg "api\\.|useQuery|useMutation|UploadDialog|..." "page.tsx"` | 核对 overview 数据获取与动作保留 | 成功 |
| 64 | `rg "amber|yellow|variant=\"warning\"|getStatusColor" ...三个目标文件` | 检查去金残留 | 成功，发现 `_components.tsx` 未使用 import 残留 |
| 65 | `git diff --check -- ...三个目标文件` | 检查三个目标文件 diff whitespace | 成功 |
| 66 | `rg "getStatusColor" "_components.tsx"` | 确认 import 是否仍被使用 | 成功，仅 import 匹配 |
| 67 | `apply_patch` | 删除 `_components.tsx` 未使用 `getStatusColor` import | 成功 |
| 68 | `git diff --check` | 全量 diff whitespace 检查 | 成功 |
| 69 | `git diff --name-only` | 检查应用代码改动范围 | 成功，列出三个目标 shell 文件 |
| 70 | `rg "amber|yellow|variant=\"warning\"|getStatusColor" ...三个目标文件` | 最终去金检查 | 成功，无匹配，退出码 1 表示无结果 |
| 71 | `rg "export function|export const|export type" "_components.tsx"` | 最终导出清单检查 | 成功 |
| 72 | `git status --short` | 查看最终工作区状态 | 成功，显示三个目标文件修改和任务文档新增 |
| 73 | `git diff --stat -- ...三个目标文件` | 查看三个目标文件 diff 规模 | 成功 |
| 74 | `git diff -- "layout.tsx" | sed -n '1,260p'` | 审阅 layout diff | 成功 |
| 75 | `git diff -- "page.tsx" | sed -n '1,260p'` | 审阅 page diff | 成功 |
| 76 | `apply_patch` | 整理 `page.tsx` profile action fragment 缩进 | 成功 |
| 77 | `git diff --check` | 缩进整理后重新检查 whitespace | 成功 |
| 78 | `apply_patch` | 新增 04/05 交付文档并更新命令记录 | 成功 |
| 79 | `git diff --check` | 最终检查已跟踪文件 diff whitespace | 成功 |
| 80 | `git status --short` | 最终查看工作区状态 | 成功 |
| 81 | `rg "amber|yellow|variant=\"warning\"|getStatusColor" ...三个目标文件` | 最终去金检查 | 成功，无匹配，退出码 1 表示无结果 |
| 82 | `rg "export function|export const|export type" "_components.tsx"` | 最终导出清单检查 | 成功 |
| 83 | `rg -n "[[:blank:]]+$" agentic/tasks/202606211425-hf-codeset-detail-shell` | 检查新增任务文档尾随空格 | 成功，无匹配，退出码 1 表示无结果 |
| 84 | `find agentic/tasks/202606211425-hf-codeset-detail-shell -maxdepth 1 -type f -printf '%f\n' | sort` | 确认任务文档文件清单 | 成功 |
| 85 | `rg -n "[[:blank:]]+$" agentic/tasks/202606211425-hf-codeset-detail-shell` | 命令记录补写后再次检查任务文档尾随空格 | 成功，无匹配，退出码 1 表示无结果 |
| 86 | `git status --short` | 最终确认工作区状态 | 成功 |
| 87 | `git diff --check` | 最终确认已跟踪文件 diff whitespace | 成功 |
| 88 | `apply_patch` | 补记最终三条验证命令到 `commands.md` | 成功 |
