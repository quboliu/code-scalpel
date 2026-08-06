# 03 方案设计

## 文档信息

- Task ID: 202606240531-remove-frontend-redirect-shells
- 需求标题: 删除前端 redirect 兼容壳
- 日期: 2026-06-24
- 负责人: Codex

## 1. 最终方案

删除三组 redirect-only route：

1. `analysis-templates`
2. `graph-templates`
3. `graph-db`

同步删除或更新：

- Cody page context 中旧 route matcher。
- immersive layout 中 `graph-db` 全宽特判。
- top navbar 中旧 `graph-templates` 保留说明。
- `docs/access-pages.md` route 状态。
- onboarding / architecture 中的旧目录说明。

## 2. 候选方案对比

| 方案 | 描述 | 优点 | 缺点 | 是否采用 |
| --- | --- | --- | --- | --- |
| A | 只删除 `analysis-templates` / `graph-templates`，保留 `graph-db` | 风险最低 | R1 收益有限，graph-db 旧入口继续存在 | 否 |
| B | 三组 route 一次删除，并同步文档和识别逻辑 | 收口彻底，route 表干净 | 旧书签失效 | 是 |
| C | 保留 route，但改为 410 Gone 页面 | 旧 URL 有明确提示 | 仍保留 route 噪声，不符合 R1 删除目标 | 否 |

## 3. 变更清单

| 类型 | 文件/目录 | 变更 |
| --- | --- | --- |
| 删除 | `web/app/src/app/(dashboard)/analysis-templates/` | 删除 redirect page |
| 删除 | `web/app/src/app/(dashboard)/graph-templates/` | 删除 redirect page 和 detail redirect |
| 删除 | `web/app/src/app/(dashboard)/graph-db/` | 删除 graph-db redirect shell |
| 修改 | `web/app/src/components/layout/immersive-mode.tsx` | 移除 graph-db 注释和特判 |
| 修改 | `web/app/src/components/layout/top-navbar.tsx` | 删除旧 route 保留注释 |
| 修改 | `web/app/src/lib/cody/page-context.ts` | 移除 graph-templates / graph-db matcher |
| 修改 | `docs/access-pages.md` | 旧 route 从 redirect 改为 deleted |
| 修改 | `docs/onboarding/前端篇.md` | 移除旧模块，说明入口已删除 |
| 修改 | `docs/architecture/overview.md` | 移除旧目录树条目 |

## 4. 兼容性

- 旧 URL 不再 redirect，会返回 404。
- 正式入口不变：
  - `/skills`
  - `/diagram-sets`
  - `/codesets`
  - `/codesets/[id]/analysis|catalog|explorer|qa|...`
- 这符合 R1 的删除兼容壳目标。

## 5. 验证方案

| 验证 | 命令/方式 |
| --- | --- |
| route 文件删除 | `find web/app/src/app/(dashboard) ...` |
| 活代码引用检查 | `rg 'analysis-templates|graph-templates|graph-db' web/app/src` |
| route drift | `bash scripts/check-routes-drift.sh` |
| 前端检查 | `npm run lint`；若项目 lint 脚本不可用，使用 `npx tsc --noEmit` |
| 文档检查 | `rg` 确认 docs/access-pages 不再标 redirect |

## 6. 回滚方案

- `git revert` 本提交即可恢复 route 和文档。
- 若只需恢复某个 route，可从 revert 后 cherry-pick 其它改动，或重新增加对应 redirect page。

## 7. 结论

方案可实施。先删除低价值兼容壳，再执行 route drift 与前端静态检查。
