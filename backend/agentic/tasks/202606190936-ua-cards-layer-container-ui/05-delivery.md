# 05 交付总结与闭环

## 文档信息

- Task ID: 202606190936-ua-cards-layer-container-ui
- 需求标题: Cards 视图 layer container 可视化
- 日期: 2026-06-19
- 负责人: Codex

---

## 第一部分：变更说明

### 1. 改了什么

- 新增 layer container topology helper，将 layer overview 的 package/portal slice 投影成当前可见 container/package/portal slice。
- 新增 container node kind、筛选、本地化、颜色和 detail-level 兼容。
- 新增 container node UI，支持点击展开/折叠，展开后保留 container frame 并显示 child package。
- CardsGraphView 接入按 layer 隔离的 expanded container state。
- 增加 container projection 单测，覆盖折叠、展开、混合状态和无 container fallback。

### 2. 为什么这么改

- UA 的 container 是当前可见拓扑的一部分，不是单纯 CSS 包裹；只有先做节点/边投影，搜索、筛选、高亮和 path finder 才不会连到隐藏 child。

### 3. 改动文件清单

| 文件 | 改动类型 | 说明 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsLayerContainers.ts` | 新增 | layer container 可见 slice 与边投影 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsGraphView.tsx` | 修改 | 接入 layer container state 与 projected slice |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/CardsNodes.tsx` | 修改 | 新增 container card renderer |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/cards.module.css` | 修改 | 新增 container card 样式 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel.ts` | 修改 | 增加 `container` kind 和 fallback layout 兼容 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsViewTypes.ts` | 修改 | container 默认筛选开启 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsDetailLevel.ts` | 修改 | detail-level preset 兼容 container |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsVisibleGraph.ts` | 修改 | container 过滤、复杂度、搜索 locale 兼容 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsNodeLocalization.ts` | 修改 | container 本地化 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsNodeColors.ts` | 修改 | container 颜色 |
| `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/locales.ts` | 修改 | 中英文 container 文案 |
| `web/app/src/__tests__/codesets/ua-cards-layer-containers.test.ts` | 新增 | container 可见拓扑单测 |
| `web/app/src/__tests__/codesets/ua-cards-detail-level.test.tsx` | 修改 | 更新 kind preset 预期 |

### 4. 配置 / 接口 / 数据变更

#### 4.1 配置变更

- 是否有: 无。
- 详情: 不适用。

#### 4.2 接口变更

- 是否有: 无。
- 详情: 不改 HTTP API。

#### 4.3 数据变更

- 是否有: 无。
- 详情: 不改数据库或持久化数据。

### 5. 风险与回滚

#### 5.1 是否需要回滚预案

- 需要，回滚本任务 commit 并重新部署前端即可。

#### 5.2 回滚方式

- `git revert` 本任务 commit，执行 `scripts/deploy-frontend-cached.sh`，再做 Cards 页面冒烟。

### 6. 已知限制

- 本轮只完成 layer overview container 基础能力；UA 的 parent-child extent 布局缓存、container 内布局动画、自动 zoom expansion 仍需后续继续对标。

---

## 第二部分：闭环验收

### 7. 需求完成情况

| 需求项 | 是否完成 | 说明 |
| --- | --- | --- |
| layer overview container 可视化 | 完成 | 真实页面进入 Shared Packages 后出现 2 个 container |
| container 展开/折叠 | 完成 | 点击 container 后 expandedCount=1，packageLike 从 9 增到 16 |
| portal 顶层保留 | 完成 | 纯函数测试覆盖 portal 顶层保留 |
| 边端点投影 | 完成 | 单测覆盖折叠/展开/混合状态，所有边端点均可见 |
| 部署验证 | 完成 | 3000 live 栈部署并冒烟通过 |

### 8. 验收项逐条核对

| 验收项 | 是否满足 | 证据 |
| --- | --- | --- |
| AC-1 | 满足 | frontend-verify `containerCount=2` |
| AC-2 | 满足 | frontend-verify `expandedCount=1`，packageLike 从 9 增到 16 |
| AC-3 | 满足 | `ua-cards-layer-containers.test.ts` portal 顶层断言 |
| AC-4 | 满足 | `allEdgeEndpointsVisible` 折叠/展开/混合测试 |
| AC-5 | 满足 | 测试、构建、部署、真实页面冒烟均通过 |

### 9. 验证证据汇总

- `npm test` Cards 回归 7 个文件 30 个测试通过。
- `npm run build` 通过，仅有历史 lint warning。
- `scripts/deploy-frontend-cached.sh` 部署成功。
- frontend-verify: console error 0，截图已保存到 `/tmp/ua-cards-layer-container-collapsed.png` 与 `/tmp/ua-cards-layer-container-expanded.png`。

### 10. 遗留问题

| 问题 | 影响 | 是否阻塞上线 | 后续建议 |
| --- | --- | --- | --- |
| container 视觉仍是基础版 | 与 UA 完整动态体验仍有差距 | 否 | 后续实现 container 内布局缓存、自动展开、动画和更完整的 UA 交互 |

### 11. 上线建议 / 是否可发布

- 是否建议发布: 是。
- 发布条件: 已部署到 3000。
- 灰度建议: 当前为开发栈，无需灰度。
- 监控观察点: Cards 页面 console error、container 展开后节点/边数量、用户对视觉密度的反馈。

### 12. 后续待办

- 继续推进 UA container 内布局缓存、parent-child extent、自动 zoom expansion 和更接近原生 UA 的动画/过渡。

### 13. 最终结论

- 本次任务是否闭环: 是。
- 如未闭环，阻塞点: 无。
