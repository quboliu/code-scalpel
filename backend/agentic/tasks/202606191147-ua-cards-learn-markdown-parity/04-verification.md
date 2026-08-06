# 04 验证记录

## 文档信息

- Task ID: 202606191147-ua-cards-learn-markdown-parity
- 需求标题: Cards Learn 面板 Markdown 渲染对齐 UA
- 日期: 2026-06-19
- 负责人: Codex

## 验证计划

- Focused test: Learn 面板对标测试。
- 构建验证: web 前端构建。
- 部署验证: 3000 前端部署后做 Cards 冒烟。

## 实际结果

- Focused test: `npm run test -- src/__tests__/codesets/ua-cards-learn-panel-parity.test.tsx`
  - 结果: 通过，1 个测试文件，4 个测试。
- Cards 相关测试: `npm run test -- src/__tests__/codesets/ua-cards-learn-panel-parity.test.tsx src/__tests__/codesets/ua-cards-project-overview-parity.test.tsx src/__tests__/codesets/ua-cards-parity-smoke.test.tsx`
  - 结果: 通过，Vitest 实际匹配 2 个测试文件，6 个测试；`ua-cards-parity-smoke.test.tsx` 当前不存在，未被匹配。
- 构建验证: `npm run build`
  - 结果: 通过。存在仓库既有 ESLint warning，本次未新增阻断错误。
- 部署验证: `scripts/deploy-frontend-cached.sh`
  - 结果: 通过，`codescalpel-frontend` 已重建并启动在 3000。
- HTTP 验证: `curl ... /codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 结果: 200。
- 症状级前端验证: 使用 `frontend-verify` 技能在真实 3000 页面点击 Cards Learn persona 并启动 tour。
  - 结果: `ua-cards-learn-panel=true`，`ua-cards-learn-markdown=true`，Markdown 文本长度 69，console error 0。
  - 截图: `/tmp/ua-cards-learn-markdown-live.png`
  - 说明: 当前真实数据的 tour description 没有 strong/code/list 标记；Markdown 语义元素由组件测试覆盖，live 验证覆盖真实路径与无控制台错误。

## 结论

- Learn 面板 Markdown 渲染改造通过测试、构建、部署和真实浏览器冒烟验证。
