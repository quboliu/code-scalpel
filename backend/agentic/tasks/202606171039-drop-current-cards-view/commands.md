# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch && git branch --show-current && git merge-base HEAD origin/main` | 确认当前分支、跟踪关系与主分支分叉点 | 成功；当前在 `feat/graph-cards-view`，merge-base 为 `4697b5fa5012b5d6d15b209d95633d00e35ee529` |
| 2 | `git diff --stat origin/main...HEAD` | 查看 Cards 分支相对主分支的改动范围 | 成功；Cards 实现文件均为 feature 分支新增 |
| 3 | `git diff origin/main...HEAD -- web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx` | 查看图谱 dispatcher 的 Cards 入口差异 | 成功；确认 `view=cards` 入口在 feature 分支引入 |
| 4 | `git diff origin/main...HEAD -- web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/lib/geojsonApi.ts` | 查看共享 GeoJSON API 差异 | 成功；确认是错误详情诊断改进，非 Cards 渲染实现 |
| 5 | `cat package.json` | 查看根目录 npm 脚本 | 失败；仓库根目录没有 `package.json` |
| 6 | `cat web/app/package.json` | 查看前端测试与构建脚本 | 成功 |
| 7 | `mkdir -p agentic/tasks/202606171039-drop-current-cards-view` | 创建本次任务目录 | 成功 |
| 8 | `apply_patch` | 移除旧 Cards dispatcher 分支、旧实现文件、旧实现任务文档，并新增本次任务文档 | 成功 |
| 9 | `rg -n "CardsGraph\|CardsMapLibre\|cardsModel\|cardsProjection\|cardsMapLibre\|view=cards\|graph/cards" web/app/src` | 检查代码层旧 Cards 引用残留 | 成功；无命中 |
| 10 | `npm run test -- geojson-api` | 验证共享 GeoJSON 错误详情测试 | 成功；1 个测试文件通过 |
| 11 | `npm run build` | 验证前端生产构建 | 成功；仅有既有 ESLint warning |
| 12 | `git diff --stat` / `git diff --name-status` | 审查本次删除范围 | 成功；范围符合旧 Cards 删除与 dispatcher 回退 |
| 13 | `git diff --cached --check` | 提交前检查 staged diff 格式 | 失败；3 个任务文档 EOF 多余空行，已修复后重跑 |
