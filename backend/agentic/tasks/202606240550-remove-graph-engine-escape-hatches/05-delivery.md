# 05 交付总结

## 文档信息

- Task ID: 202606240550-remove-graph-engine-escape-hatches
- 需求标题: 删除 graph `_legacy` / `_v2` 逃生口
- 日期: 2026-06-24
- 负责人: Codex
- 闭环状态: 已闭环

## 1. 变更摘要

本任务完成 R2：删除 `/codesets/[id]/graph` 下旧 G6 `_legacy` 与 React Flow `_v2` engine 逃生口。

核心变化：

- `graph/page.tsx` 删除 `engine=rf/g6` 分支，只保留 `view=map|cards`。
- 删除旧 `_legacy/` 和 `_v2/` 页面目录。
- 将仍被正式 `KGGraphRenderer` 使用的基础 Module 搬到 `web/app/src/lib/kg-graph/`。
- 更新 `components/kg-graph` 与相关测试 import。
- 重写 `docs/guides/knowledge-graph-user-guide.md` 为当前 MapLibre + UA Cards 使用说明。
- 更新 onboarding、ADR 0027 和面试专区文档，明确旧 engine 已退役。

## 2. 结果

| 验收项 | 结果 |
| --- | --- |
| 旧 route engine 分支删除 | 通过 |
| `_legacy` / `_v2` 目录删除 | 通过 |
| 活源码无旧目录 import | 通过 |
| KG graph 基础测试 | 通过，39 个断言 |
| route drift / lint / build | 通过 |
| 浏览器症状验证 | 通过，旧 engine query 落到默认 map，console error 为 0 |

## 3. 架构判断

删除 `_legacy` / `_v2` 前，先对 `_legacy/lib` 做了删除测试：`types`、`worldLayout`、`lodPolicy`、`zoomLevels` 删除后复杂度会在 `components/kg-graph` 和测试中重现，说明它们仍是有价值的正式 Module。它们的问题不是存在本身，而是 seam 放在 deprecated 目录里。

搬迁后：

- 旧页面 implementation 被删除。
- `KGGraphRenderer` 仍保留小型 G6 渲染能力。
- Graph 主页面 interface 更深：调用者只需要理解 `view=map|cards`，不再理解 engine 调试入口。

## 4. 残余风险

- 带旧 `?engine=g6` / `?engine=rf` 的收藏链接不再进入旧 UI，而是显示默认 MapLibre map。
- 文档历史记录中仍会出现 `_legacy` / `_v2`，这是任务历史，不作为活系统承诺。
- 既有 lint warning 未处理，后续按模块重构。

## 5. 下一步建议

下一步进入 R3：清理 draw-v2 / studio 旧脚本。这个切片不碰主产品运行路径，适合继续减少维护误导。建议先 `rg` 找 `scripts/draw-v2-*`、`studio-browser-smoke.mjs`、`studio` smoke 文档与 npm script 的真实引用，再决定删除、改名为 Bucket smoke，或归档到历史目录。

## 6. 闭环结论

R2 已完成并通过验证，可以提交。Graph route 正式 interface 已收敛为 MapLibre map 与 UA Cards 两个 Graph View Variant。
