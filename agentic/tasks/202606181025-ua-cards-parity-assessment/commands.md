# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，得到 `202606181025` |
| 2 | `git status --short --branch` | 确认当前分支和工作区状态 | 成功，位于 `main`，与 `origin/main` 同步且初始干净 |
| 3 | `find agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components -maxdepth 1 -type f -name '*.tsx' -printf '%f\n' \| sort` | 列出 UA dashboard 组件 | 成功 |
| 4 | `find web/app/src/app/'(dashboard)'/codesets/[id]/graph/cards/components -maxdepth 1 -type f -name '*.tsx' -printf '%f\n' \| sort` | 列出本地 Cards 组件 | 成功 |
| 5 | `rg -n "PathFinder|CommandPalette|DiffToggle|ExportMenu|Theme|Persona|Onboarding|Breadcrumb|History|Trail|Search|Filter|Mobile|Warning|CodeViewer|NodeTooltip|LayerLegend|KnowledgeGraph|DomainGraph|LearnPanel|TokenGate|Portal" web/app/src/app/'(dashboard)'/codesets/[id]/graph/cards agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src -S` | 粗略搜索 UA 与本地功能关键词 | 成功，输出较长 |
| 6 | `find web/app/src/app/'(dashboard)'/codesets/[id]/graph/cards/components/hooks -maxdepth 1 -type f -name '*.ts' -printf '%f\n' \| sort` | 列出本地 Cards hooks 状态拆分 | 成功 |
| 7 | `sed -n '1,260p' agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/App.tsx` | 查看 UA App 数据加载、TokenGate 与顶层组件结构 | 成功 |
| 8 | `sed -n '260,740p' agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/App.tsx` | 查看 UA dashboard 主交互、sidebar、视图切换和 modal 结构 | 成功 |
| 9 | `sed -n '90,210p' agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/store.ts` | 查看 UA store 状态机能力 | 成功 |
| 10 | `sed -n '1,220p' web/app/src/app/'(dashboard)'/codesets/[id]/graph/cards/components/CardsGraphView.tsx` | 查看本地 Cards 顶层状态和组件接入 | 成功 |
| 11 | `mkdir -p agentic/tasks/202606181025-ua-cards-parity-assessment` | 创建评估任务目录 | 成功 |
| 12 | `apply_patch` | 创建评估交付文档与命令记录 | 成功 |
