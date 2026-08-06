# 验证记录

## 单元验证

- `npm run test -- src/__tests__/codesets/ua-cards-explain-context.test.ts src/__tests__/codesets/ua-cards-warning-banner.test.tsx`
  - 结果：通过。
  - 覆盖：package / file / symbol explain prompt 生成，以及既有 WarningBanner 行为。

## 类型与构建

- `npx tsc --noEmit`
  - 结果：通过。
- `npm run build`
  - 结果：通过。
  - 备注：存在仓库既有 ESLint warning，本任务未新增处理范围。

## 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`
  - 结果：通过，3000 前端已重新构建并启动。
  - 观察：部署路径中 `npm ci` 仍重新执行并耗时约 157 秒；这证明前一个缓存诊断只覆盖“无源码变化连续 build”，不能覆盖实际源码变更部署场景。该问题应作为后续独立任务处理。
- `docker compose -f deployments/docker-compose.yml ps frontend`
  - 结果：`codescalpel-frontend` 处于 `Up`，端口 `0.0.0.0:3000->3000/tcp`。
- `curl -I --max-time 10 http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 结果：`HTTP/1.1 200 OK`。

## 症状级验证

使用 `frontend-verify` 真实浏览器验证 3000。

第一次尝试：

- 直接点击 `.react-flow__node` 中心后未触发选中。
- 结论：该点击方式不稳定，不能作为功能失败证据。

第二次尝试：

- 打开 Cards 视图。
- 设置中文 locale，关闭 onboarding。
- 在搜索框输入 `Runtime api`。
- 点击搜索结果，触发 reveal 并选中节点。
- 等待 `ua-cards-copy-explain` 出现。
- 在页面内 stub `navigator.clipboard.writeText`，点击复制按钮。
- 断言复制文本包含 `深度解释`、`关系路径`、`解释要求`。
- 截图：`/tmp/ua-cards-explain-context.png`。

结果：

- 选中节点：`Runtime api`
- 复制前按钮 aria-label：`复制解释上下文`
- 复制后按钮 aria-label：`已复制`
- 复制文本长度：12,821 字符
- 复制文本包含关系路径：是
- 复制文本包含解释要求：是
- console error：0

结论：UA 风格 explain context 已在真实 3000 Cards 信息面板中可用。
