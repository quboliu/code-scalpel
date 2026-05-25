# 03 方案设计 — 修复 `/diagram-sets` 列表只显 60/147

## 文档信息

- Task ID: 202605181145-fix-diagram-sets-list-empty
- 需求标题: 修复 `/diagram-sets` 页面只显示 60 条
- 日期: 2026-05-18
- 负责人: drawing-agent

## 1. 设计目标

让用户进入 `/diagram-sets` 默认就能看到全部 147 条图集，改动面最小，不引入分页/虚拟滚动等大变动（列入后续待办）。

## 2. 候选方案对比

| 编号 | 方案 | 改动量 | 用户体验 | 风险 |
| --- | --- | --- | --- | --- |
| A | 前端默认 pageSize 200 + 后端上限放宽到 500 | 极小（2 行） | 一次拉全 147 | 低（200 张 CSS-only 卡可接受） |
| B | 前端实装分页器 | 中（~50 行） | 标准分页 | 中（需新组件） |
| C | 无限滚动（IntersectionObserver + 累加） | 中-大（改 hook 语义） | 流畅 | 中-高（hook 复用面） |
| D | pageSize 改为 select | 小 | UX 差，需用户手动 | 中 |

## 3. 最终方案与选择理由

**方案 A**：

- 满足 CLAUDE.md「最小化改动」原则
- 完整覆盖当前 147 条数据规模，且为 builtin 库后续增长留 3-4 倍余量
- 不破坏 `useDiagramSets` 现有语义，`/draw` modal 复用零影响
- 方案 B/C 是更优长期方案，已记入「后续待办」

## 4. 变更点清单

| 文件 | 行 | 改动 |
| --- | --- | --- |
| `web/app/src/app/(dashboard)/diagram-sets/page.tsx` | L44 | `pageSize: 60` → `pageSize: 200` |
| `pkg/api/diagramset/service.go` | L86-88 | 上限 `100` → `500` |

## 5. 接口 / 数据结构 / 配置变更

- 接口语义不变：`page_size` 校验范围从 `[1, 100]` 放宽到 `[1, 500]`，向后兼容
- 数据结构不变
- 配置不变

## 6. 兼容性影响

- 旧客户端发 `page_size <= 100` → 行为完全不变
- 默认值仍是 30（handler.go L51）
- `/draw` modal 自传 `pageSize: 60` → 行为不变

## 7. 回滚方案

- 一次 commit 内 2 处单行改动，`git revert <sha>` 一键回滚
- 数据未变更，无需数据回滚

## 8. 验证方案

1. 后端 curl `?page_size=200` → `items.length === 147`
2. puppeteer 重开 `/diagram-sets` → grid 渲染 147 张卡
3. `node scripts/draw-v3-ui-smoke.mjs` → 31/31
4. `node scripts/draw-v3-saveas-smoke.mjs` → 8/8
5. 修前修后截屏对比（60 → 147）

## 9. 后续待办（不在本任务内）

- 实装真实分页器 / 无限滚动 / 虚拟滚动
- 增加 server-side 排序选项
