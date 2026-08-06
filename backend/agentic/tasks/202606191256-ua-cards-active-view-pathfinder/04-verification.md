# 04 验证记录

## 1. 单元测试

### 1.1 PathFinder focused tests

- 命令: `npm test -- ua-cards-pathfinder-feature.test.ts`
- 目录: `web/app`
- 结果: 通过，1 个测试文件 / 7 个测试全部通过。
- 覆盖点:
  - 无权 BFS 仍保留最短路径与 edge order。
  - 反向遍历仍按无向路径查找。
  - 隐藏 structural node 不进入 path source。
  - structural path source 只保留两端可见的边。
  - knowledge path source 从 `CardsKnowledgeGraph` 生成节点与边。
  - domain unsupported source 明确携带 disabled reason。

### 1.2 键盘快捷键回归

- 命令: `npm test -- ua-cards-keyboard-shortcuts.test.tsx`
- 目录: `web/app`
- 结果: 通过，1 个测试文件 / 2 个测试全部通过。
- 覆盖点: `p` 快捷键仍能打开 PathFinder。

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
- 输出: `/tmp/ua-cards-active-pathfinder-desktop-smoke.json`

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
- 输出: `/tmp/ua-cards-active-pathfinder-mobile-smoke.json`

## 5. Active-view PathFinder 真实验证

### 5.1 首次验证失败

- 结果: 失败。
- 原因: 临时验证脚本用后端 raw knowledge edge 的 `id` 去查 DOM edge；后端 raw edge 在该响应中未提供稳定 `id`，而前端 adapter 会生成实际 ReactFlow edge id。节点 path hit、Domain disabled 都已通过，失败属于验证脚本断言对象错误。

### 5.2 修正后验证成功

- 验证路径:
  1. 登录真实 3000。
  2. 请求后端 `graph/knowledge`，取一条真实 knowledge edge 的 source/target。
  3. 进入 Cards Knowledge 模式。
  4. 打开 PathFinder。
  5. 将 from/to 设为该 knowledge edge 的两端。
  6. 点击 Find Path。
  7. 检查 modal source、path hit 节点、highlighted knowledge edge。
  8. 切到 Domain 模式，打开 PathFinder，检查禁用说明。
- 结果: 通过。
- 关键证据:
  - `knowledgeSourceText`: `当前数据源知识图谱`
  - `sourcePathHit`: `true`
  - `targetPathHit`: `true`
  - `highlightedEdges`: `1`
  - `domainState.sourceText`: `当前数据源领域图`
  - `domainState.findDisabled`: `true`
  - `domainState.fromDisabled`: `true`
  - Console error: `0`

## 6. 结论

本任务验收通过。PathFinder 不再在 Knowledge/Domain 模式下静默查询 structural graph；Knowledge 模式使用当前 KnowledgeGraph 数据源并高亮路径，Domain 模式 fail closed 并显示清晰原因。
