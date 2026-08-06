# 需求分析

## 背景

前两轮已经删除前端 redirect 兼容壳与旧 graph engine 逃生口。`docs/architecture/refactor-scope-2026-06-24.md` 把下一步 R3 定为清理 `draw-v2` / `studio` 旧脚本，目标是继续减少维护入口噪声。

领域词表已经明确：旧 Studio（创作之家）概念作废，拆成 Bucket、资产模块与 Market。Draw 也已经从 V2 多阶段实验切到现役 Workbench Draw / draw-agent 路径。继续保留可执行的 `draw-v2-*` 与旧 Studio smoke，会让后续验证和新人阅读误判主路径。

## 目标

1. 删除不再代表现役产品路径的 `scripts/draw-v2-*` smoke / probe 脚本。
2. 删除旧 `scripts/studio-browser-smoke.mjs` 与 `web/app/package.json` 中的 `smoke:studio` 执行入口。
3. 保留仍有现役验证价值的 draw / workbench 脚本，不做机械大清洗。
4. 更新当前架构/脚本文档和低风险可见文案，避免继续把 Bucket 草稿盘称作 Studio。
5. 单独验证、单独提交、单独推送。

## 非目标

1. 不迁移后端 `/studio/assets`、`/studio/labels` 公共接口。
2. 不把 `pkg/api/studio`、`api.studio`、`StudioAsset` 等代码标识符改成 Bucket。
3. 不删除 `/studio` 路由本身；现阶段它仍是 Bucket 草稿盘的实际页面。
4. 不改 `draw-v3-*` 历史命名脚本；部分文件名保留但内容已服务现役 Draw 路径，后续可另开验证脚本命名收口。
5. 不处理 Dependabot 安全漏洞告警。

## 用户故事

- 作为维护者，我希望脚本目录里没有已经过期且会误导验证判断的 Draw V2 与旧 Studio smoke，以免后续重构误跑错脚本。
- 作为新人读者，我希望当前文档能区分历史记录与现役维护入口，知道 Bucket / 资产模块 / Market 才是资产模型主语。
- 作为后续重构执行者，我希望 R3 不提前触碰 R7 的 Bucket 命名迁移，避免把低风险清理扩大成跨前后端公共接口改造。

## 输入输出

输入：

- `CONTEXT.md` 的 Bucket / 资产模块 / Market 词表。
- ADR 0013 的 2026-06-01 修订。
- `docs/architecture/refactor-scope-2026-06-24.md` 的 R3 范围。
- 当前 `scripts/`、`web/app/package.json` 与前端 i18n 文案。

输出：

- 旧 Draw V2 / Studio 可执行 smoke 入口被删除。
- 当前文档与低风险 UI 文案更新。
- 任务文档、验证结果、commit 与 push。

## 影响范围

- `scripts/`
- `web/app/package.json`
- `web/app/src/lib/i18n.tsx`
- 当前架构/脚本/onboarding 文档
- 本任务目录 `agentic/tasks/202606240626-clean-old-draw-studio-smokes/`

## 约束

- 必须保留历史归档与历史任务文档，不重写历史。
- 必须在改动前完成现状分析与方案设计。
- 必须记录命令到 `commands.md`。
- 必须验证不会残留活的旧执行入口。

## 风险

- 如果某个外部人工流程仍手动运行 `npm run smoke:studio`，删除后需要切换到现役 smoke。当前证据显示该脚本命中旧 `/projects/:id/studio`，保留比删除更误导。
- `Studio` 代码标识符仍会存在；这是 R7 命名迁移的范围，不能在 R3 半迁移。
- `draw-v3-*` 文件名仍带历史阶段号；本轮先不碰，避免误删现役 Draw smoke。

## 验收标准

1. `scripts/draw-v2-*.mjs` 与 `scripts/studio-browser-smoke.mjs` 不再存在。
2. `web/app/package.json` 不再暴露 `smoke:studio`。
3. 活源码和当前文档中不再引用这些被删除的脚本作为现役入口；历史归档引用可保留。
4. `node --check` 覆盖仍保留的相关 smoke 脚本。
5. `npm run lint` 与 `npm run build` 通过，若仅剩既有 warning，需如实记录。
