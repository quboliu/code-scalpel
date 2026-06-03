# 05 交付总结与闭环

task: 202606030020-frontend-verify-skill

## 变更
新建 dev-time skill `frontend-verify`（canonical 在 `.agents/skills/frontend-verify/`）：
- `verify.cjs`：puppeteer harness，双模式。
  - **CLI**：`node verify.cjs shot <url|path> [out]` 截图 + 报 console error（有错退码 1）；`errors <url>` 只加载报错。
  - **库**：`withPage(opts?, fn)` 自动 launch chromium + 注入登录态 + 收集 console error + 结束打印错误数/置退码；`fn(page, ctx)` 的 ctx 提供 `goto/shot/measure/clickText/evaluate/sleep`。
  - puppeteer-core 自动按 repo 相对路径（`../../../scripts/node_modules`）兜底解析；token 优先 `CS_TOKEN`（凭证留 shell），否则 `CS_EMAIL/CS_PASSWORD` 现场 login；绝不打印 token/密码。
- `SKILL.md`：frontmatter（name + 触发词描述）+ 用法（CLI/库）+ 配置 env + 已知坑（Monaco CDN 假阴性、localStorage 须先同源、别动 docker、改码先部署再验）。
- `sync-agentic/sync.py` 投射：`.claude/skills/frontend-verify` 与 `.opencode/skills/frontend-verify` 均为 symlink → `../../.agents/skills/frontend-verify`。

## 闭环验收（dogfood，真实 live）
- ✅ CLI：`verify.cjs shot /workbench/draw /tmp/skill_test.png` → SHOT_SAVED + CONSOLE_ERRORS:0 + EXIT:0；Read 看图正常（Mermaid 渲染）。
- ✅ 库：`withPage` + `measure('aside')`→`{260,847,8,65}` + `clickText(['源码','Source'])`→命中 + 0 error + 退码 0。
- ✅ sync dry-run/apply：2 skill 0 冲突；symlink 生效。
- ✅ 触发：`/frontend-verify` 已出现在可用 skill 列表。

## 状态
**已闭环。** 以后验证前端：`/frontend-verify` 或直接 `node .claude/skills/frontend-verify/verify.cjs shot <url>`。
