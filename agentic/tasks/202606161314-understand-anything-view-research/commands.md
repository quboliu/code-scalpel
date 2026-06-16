| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && pwd && git status --short --branch` | 确认 task-id 时间、当前仓库与分支状态 | 成功，当前在 `main...origin/main` |
| 2 | `apply_patch` | 创建本次调研 task 目录与初始交付、命令记录 | 成功 |
| 3 | `web.open https://understand-anything.com/demo/` / `web.open https://github.com/Egonex-AI/Understand-Anything` | 查看 live demo 与 GitHub README | 成功，README 可读，demo 需浏览器实测 |
| 4 | `git clone --depth=1 https://github.com/Egonex-AI/Understand-Anything.git /tmp/understand-anything-research` | 克隆外部项目源码到 `/tmp`，避免污染本仓库 | 成功 |
| 5 | `ls .agents/skills/frontend-verify && test -d scripts/node_modules/puppeteer-core ...` | 确认真浏览器调研可用的本地 Puppeteer 依赖 | 成功 |
| 6 | `rg --files` / `find ...` / `rg -n "ReactFlow|...|layout"`（外部项目） | 定位 Understand-Anything dashboard 源码、组件、布局工具 | 成功，定位到 `understand-anything-plugin/packages/dashboard/src` |
| 7 | `sed -n ... App.tsx GraphView.tsx DomainGraphView.tsx KnowledgeGraphView.tsx store.ts ...`（外部项目） | 阅读 dashboard 关键状态机、结构视图、领域视图、知识视图、节点/侧栏/搜索/路径/过滤/导出组件 | 成功 |
| 8 | `which chromium...` | 定位本机 Chromium 可执行文件 | 成功，使用 `/usr/bin/chromium` |
| 9 | `node - <<'NODE' ... puppeteer ...`（首次 demo 交互脚本） | 实测 live demo 初始状态、点击层、搜索等交互 | 成功，首次点击受 onboarding 覆层影响，后续状态可读 |
| 10 | `node - <<'NODE' ... puppeteer ...`（第二次 demo 交互脚本） | 关闭 onboarding 后复测层点击、容器展开、Domain、Path | 失败一次，React Flow 某节点自动点击提示不可点击 |
| 11 | `node - <<'NODE' ... dispatchEvent click ...` | 改用 DOM click handler 复测 live demo 交互 | 成功，拿到初始 layer、layer detail、容器展开、Domain、Path 状态 |
| 12 | `node - <<'NODE' ... custom node click ...` | 专门验证点击文件节点后的右侧 NodeInfo 内容 | 成功，确认显示类型、复杂度、摘要、文件路径、Open Code、Tags |
| 13 | `rg --files web/app/src/app/(dashboard)/codesets/[id]/graph` / `rg -n ...` | 排查 Code Scalpel 当前 graph 模块和隐藏 `_v2` 实现 | 成功，发现默认 MapLibre、隐藏 `?engine=rf` React Flow `_v2` |
| 14 | `sed -n ... graph/page.tsx map/page.tsx V2GraphPage.tsx V2GraphView.tsx MapLibreView.tsx GraphInfoPanel.tsx` | 阅读本仓库现有 MapLibre 与 `_v2` 关键实现 | 成功 |
| 15 | `rg -n "mapInsight|fileGraph|communities|..." web/app/src/lib/api.ts ...` | 确认现有图谱接口、解释面板、布局社区、分析接口能力 | 成功 |
| 16 | `cat package.json && cat web/app/package.json ...` | 查看依赖时误以为仓库根有 `package.json` | 失败，仓库根无 `package.json` |
| 17 | `sed -n '1,125p' web/app/package.json` | 查看前端依赖是否已有 React Flow / ELK / graphology / MapLibre | 成功，现有依赖已覆盖主要适配需求 |
| 18 | `git status --short --branch` | 提交前确认本次只包含 task 文档 | 成功，仅有本 task 目录未跟踪 |
| 19 | `git add agentic/tasks/202606161314-understand-anything-view-research && git commit -m ...` | 提交调研交付文档 | 成功 |
| 20 | `git push` | 推送调研文档提交到远端 | 成功 |
