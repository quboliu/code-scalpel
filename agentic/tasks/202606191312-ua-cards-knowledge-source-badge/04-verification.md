# 04 验证记录

## 1. 单元测试

- 命令: `npm test -- ua-cards-knowledge-source-badge.test.ts`
- 目录: `web/app`
- 结果: 通过，1 个测试文件 / 3 个测试全部通过。
- 覆盖点:
  - `loaded` 显示 `UA native`，tone 为 `native`。
  - `missing` 显示 `Projected fallback`，tone 为 `fallback`。
  - `invalid/request_error` 显示 `Degraded fallback`，tone 为 `warning`。

## 2. 前端构建

- 命令: `npm run build`
- 目录: `web/app`
- 结果: 通过。
- 备注: 输出中仍有仓库既有 React Hook / a11y lint warning，本任务未新增阻断性构建或类型错误。

## 3. 部署

- 命令: `scripts/deploy-frontend-cached.sh`
- 结果: 通过。
- 部署目标: `codescalpel-frontend`，对外端口 `3000`。
- 健康检查:
  - `curl http://localhost:3000` 返回 `200`。
  - `docker ps` 显示 `codescalpel-frontend` 已启动，`codescalpel-server`、`codescalpel-postgres`、`codescalpel-neo4j` 健康。

## 4. 真实浏览器冒烟

### 4.1 桌面端

- 命令: `node scripts/verify-ua-cards-parity.cjs`
- 目标: `http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- 视口: `1500x920`
- 结果: 通过。
- 关键证据:
  - Cards canvas 出现。
  - 快捷键、文件搜索、filter、export、pathfinder 可操作。
  - Knowledge 模式加载 `2148` 个节点，选中节点后显示 relations panel。
  - Console error: `0`。
- 输出: `/tmp/ua-cards-knowledge-source-badge-desktop-smoke.json`

### 4.2 移动端

- 命令: `CS_VIEWPORT=390x844 node scripts/verify-ua-cards-parity.cjs`
- 目标: 同上。
- 视口: `390x844`
- 结果: 通过。
- 关键证据:
  - Mobile shell、bottom nav、graph canvas 出现。
  - Mobile tabs、search、drawer tools 可操作。
  - Knowledge 模式加载 `2148` 个节点并可选中。
  - Console error: `0`。
- 输出: `/tmp/ua-cards-knowledge-source-badge-mobile-smoke.json`

## 5. Knowledge Source Badge 真实验证

- 验证路径:
  1. 登录真实 3000。
  2. 进入 Cards 视图。
  3. 切换到 Knowledge 模式。
  4. 等待 `ua-cards-knowledge-source-badge` 出现。
  5. 读取 badge 文案、`data-source-tone` 和几何。
- 结果: 通过。
- 关键证据:
  - `data-source-tone`: `native`
  - 文案: `Knowledge SourceUA native2148 节点 / 4593 边`
  - 几何: `x=980.4, y=810, w=145.6, h=96, right=1126, bottom=906`
  - Console error: `0`

## 6. 结论

本任务验收通过。Knowledge 模式已明确显示当前数据源 provenance；当前 live 项目显示为 UA native graph，并展示节点/边统计。
