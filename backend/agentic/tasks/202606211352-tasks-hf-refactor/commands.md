# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，输出 `202606211352` |
| 2 | `git status --short` | 检查工作区初始状态 | 成功，输出为空 |
| 3 | `rg --files web/app/src/app web/app/src/components docs _reference/hugging-face-clone/app/datasets _reference/hugging-face-clone/ui/components/Button \| sed -n '1,160p'` | 搜索 HF 参考、目标代码与文档入口 | 成功 |
| 4 | `wc -l ...` | 估算金标准和目标页面规模 | 成功 |
| 5 | `rg --files web/app/src/components/hf web/app/src/lib web/app/src/hooks \| sed -n '1,200p'` | 查看 HF 组件与相关 lib | 成功 |
| 6 | `sed -n ... docs/hf-design-system.md` | 阅读 HF 设计契约 | 成功 |
| 7 | `sed -n ... _reference/hugging-face-clone/...` | 阅读 HF 参考实现和按钮原语 | 成功 |
| 8 | `sed -n ... web/app/src/components/hf/*` | 阅读现有 HF 组件 API | 成功 |
| 9 | `sed -n ... web/app/src/app/(dashboard)/{codesets,tasks,studio}/page.tsx` | 阅读金标准页面实现 | 成功 |
| 10 | `sed -n ... web/app/src/app/(dashboard)/tasks/{all,agent,routines,services}/page.tsx` | 阅读目标任务子页面 | 成功 |
| 11 | `sed -n ... web/app/src/app/(dashboard)/tasks/routines/[id]/page.tsx` | 阅读例程详情页面 | 成功 |
| 12 | `rg --files web/app/src/components/tasks web/app/src/components/routines \| sed -n '1,200p'` | 搜索任务相关组件 | 失败；`components/routines` 不存在，但成功列出 `components/tasks` |
| 13 | `sed -n ... web/app/src/components/tasks/*` | 阅读任务行、筛选、徽标组件 | 成功 |
| 14 | `rg "tasks\\.|agent\\.obs|observability\\.|routines|routine" web/app/src/lib/i18n.tsx` | 检查现有 i18n key | 成功 |
| 15 | `rg "export interface Routine|type Routine|routines" -n web/app/src/lib/api.ts` | 检查 Routine API 类型 | 成功 |
| 16 | `sed -n ... web/app/src/lib/tasks/{types.ts,useUnifiedTasks.ts}` | 检查统一任务模型和轮询逻辑 | 成功 |
| 17 | `rg "bg-amber|text-amber|yellow|gold|orange" ...` | 检查目标范围内金/黄/琥珀色使用 | 成功，发现 routine/services/task badge 相关 tone |
| 18 | `find web/app/src/app/(dashboard)/tasks ...` | 查看 tasks 路由文件 | 成功 |
| 19 | `sed -n ... web/app/src/app/(dashboard)/tasks/layout.tsx` | 阅读 Tasks layout | 成功 |
| 20 | `find agentic/tasks/202603100322-_template ...` | 阅读任务文档模板 | 部分失败；`printf` 参数处理报错，但模板内容已输出 |
| 21 | `mkdir -p agentic/tasks/202606211352-tasks-hf-refactor` | 创建任务文档目录 | 成功 |
| 22 | `apply_patch` | 创建 `01`、`02`、`03` 与初始 `commands.md` | 成功 |
| 23 | `update_plan` | 记录实施切片状态 | 成功 |
| 24 | `apply_patch` | HF 化 `tasks/all/page.tsx` | 成功 |
| 25 | `apply_patch` | HF 化 `tasks/agent/page.tsx` | 成功，随后发现旧尾段残留 |
| 26 | `sed -n ... tasks/agent/page.tsx` | 检查 Agent 页面 patch 结果 | 成功，发现旧 markup 残留 |
| 27 | `apply_patch` | 清理 Agent 页面旧尾段和 stale imports | 成功 |
| 28 | `rg ... web/app/src/lib/api.ts` | 检查 Agent observability 类型 | 成功 |
| 29 | `apply_patch` | 为 Agent 页面补 `ReactNode` 类型导入 | 成功 |
| 30 | `apply_patch` | HF 化 `tasks/services/page.tsx` | 成功，随后发现旧尾段残留 |
| 31 | `sed -n ... tasks/services/page.tsx` | 检查 Services 页面 patch 结果 | 成功，发现旧 markup 残留 |
| 32 | `apply_patch` | 清理 Services 页面旧尾段 | 成功 |
| 33 | `rg "Card\\|Badge\\|..." tasks/services/page.tsx` | 检查 Services 页面旧组件和金色类 | 成功，仅剩 HF `CardSkeleton` 命中 |
| 34 | `apply_patch` | 重写 `tasks/routines/page.tsx` 为 HF 化例程列表与表单 | 成功 |
| 35 | `apply_patch` | 重写 `tasks/routines/[id]/page.tsx` 为 HF 化例程详情 | 成功 |
| 36 | `rg -n "tasks\\.servicesDesc" web/app/src/lib/i18n.tsx` | 定位 i18n 插入位置 | 成功 |
| 37 | `apply_patch` | 新增 routine EN/ZH 文案 | 成功 |
| 38 | `rg ... target pages` | 扫描旧 UI 组件导入与 amber/yellow/gold/orange 类 | 成功，无目标违规匹配；本地 `Badge` helper 与 HF `CardSkeleton` 为预期 |
| 39 | `rg "tasks\\.routines\\." ...` | 对照 routine 页面使用 key 与 i18n key | 成功 |
| 40 | `git diff --check` | 检查 diff whitespace | 成功 |
| 41 | `git diff --stat` | 查看改动规模 | 成功 |
| 42 | `git status --short` | 查看工作区改动 | 成功 |
| 43 | `rg "React\\." ...` | 检查是否有缺失 React namespace 导入 | 成功，无匹配 |
| 44 | `rg "@/components/hf" target pages` | 确认目标页复用 HF 组件 | 成功 |
| 45 | `rg feature-preservation patterns` | 检查 query、polling、mutation、row/live/external-link 入口 | 成功 |
| 46 | `apply_patch` | 移除 routine detail 重复返回按钮和未用 Button import | 成功 |
| 47 | `git diff --check` | 最终 diff whitespace 检查 | 成功 |
| 48 | `rg "React\\.|from '@/components/ui/(card\|badge\|skeleton)'|..." target pages` | 最终 stale import 与金色类检查 | 成功，无匹配 |
| 49 | `apply_patch` | 创建 `04-verification.md`、`05-delivery.md` 并更新命令日志 | 成功 |
| 50 | `git diff --check` | 文档写入后的最终 whitespace 检查 | 成功 |
| 51 | `git status --short` | 查看最终工作区状态 | 成功 |
| 52 | `find agentic/tasks/202606211352-tasks-hf-refactor -maxdepth 1 -type f -print \| sort` | 确认任务文档齐全 | 成功 |
