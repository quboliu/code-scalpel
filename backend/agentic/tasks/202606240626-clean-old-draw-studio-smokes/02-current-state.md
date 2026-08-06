# 现状分析

## 相关领域决策

`CONTEXT.md` 与 ADR 0013 修订已经把旧 Studio（创作之家）概念废弃，拆为：

- Bucket：用户级草稿暂存桶。
- 资产模块：`/codesets`、`/doc-collections`、`/diagram-sets`、`/skills`。
- Market：社区公开资产浏览。

ADR 0010 是旧 Studio 决策，已被 ADR 0013 的修订覆盖；它只能作为历史背景，不能继续作为新入口命名依据。

## 当前脚本状态

`scripts/` 中仍有以下旧 Draw V2 脚本：

- `draw-v2-smoke.mjs`
- `draw-v2-phase2-smoke.mjs`
- `draw-v2-phase3-smoke.mjs`
- `draw-v2-phase4-smoke.mjs`
- `draw-v2-phase5-smoke.mjs`
- `draw-v2-probe.mjs`

这些脚本的头部注释均指向 `docs/change/202605170014-draw-v2-rebuild` 或 `/draw` 旧路径，属于历史 Phase 验证，不再代表现役 Workbench Draw。

`scripts/studio-browser-smoke.mjs` 仍打旧路径：

```text
/projects/${projectId}/studio
```

并断言“知识生成工作台”“最近运行”“最近产物”等旧页面内容。当前前端实际有 `/studio` 页面，但页面标题已是 Bucket，语义不是旧的项目内 Studio。

## 当前引用状态

活入口：

- `web/app/package.json` 仍有 `"smoke:studio": "node ../../scripts/studio-browser-smoke.mjs"`。

历史/说明引用：

- 历史 `agentic/tasks/_archive` 与旧任务文档引用旧脚本，作为历史记录保留。
- `docs/interviews/draw-v2.md` 讲述 Draw V2 阶段，引用旧 smoke 属于历史叙述。
- `docs/perf/draw-v2-plan.md` 是旧 Draw V2 性能计划，不作为当前执行入口。
- `docs/architecture/refactor-scope-2026-06-24.md` 正把这些脚本列为 R3 清理候选。

现役脚本：

- `scripts/draw-v3-smoke.mjs`
- `scripts/draw-v3-ui-smoke.mjs`
- `scripts/draw-v3-saveas-smoke.mjs`
- `scripts/workbench-doc-draw-smoke.mjs`
- 其他 graph/cards/profile 验证脚本

其中 `workbench-doc-draw-smoke.mjs` 在 Workbench Doc 回归中仍被使用，不能删除。

## 文案状态

`web/app/src/lib/i18n.tsx` 中：

- `studio.assets.title` 已是 `Bucket`。
- `studio.assets.subtitle` 已描述 Bucket 语义。
- 但 `layout.studio`、`studio.assets.errorTitle`、`studio.assets.loading` 仍显示 Studio / 工作室。

`components/layout/top-navbar.tsx` 已注释说明 `/studio` 不占顶导航，因此本轮只修低风险文案，不调整导航结构。

## 已知问题

1. 可执行脚本目录混着旧实验 smoke 与现役 smoke，没有明确区分。
2. `smoke:studio` npm 入口指向已错位的旧页面，继续保留会产生假验证。
3. Studio 后端接口命名仍存在，但这是公共接口/前后端命名迁移问题，风险高于 R3。

## 上下游影响

上游：

- 前端 `package.json` 的 npm script。
- 人工 smoke 执行习惯。

下游：

- CI 不调用这些脚本，删除不影响 GitHub Actions。
- 历史文档继续可读，只是不能再运行旧脚本。
- 后续 R7 可在接口命名迁移时新增真正的 Bucket smoke。
