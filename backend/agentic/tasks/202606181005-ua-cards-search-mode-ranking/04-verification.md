# 验证记录

## 单元测试

- `npm run test -- src/__tests__/codesets/ua-cards-search-mode.test.ts src/__tests__/codesets/ua-cards-dashboard-shell.test.tsx`
  - 结果：通过，2 个测试文件，6 个测试用例。
  - 覆盖：Fuzzy 直接文本命中、Semantic 文件上下文命中、Semantic 关系邻居命中、隐藏符号投影到文件卡片、Cards shell 基础行为。

## 类型检查

- `npx tsc --noEmit`
  - 结果：通过。

## 生产构建

- `npm run build`
  - 结果：通过。
  - 备注：输出中仍有仓库既有 `react-hooks/exhaustive-deps`、`no-img-element`、`jsx-a11y` 等 lint warnings；本任务未新增阻断错误。

## 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --no-deps --build frontend`
  - 结果：通过，`codescalpel-frontend` 已重建并启动。
- `docker compose -f deployments/docker-compose.yml ps frontend`
  - 结果：`codescalpel-frontend` 状态为 Up，监听 `0.0.0.0:3000->3000/tcp`。
- `curl -fsS -o /dev/null -w '%{http_code}\n' http://127.0.0.1:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 结果：`200`。

## 真实前端冒烟

使用 `frontend-verify` harness 打真实部署的 `http://192.168.67.3:3000`：

- 页面：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- 视口：默认桌面视口。
- 行为：
  - 等待 Cards 搜索框出现。
  - 输入 `Analyze`。
  - 读取 Fuzzy 结果计数与前 5 条 dropdown。
  - 点击 `语义`。
  - 读取 Semantic 结果计数与前 5 条 dropdown。
  - 截图保存到 `/tmp/ua-cards-search-mode-ranking-final.png`。
- 结果：
  - canvas 几何：`1140x801`，位置 `x=0,y=119`。
  - Fuzzy：显示 `5 结果 (模糊)`，dropdown 有结果。
  - Semantic：显示 `5 结果 (语义)`，dropdown 有结果。
  - `CONSOLE_ERRORS: 0`。

## 已知非阻断项

- Docker 构建时 `npm ci` 仍输出既有 Node engine / audit warnings；构建成功，本任务未处理依赖版本治理。
- Semantic 目前是前端图谱上下文排序，不是 embedding 检索；文案已明确说明。
