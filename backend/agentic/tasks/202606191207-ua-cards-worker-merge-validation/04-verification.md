# 04 验证记录

## 文档信息

- Task ID: 202606191207-ua-cards-worker-merge-validation
- 需求标题: Cards 并行切片合并验证
- 日期: 2026-06-19
- 负责人: Codex

## 已执行验证

- `node --check scripts/verify-ua-cards-parity.cjs`
  - 结果: 通过。
- `node scripts/verify-ua-cards-parity.cjs --help`
  - 结果: 通过，输出写入 `/tmp/ua-cards-smoke-help.txt`。
- `CS_BASE_URL=http://localhost:3000 CS_API_URL=http://localhost:8080/api/v1 CS_CODESET_ID=dry-run node scripts/verify-ua-cards-parity.cjs --dry-run`
  - 结果: 通过，输出 JSON 校验 `ok=true`、`mode=dry-run`。
- `npm run test -- src/__tests__/codesets/ua-cards-model.test.ts src/__tests__/codesets/ua-cards-diff-summary-panel.test.tsx src/__tests__/codesets/ua-cards-onboarding-dismiss-parity.test.tsx src/__tests__/codesets/ua-cards-learn-panel-parity.test.tsx`
  - 结果: 通过，4 个测试文件，21 个测试。
- `npm run build`
  - 结果: 通过。存在仓库既有 ESLint warning，本次未新增阻断错误。
- `scripts/deploy-frontend-cached.sh`
  - 结果: 通过，`codescalpel-frontend` 已重建并启动在 3000。
- HTTP 检查: `curl ... /codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 结果: 200。
- 首次 live smoke: `node scripts/verify-ua-cards-parity.cjs`
  - 结果: 失败。`files tab opens and searches` 误判文件树空；`knowledge mode selects node and shows panel` 等待超时。
  - 根因: 脚本假设初始文件节点可见，但当前文件树默认折叠，只能看到文件夹；Knowledge 节点选择使用 DOM `.click()`，不够贴近真实鼠标点击。
  - 处理: 修正脚本，必要时展开文件夹直到文件节点可见；Knowledge 改用 Puppeteer 真实 `page.click`。
- 修正后脚本验证:
  - `node --check scripts/verify-ua-cards-parity.cjs`: 通过。
  - `node scripts/verify-ua-cards-parity.cjs --dry-run`: 通过。
  - `node scripts/verify-ua-cards-parity.cjs` live run: 通过，10 个检查全部 ok，console error 0，耗时约 15.8s，输出 `/tmp/ua-cards-live-smoke-2.json`。

## 结论

- 两个 worker 切片已在 main 上合并、构建、部署并通过真实 live smoke。
