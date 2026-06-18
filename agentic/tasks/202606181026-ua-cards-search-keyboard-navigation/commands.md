# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成任务时间前缀 | 成功，得到 `202606181026` |
| 2 | `git status --short --branch` | 确认当前分支和工作区状态 | 成功，位于 `main` 且初始干净 |
| 3 | `sed -n '1,220p' web/app/src/app/'(dashboard)'/codesets/[id]/graph/cards/components/CardsSearchBar.tsx` | 查看本地 Cards 搜索组件 | 成功 |
| 4 | `nl -ba web/app/src/app/'(dashboard)'/codesets/[id]/graph/cards/cards.module.css \| sed -n '1110,1215p'` | 查看搜索 dropdown 样式 | 成功 |
| 5 | `sed -n '1,220p' agentic/references/understand-anything/understand-anything-plugin/packages/dashboard/src/components/SearchBar.tsx` | 对照 UA 原生 SearchBar | 成功 |
| 6 | `apply_patch` | 创建任务需求、现状、设计、验证、交付和命令记录 | 成功 |
| 7 | `sed -n '1,240p' web/app/src/__tests__/codesets/ua-cards-layer-legend.test.tsx` | 参考现有组件测试写法 | 成功 |
| 8 | `sed -n '1,260p' web/app/src/__tests__/codesets/ua-cards-node-tooltip.test.tsx` | 参考现有组件测试写法 | 成功 |
| 9 | `sed -n '1,260p' web/app/src/__tests__/codesets/ua-cards-command-registry.test.tsx` | 参考现有测试 fixture 写法 | 成功 |
| 10 | `cat web/app/vitest.config.* 2>/dev/null \|\| true` | 查看 Vitest 配置 | 成功 |
| 11 | `apply_patch` | 实现搜索键盘导航、ARIA 标记和 active 样式 | 成功 |
| 12 | `apply_patch` | 新增搜索键盘导航组件测试 | 成功 |
| 13 | `npm run test -- src/__tests__/codesets/ua-cards-search-keyboard-navigation.test.tsx src/__tests__/codesets/ua-cards-search-mode.test.ts` | 首次运行测试 | 失败，测试环境没有 `toHaveAttribute` matcher |
| 14 | `npx tsc --noEmit` | 首次 TypeScript 检查 | 失败，`toHaveAttribute` matcher 类型不存在 |
| 15 | `apply_patch` | 改为 `getAttribute()` 断言 | 成功 |
| 16 | `npm run test -- src/__tests__/codesets/ua-cards-search-keyboard-navigation.test.tsx src/__tests__/codesets/ua-cards-search-mode.test.ts` | 复跑测试 | 成功，2 个文件 8 个用例通过 |
| 17 | `npx tsc --noEmit` | 复跑 TypeScript 检查 | 成功 |
| 18 | `npm run build` | 生产构建 | 成功，仅有既有 lint warnings |
| 19 | `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend` | 部署 frontend 到 3000 | 成功，容器重建并启动 |
| 20 | `sed -n '1,240p' .agents/skills/frontend-verify/SKILL.md` | 按 skill 要求读取真实前端验证流程 | 成功 |
| 21 | `docker compose -f deployments/docker-compose.yml ps frontend` | 查看 frontend 容器状态 | 成功，Up 且监听 3000 |
| 22 | `curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards` | HTTP 验证 Cards 页面 | 成功，返回 200 |
| 23 | `CS_BASE_URL=... CS_API_URL=... CS_EMAIL=... CS_PASSWORD=<redacted> node - <<'NODE' ...` | 真实浏览器验证搜索键盘交互 | 成功，`/` 聚焦、上下键、Escape、Enter 路径通过，console error 为 0 |
| 24 | `apply_patch` | 补充验证记录和交付总结 | 成功 |
