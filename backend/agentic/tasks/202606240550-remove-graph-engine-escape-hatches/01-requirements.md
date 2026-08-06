# 01 需求分析

## 文档信息

- Task ID: 202606240550-remove-graph-engine-escape-hatches
- 需求标题: 删除 graph `_legacy` / `_v2` 逃生口
- 日期: 2026-06-24
- 负责人: Codex
- 关联需求/工单: R2 代码重构切片

## 1. 背景

R1 已删除前端 redirect 兼容壳。按 `docs/architecture/refactor-scope-2026-06-24.md`，下一步 R2 是删除 `/codesets/[id]/graph` 下旧 graph engine 逃生口：G6 `_legacy` 与 React Flow `_v2`。当前 graph 主入口已经以 MapLibre 真地图为默认视图，并以 `view=cards` 提供 UA Cards 图谱视图变体；旧 `engine=rf/g6` 只是隐藏调试入口。

## 2. 目标

- 删除 `/codesets/[id]/graph?engine=rf` 与 `/codesets/[id]/graph?engine=g6` 逃生口。
- 删除不再作为用户入口的 `_v2/` React Flow graph 页面实现。
- 删除不再作为用户入口的 `_legacy/` G6 graph 页面实现。
- 保留仍被其它正式 Module 使用的 KG graph 基础类型、样式、LOD 与世界坐标函数，并搬到非 legacy 的正式位置。
- 更新 graph dispatcher、用户文档和 onboarding 说明，确保正式 graph interface 只认 `view=map|cards`。

## 3. 非目标

- 不删除 `@xyflow/react` 依赖；Cards 视图仍使用 React Flow。
- 不删除 `@antv/g6` 依赖；`KGGraphRenderer`、QA graph 片段和文件图仍使用 G6。
- 不改 MapLibre graph map 事实源、GeoJSON API、后端 graph API 或 Neo4j 查询。
- 不重构 Cards 视图内部投影、搜索、侧栏或 native source。
- 不处理 Dependabot 告警和既有 lint warning。

## 4. 用户故事

1. 作为用户，我在 `/codesets/[id]/graph` 只需要理解正式图谱视图变体：地图和 Cards。
2. 作为维护者，我不希望旧 `engine=rf/g6` 把已经退役的 UI Module 继续带进 bundle 和测试心智。
3. 作为后续 graph read-model 重构者，我希望 KG graph 基础函数不藏在 `_legacy` 目录里，避免正式代码 import deprecated 路径。
4. 作为文档读者，我希望 user guide 和 onboarding 不再承诺旧 engine 入口。

## 5. 输入与输出

### 5.1 输入

- `docs/architecture/refactor-scope-2026-06-24.md` R2。
- ADR 0021、0023、0027 对 MapLibre、Graph View Variant 和旧 engine 的决策。
- 当前 `web/app/src/app/(dashboard)/codesets/[id]/graph/page.tsx` dispatcher。
- 当前 `_legacy/`、`_v2/` 文件树和引用搜索结果。

### 5.2 输出

- `graph/page.tsx` 不再解析 `engine=rf/g6`。
- `_legacy/` 与 `_v2/` 页面目录被删除。
- `src/lib/kg-graph/` 承接仍被正式代码使用的 KG graph 基础 Module。
- `components/kg-graph` 与相关测试改用新 import。
- 文档中旧 engine 入口改为 deleted / retired 说明。
- 本任务 01-05 和 `commands.md` 完整落盘。

## 6. 影响范围

| 范围 | 影响 |
| --- | --- |
| 前端 graph route | `engine=rf/g6` 不再生效，旧 query 将回到默认 MapLibre map |
| 前端源码 | 删除约 60+ 个旧 graph 页面文件；搬迁 4 个仍有正式消费者的 KG graph 基础 Module |
| 测试 | 更新 `graph-types`、`world-layout`、`lod-policy` 测试 import |
| 文档 | 更新 user guide / onboarding / access pages / interview doc 中旧 engine 描述 |

## 7. 风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 误删仍被正式功能使用的 KG graph lib | QA graph / markdown graph 渲染失败 | 先搬迁到 `src/lib/kg-graph/`，再删旧页面目录 |
| 旧 engine query 被用户收藏 | 访问后不再进入旧 UI | 本切片接受；`engine` 不再是正式 interface |
| 文档仍提示 `?engine=g6` | 用户按旧文档操作失效 | `rg` 搜索并更新现役文档 |
| 删除 `_v2` 后误删 Cards 所需 React Flow 依赖 | Cards 视图失败 | 不动 `@xyflow/react`，只删 `_v2` 目录 |

## 8. 验收标准

| 编号 | 验收项 | 标准 |
| --- | --- | --- |
| AC-1 | 旧 engine dispatcher 删除 | `graph/page.tsx` 无 `engine=g6/rf` 分支 |
| AC-2 | 旧目录删除 | `_legacy/` 与 `_v2/` 下无文件 |
| AC-3 | 正式源码无 deprecated import | `rg "_legacy|_v2" web/app/src` 不再出现 graph 旧目录活引用 |
| AC-4 | KG graph 基础测试通过 | `npm run test -- --run ...graph-types...world-layout...lod-policy...` 通过 |
| AC-5 | route drift / lint / build 通过 | 相关检查成功，既有 warning 可记录不修 |
| AC-6 | 浏览器症状验证 | graph 默认路径与 `view=cards` 可加载；`engine=g6/rf` 不再进入旧 UI |

## 9. 结论

进入现状分析与方案设计。该切片可以执行，但必须先搬迁共享 KG graph 基础 Module，再删除旧页面目录。
