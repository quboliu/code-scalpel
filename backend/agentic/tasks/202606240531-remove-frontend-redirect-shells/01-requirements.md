# 01 需求分析

## 文档信息

- Task ID: 202606240531-remove-frontend-redirect-shells
- 需求标题: 删除前端 redirect 兼容壳
- 日期: 2026-06-24
- 负责人: Codex
- 关联需求/工单: R1 代码重构切片

## 1. 背景

上一轮重构范围划分已确认：`analysis-templates`、`graph-templates`、`graph-db` 属于前端 redirect 兼容壳，真实能力已分别收敛到 `/skills`、`/diagram-sets`、`/codesets/[id]/*`。用户同意从 R1 开始执行代码重构。

## 2. 目标

- 删除前端中无真实 UI 能力的 redirect-only route 文件。
- 删除配套的旧路径识别逻辑，避免 Cody / immersive layout 继续识别不存在的 route。
- 更新 `docs/access-pages.md`，让 route drift 检查与代码一致。
- 更新 onboarding / architecture 中仍把旧 route 当现役模块的说明。
- 保持替代入口不变：`/skills`、`/diagram-sets`、`/codesets/[id]/*`。

## 3. 非目标

- 不删除 `/studio` / Bucket 草稿盘；这是后续 R7 命名迁移范围。
- 不删除 graph `_legacy` / `_v2` 逃生口；这是后续 R2。
- 不重构 `pkg/api/router.go`；这是后续 R4。
- 不改后端 API、数据库、部署配置或依赖版本。
- 不处理 Dependabot 告警。

## 4. 用户故事

1. 作为用户，我不应在代码里看到已经没有产品入口的旧页面继续冒充模块。
2. 作为维护者，我希望 route 表和真实 route 一致，避免 route drift。
3. 作为前端开发者，我希望 Cody / layout 不再对已删除路径保留特殊逻辑。
4. 作为后续重构执行者，我希望先完成低风险删除，建立验证节奏。

## 5. 输入与输出

### 5.1 输入

- `docs/architecture/refactor-scope-2026-06-24.md` 的 R1 范围。
- 当前 `web/app/src/app/(dashboard)` 下旧 route 文件。
- `docs/access-pages.md` route 漂移约束。
- `scripts/check-routes-drift.sh`。

### 5.2 输出

- 删除 `web/app/src/app/(dashboard)/analysis-templates`。
- 删除 `web/app/src/app/(dashboard)/graph-templates`。
- 删除 `web/app/src/app/(dashboard)/graph-db`。
- 更新 `web/app/src/components/layout/immersive-mode.tsx`。
- 更新 `web/app/src/components/layout/top-navbar.tsx` 注释。
- 更新 `web/app/src/lib/cody/page-context.ts`。
- 更新相关文档。
- 补齐本任务 01-05 和 commands。

## 6. 影响范围

| 范围 | 影响 |
| --- | --- |
| 前端 route | 删除旧 route，访问旧 URL 将 404 |
| 前端辅助逻辑 | 移除已删除 route 的识别规则 |
| 文档 | access pages / onboarding / architecture 同步 |
| 测试 | 需要跑 route drift 与前端检查 |

## 7. 风险

| 风险 | 影响 | 应对 |
| --- | --- | --- |
| 仍有导航链接指向旧 route | 用户点击 404 | `rg` 检查代码引用 |
| docs/access-pages 未同步 | route drift 失败 | 删除 alive/redirect 行，改列入 deleted |
| Cody page context 仍识别旧 route | 上下文误判 | 删除旧 matcher |
| graph-db 旧书签失效 | 历史链接 404 | 这是本切片目标；替代入口为 `/codesets` 与 codeset 子路由 |

## 8. 验收标准

| 编号 | 验收项 | 标准 |
| --- | --- | --- |
| AC-1 | 旧 route 文件删除 | `find ... analysis-templates graph-templates graph-db` 无文件 |
| AC-2 | 无活代码引用旧 route | `rg` 在 `web/app/src` 中无导航/识别引用 |
| AC-3 | route drift 通过 | `bash scripts/check-routes-drift.sh` 通过 |
| AC-4 | 前端静态检查通过 | `npm run lint` 或可用替代检查通过 |
| AC-5 | 文档闭环 | 04/05/commands 完整 |

## 9. 结论

进入现状分析与方案设计。该切片可以执行。
