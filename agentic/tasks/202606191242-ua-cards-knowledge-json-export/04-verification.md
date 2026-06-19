# 04 验证记录

## 1. 单元测试

- 命令: `npm test -- ua-cards-export-menu.test.ts`
- 目录: `web/app`
- 结果: 通过，1 个测试文件 / 8 个测试全部通过。
- 覆盖点:
  - structural graph JSON / CSV / SVG / overview / onboarding 既有导出仍可构建。
  - KnowledgeGraph JSON 导出包含 `kind=knowledge`、`stats`、`nodes`、`edges`、`tour`。
  - KnowledgeGraph JSON 不包含运行时索引字段，例如 `nodeById`、`edgeIdsByNode`。

## 2. 前端构建

- 命令: `npm run build`
- 目录: `web/app`
- 结果: 通过。
- 备注: 输出中仍有仓库既有 React Hook / a11y lint warning，本任务未新增阻断性类型或构建错误。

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
- 输出: `/tmp/ua-cards-knowledge-export-desktop-smoke.json`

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
- 输出: `/tmp/ua-cards-knowledge-export-mobile-smoke.json`

## 5. Knowledge JSON 下载验证

- 第一次临时验证失败，原因是临时脚本误用不存在的 selector `[data-testid="ua-cards-knowledge-node"]`；正式 DOM 使用 `[data-testid^="cards-knowledge-node-"]`。该失败是验证脚本错误，不是产品缺陷。
- 修正 selector 后重新验证通过。
- 验证路径:
  1. 登录真实 3000。
  2. 进入 Cards 视图。
  3. 切换到 Knowledge 模式。
  4. 等待 Knowledge canvas 和节点出现。
  5. 打开 Export 菜单。
  6. 点击 Graph JSON。
  7. 读取浏览器下载文件并解析 JSON。
- 下载结果:
  - 文件名: `code-scalpel-cards-knowledge-graph.json`
  - `kind`: `knowledge`
  - `stats.nodes`: `2148`
  - `stats.edges`: `4593`
  - `stats.communities`: `7`
  - `hasRuntimeIndex`: `false`
  - Console error: `0`

## 6. 截图验证

- 命令: `node .agents/skills/frontend-verify/verify.cjs shot ...`
- 输出: `/tmp/ua-cards-knowledge-export-live.png`
- 结果: 截图成功，Console error: `0`。
- 备注: 截图 harness 未预置 `ua-cards-onboarding-dismissed`，因此截图显示 onboarding 遮罩；不影响上述真实冒烟和下载路径验证。

## 7. 结论

本任务验收通过。Knowledge 模式下 Graph JSON 已导出当前 UA-shaped KnowledgeGraph，而不是外层 structural ReactFlow 图；structural 既有导出测试未退化。
