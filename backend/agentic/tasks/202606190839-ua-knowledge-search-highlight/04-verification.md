# 验证记录

## 自动化测试

- `cd web/app && npm test -- ua-cards-knowledge-search.test.ts ua-cards-knowledge-info-panel.test.tsx ua-cards-knowledge-graph-prototype.test.tsx ua-cards-parity-smoke.test.tsx ua-cards-search-mode.test.ts ua-cards-chat-context.test.ts`：通过，6 个测试文件 17 个测试通过。
- `cd web/app && npm run build`：通过。构建仍输出仓库既有 React hook / a11y lint warning，本切片没有新增阻断错误。

## 构建过程中的问题与修复

首次生产构建失败，原因是 `CardsSearchResult` 扩展 `scope` 后，`cardsVisibleGraph.ts` 的 type predicate 与具体对象类型不再兼容。已改为先过滤 `candidate.selection` 再构造结构图搜索结果，避免不精确 predicate。

浏览器初次验证时，Knowledge 搜索下拉已经工作，但结果和详情面板仍显示 `/tmp/job.../source/` 临时路径。已新增 `cardsKnowledgeDisplay.ts`，统一清理 Knowledge 搜索结果和 KnowledgeInfoPanel 的展示文本。

## 部署验证

- `docker compose -f deployments/docker-compose.yml up -d --build frontend`：成功。
- `docker compose -f deployments/docker-compose.yml ps server frontend`：
  - `codescalpel-server`：`Up (healthy)`，端口 `8080`。
  - `codescalpel-frontend`：`Up`，端口 `3000`。

## 浏览器症状级验证

使用 `frontend-verify` Puppeteer 脚本访问：

`http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`

操作路径：

1. 设置 Cards 中文 locale 并关闭 onboarding。
2. 进入 Knowledge 模式。
3. 搜索 `dto`。
4. 点击下拉第一条结果。

最终观测：

- 搜索下拉显示 Knowledge 节点结果，前三条展示 `pkg/api/.../dto.go`，不包含 `/tmp/job` 或 `/source/` 临时前缀。
- 画布中 `data-search-hit=true` 的节点数量为 50。
- 非命中节点 dim 数量为 2098。
- 点击结果后选中 `file:github.com/quboliu/code-scalpel/backend/pkg/api/artifact/dto.go`。
- 选中节点 `data-selected=true`，且 `data-search-hit=true`。
- 右侧 `CardsKnowledgeInfoPanel` 出现，摘要显示 `pkg/api/artifact/dto.go`，不包含临时路径前缀。
- Console error 为 0。

## 结论

本切片验证通过。Cards Knowledge 模式已经接入搜索结果、高亮、点击选中、选中居中和详情展示路径清理；结构图搜索相关测试保持通过。
