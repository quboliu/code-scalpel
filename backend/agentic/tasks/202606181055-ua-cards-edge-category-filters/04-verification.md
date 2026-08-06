# 验证记录

## 单元与类型验证

- `npm run test -- src/__tests__/codesets/ua-cards-edge-category-filters.test.ts`
  - 通过：1 个测试文件、5 个测试通过。
  - 覆盖 UA 8 类边类别、大小写 relType 映射、关闭 behavioral 隐藏 `CALLS`、未知 relType 保留、聚合边任一启用类别命中即保留。
- `npx tsc --noEmit`
  - 通过。

## 构建验证

- `npm run build`
  - 通过。
  - 仅出现仓库既有 lint warning。

## 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`
  - 成功重新构建并启动 `codescalpel-frontend`。
  - 构建过程中出现既有 Node engine warning 与 npm audit 摘要，不阻塞构建。
- `docker compose -f deployments/docker-compose.yml ps frontend`
  - `codescalpel-frontend` 状态为 `Up`，端口 `0.0.0.0:3000->3000/tcp`。
- `curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 返回 `200`。

## 真实前端冒烟

使用 `frontend-verify` Puppeteer harness 打真实 3000：

- 路径：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- 操作：关闭 onboarding → 打开筛选 → 检查边类别 → 关闭 `behavioral` → 点击重置。
- 断言：
  - 边类别列表为 `structural / behavioral / data-flow / dependencies / semantic / infrastructure / domain / knowledge`。
  - 中文文案为 `结构 / 行为 / 数据流 / 依赖 / 语义 / 基础设施 / 领域 / 知识`。
  - `behavioral` 初始为选中。
  - 关闭后 `behavioralChecked=false` 且出现 `重置全部`。
  - 重置后 `behavioralChecked=true`。
  - `CONSOLE_ERRORS: 0`。
- 截图：`/tmp/ua-cards-edge-category-filters.png`。

## 结论

Cards FilterPanel 已从 raw relType 过滤升级为 UA 边类别过滤，真实页面可操作且无 console error。
