# Commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，得到 `202606190008` |
| 2 | `sed -n ... CardsSearchBar.tsx / UA SearchBar.tsx / useCardsKeyboardShortcuts.ts` | 阅读本地和 UA 搜索交互实现 | 成功 |
| 3 | `rg -n "ua-cards-search|SearchBar|ArrowDown|..." ...` | 搜索现有搜索键盘测试和相关交互 | 成功，确认键盘导航已有，外部点击关闭缺失 |
| 4 | `apply_patch` | 创建任务文档 | 成功 |
| 5 | `apply_patch` | 为 `CardsSearchBar` 增加外部点击关闭逻辑，并补充搜索下拉回归测试 | 成功 |
| 6 | `npm run test -- ua-cards-search-keyboard-navigation.test.tsx` | 执行目标单测 | 失败，原因是测试使用了当前环境未启用的 `toBeInTheDocument` matcher |
| 7 | `npx tsc --noEmit` | 类型检查 | 失败，原因同样是 `toBeInTheDocument` 类型不存在 |
| 8 | `apply_patch` | 将测试断言改为 `expect(...).not.toBeNull()` | 成功 |
| 9 | `npm run test -- ua-cards-search-keyboard-navigation.test.tsx` | 重跑目标单测 | 成功，1 个测试文件、6 个测试通过 |
| 10 | `npx tsc --noEmit` | 重跑类型检查 | 成功 |
| 11 | `npm run lint` | 前端 lint | 成功，仅有既有 warning |
| 12 | `npm run build` | 前端生产构建 | 成功 |
| 13 | `scripts/deploy-frontend-cached.sh` | 部署到 3000 | 成功 |
| 14 | `frontend-verify` 自定义脚本 | 真实页面验证搜索下拉外部点击关闭 | 失败：下拉未关闭，查询仍保留 |
| 15 | `frontend-verify` 几何诊断脚本 | 确认外部点击命中元素 | 成功，点击目标为 `.react-flow__pane draggable`，确认为搜索容器外 |
| 16 | `apply_patch` | 将外部点击监听从冒泡阶段改为 capture phase | 成功 |
| 17 | `npm run test -- ua-cards-search-keyboard-navigation.test.tsx` | 修正后目标单测 | 成功，1 个测试文件、6 个测试通过 |
| 18 | `npx tsc --noEmit` | 修正后类型检查 | 成功 |
| 19 | `npm run lint` | 修正后 lint | 成功，仅有既有 warning |
| 20 | `npm run build` | 修正后生产构建 | 成功 |
| 21 | `scripts/deploy-frontend-cached.sh` | 修正后重新部署到 3000 | 成功 |
| 22 | `frontend-verify` 自定义脚本 | 真实页面复验搜索下拉外部点击关闭 | 成功：点击前下拉打开且 5 个候选，点击画布后下拉关闭，查询保持 `Analyze`，console error 为 0 |
| 23 | `sed -n ... 04-verification.md / 05-delivery.md / commands.md` | 查看任务文档状态 | 成功 |
| 24 | `git status --short --branch` | 检查工作区状态 | 成功，确认仅有本任务相关改动 |
| 25 | `git diff -- CardsSearchBar.tsx / ua-cards-search-keyboard-navigation.test.tsx` | 复核代码改动 | 成功 |
| 26 | `apply_patch` | 补齐验证、交付和命令记录 | 成功 |
| 27 | `git diff --check` | 提交前空白错误检查 | 成功 |
| 28 | `git diff --stat` | 提交前改动范围检查 | 成功，代码改动集中在搜索组件和搜索测试；未跟踪任务文档另行纳入 |
| 29 | `git status --short --branch` | 提交前工作区检查 | 成功，确认仅有本任务相关改动 |
| 30 | `git add ... && git diff --cached --check && git diff --cached --stat` | 暂存并检查提交内容 | 成功 |
| 31 | `git commit -m "feat(graph): 对齐 Cards 搜索外部关闭" -m "task: 202606190008-ua-cards-search-dismiss-parity"` | 提交本任务改动 | 成功 |
| 32 | `git push` | 推送到远端 `main` | 成功 |
