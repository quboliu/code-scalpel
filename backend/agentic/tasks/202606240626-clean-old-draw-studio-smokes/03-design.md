# 方案设计

## 候选方案

### 方案 A：只归档旧脚本

把 `draw-v2-*` 与 `studio-browser-smoke.mjs` 移到 `scripts/legacy/`。

优点：历史脚本仍可运行。
缺点：仍然保留可执行入口，且旧脚本依赖旧路由和旧页面断言，运行结果大概率不是有价值的信号。

### 方案 B：删除旧脚本与 npm 入口

直接删除旧 Draw V2 / Studio smoke 脚本，保留历史文档引用；移除 `smoke:studio`。

优点：删除最能降低维护误导；历史仍由任务文档保存；脚本目录只保留仍有当前价值的验证工具。
缺点：若有人仍手工跑旧脚本，需要改用现役验证脚本。

### 方案 C：把 Studio smoke 改写为 Bucket smoke

重写 `studio-browser-smoke.mjs` 为 `/studio` Bucket 页 smoke，并改名。

优点：保留一个 Bucket 页验证入口。
缺点：Bucket 命名迁移未完成，后端接口仍叫 studio；现在重写 smoke 容易与 R7 纠缠，且本轮重点是删除错误入口。

## 最终方案

采用方案 B，并做小范围文档/文案更新。

## 变更点

1. 删除：
   - `scripts/draw-v2-smoke.mjs`
   - `scripts/draw-v2-phase2-smoke.mjs`
   - `scripts/draw-v2-phase3-smoke.mjs`
   - `scripts/draw-v2-phase4-smoke.mjs`
   - `scripts/draw-v2-phase5-smoke.mjs`
   - `scripts/draw-v2-probe.mjs`
   - `scripts/studio-browser-smoke.mjs`
2. 移除：
   - `web/app/package.json` 的 `smoke:studio`
3. 更新：
   - `scripts/README.md`：明确脚本目录只列现役 smoke，历史 Draw V2 / Studio smoke 已删除。
   - `docs/architecture/refactor-scope-2026-06-24.md`：把 R3 状态标为已执行，保留 R7 Bucket 命名迁移。
   - `docs/onboarding/前端篇.md`：说明 `/studio` 当前是 Bucket 草稿盘，旧 Studio smoke 不再是验证入口。
   - `docs/architecture/overview.md`：修正旧目录结构中不存在或过时的 `/codesets/[id]/studio`、`draw`、`doc-templates` 等描述。
   - `web/app/src/lib/i18n.tsx`：把 Bucket 页错误/加载文案从 Studio 改为 Bucket。

## 不变点

- 不删除 `/studio` 页面。
- 不改 `api.studio`、`pkg/api/studio`、`StudioAsset`、`studio_labels`。
- 不改历史归档目录中的旧脚本文档引用。
- 不改 Dependabot 告警。

## 接口 / 数据结构变更

无公共接口和数据结构变更。

## 兼容性

`npm run smoke:studio` 会消失。这是有意行为，因为该入口已经不验证当前页面。当前可用验证入口应转向：

- `scripts/draw-v3-ui-smoke.mjs`
- `scripts/draw-v3-saveas-smoke.mjs`
- `scripts/workbench-doc-draw-smoke.mjs`
- `scripts/verify-ua-cards-parity.cjs`

## 回滚方案

如需恢复，可用本提交的父提交恢复被删除脚本与 `smoke:studio` npm 入口。由于无数据迁移，回滚只涉及 Git revert。

## 验证方案

1. `rg` 确认活源码和当前文档不再把被删除脚本作为现役入口。
2. `node --check` 检查保留的相关 smoke 脚本语法。
3. `npm run lint`。
4. `npm run build`。
5. `git diff --check`。
