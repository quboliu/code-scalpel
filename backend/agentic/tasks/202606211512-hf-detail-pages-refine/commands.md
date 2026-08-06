# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && pwd && rg --files ...` | 获取任务时间、确认工作目录、初步列出相关文件 | 成功，任务时间为 `202606211512` |
| 2 | `sed -n '1,220p' agentic/tasks/202603100322-_template/01-requirements.md` | 查看任务文档模板 | 成功 |
| 3 | `sed -n '1,260p' docs/hf-design-system.md` | 阅读 HF 设计系统规范 | 成功 |
| 4 | `rg --files ... | rg 'hf|codesets/page.tsx|...'` | 定位 HF 组件、金标准页与目标页 | 成功 |
| 5 | `sed -n ... codesets/page.tsx / diagram-sets/page.tsx / doc-collections/page.tsx / _reference/...` | 阅读金标准页与 HF 参考源码 | 成功 |
| 6 | `mkdir -p agentic/tasks/202606211512-hf-detail-pages-refine` | 创建任务文档目录 | 成功 |
| 7 | `apply_patch` | 创建 `01-requirements.md` 与初始 `commands.md` | 成功 |
| 8 | `wc -l ...` + `rg "(useQuery|useMutation|...)" ...` | 统计目标页规模并定位数据流/动作入口 | 成功，确认两个详情页为 300+ 行编辑/查看页，`analysis-templates` 为 7 行 |
| 9 | `sed -n '1,380p' diagram-sets/[id]/page.tsx` 等 | 完整阅读目标页与 HF 组件 API | 成功 |
| 10 | `sed -n ... skills/page.tsx` + `sed -n ... hf/*` | 确认 `/skills` 已承载 HF 视觉面，并阅读共享组件 | 成功 |
| 11 | `rg "DocSideModules" -n web/app/src` + `sed -n ... DocSideModules.tsx` | 确认文档右侧模块影响范围 | 成功，`DocSideModules` 仅被文档详情页引用 |
| 12 | `rg "analysis-templates" -n web/app/src docs agentic | head -50` | 查证旧路由语义 | 成功但输出包含历史 tsbuildinfo 噪声；有效结果确认 `/analysis-templates` 是 redirect → `/skills` |
| 13 | `sed -n ... api.ts` + `rg "ENGINE_META"` | 查看图/文档数据字段与引擎颜色来源 | 成功 |
| 14 | `apply_patch` | 更新 `01-requirements.md`，新增 `02-current-state.md` 与 `03-design.md` | 成功 |
| 15 | `apply_patch` | HF 化 `diagram-sets/[id]/page.tsx` 外围 chrome、状态、区块 | 成功 |
| 16 | `sed -n '1,380p' diagram-sets/[id]/page.tsx` | 读回图详情页检查 JSX 与 imports | 成功 |
| 17 | `apply_patch` | HF 化 `doc-collections/[documentId]/page.tsx` 外围 chrome、只读分支、空态 | 成功 |
| 18 | `sed -n '1,430p' doc-collections/[documentId]/page.tsx` | 读回文档详情页检查 JSX 与核心回调 | 成功 |
| 19 | `apply_patch` | HF 化 `DocSideModules.tsx` 右侧模块 chrome | 成功 |
| 20 | `apply_patch` | 更新 `analysis-templates/page.tsx` 注释，保持重定向不变 | 成功 |
| 21 | `rg "amber|yellow|gold|..." ...` | 检查目标文件去金与旧样式残留 | 成功，`amber/yellow/gold` 无命中；`CardSkeleton` 命中为预期 HF 组件 |
| 22 | `rg "api.diagramSets.createVersion|..." diagram-sets/[id]/page.tsx` | 确认图详情核心 API/组件仍存在 | 成功 |
| 23 | `rg "api.documents.update|..." doc-collections/[documentId]/page.tsx` | 确认文档详情核心 API/组件仍存在 | 成功 |
| 24 | `git diff --check` | 检查 diff 空白错误 | 成功，无输出 |
| 25 | `git diff --stat` | 查看改动范围 | 成功，4 个前端文件 + 任务文档 |
| 26 | `git diff --name-only` + `git diff -- ...` | 复查实际 diff 和改动文件 | 成功，未触碰其他页面或 globals |
| 27 | `apply_patch` | 将文档保存空闲态文案从 `Idle/空闲` 调整为 `Ready/就绪` | 成功 |
| 28 | `rg "Badge|Skeleton|tagColor|..." ...` + `git diff --check` | 第二轮静态复查 | 成功，无去金违规；空白检查通过 |
| 29 | `git diff --check` + `git status --short` + `rg "npm|docker|build" ...` | 最终空白检查、工作区范围确认、验证文档约束确认 | 成功，改动范围符合预期，未运行受限命令 |
