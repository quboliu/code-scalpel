# 04 验证说明

## 文档信息

- Task ID: 202606240531-remove-frontend-redirect-shells
- 需求标题: 删除前端 redirect 兼容壳
- 日期: 2026-06-24
- 负责人: Codex

## 1. 验证范围

本次验证覆盖 R1 删除切片本身：

- 旧 route 文件已删除。
- 活前端源码不再引用 `analysis-templates`、`graph-templates`、`graph-db`。
- `docs/access-pages.md` 与真实 route 对齐。
- 前端 lint / build 仍可通过。
- 浏览器访问旧入口时返回 404，且正常控制页 `/login` 没有通用 console error。

不覆盖后端 API、数据库、依赖漏洞修复、graph `_legacy` / `_v2` 行为和 `/studio` 命名迁移。

## 2. 静态与结构检查

| 验证项 | 命令/方式 | 结果 |
| --- | --- | --- |
| route 文件删除 | `find web/app/src/app/(dashboard)/analysis-templates ... -type f` | 通过，无输出 |
| 活代码旧路径引用 | `rg -n "analysis-templates\|graph-templates\|graph-db..." web/app/src` | 通过，无输出 |
| route drift | `bash scripts/check-routes-drift.sh` | 通过，`code routes: 50`、`doc routes alive: 50`、`mismatch: 0` |
| diff whitespace | `git diff --check` | 通过，无输出 |

执行 route drift 时曾发现 `docs/access-pages.md` 漏记 5 个既有 alive route：`/codesets/[id]/graph/map`、`/codesets/[id]/lexicon`、`/tack/hooks`、`/tasks/routines`、`/tasks/routines/[id]`。已在本任务中补齐，复查通过。

## 3. 前端构建检查

| 验证项 | 命令 | 结果 |
| --- | --- | --- |
| lint | `npm run lint` | 通过，退出码 0 |
| build | `npm run build` | 通过，退出码 0 |

`lint` 和 `build` 均仍输出既有 warning，主要是 `react-hooks/exhaustive-deps`、`jsx-a11y/role-has-required-aria-props` 和 `@next/next/no-img-element`。这些 warning 已存在于非本切片模块中，本任务不扩散修复。

`next build` 的 route 输出中不再包含：

- `/analysis-templates`
- `/graph-templates`
- `/graph-templates/[templateId]`
- `/graph-db`
- `/graph-db/[codesetId]/*`

## 4. 浏览器症状验证

使用 `frontend-verify` puppeteer harness，本地启动 build 后的 production server：

- 前端基址：`http://127.0.0.1:3310`
- 视口：`1500x920`
- 截图：`/tmp/code-scalpel-r1-analysis-templates-404.png`

旧入口验证结果：

| 路径 | HTTP 状态 | 页面文本 | 判定 |
| --- | --- | --- | --- |
| `/analysis-templates` | 404 | `404 This page could not be found.` | 通过 |
| `/graph-templates` | 404 | `404 This page could not be found.` | 通过 |
| `/graph-db` | 404 | `404 This page could not be found.` | 通过 |

控制页验证：

| 路径 | HTTP 状态 | console error | 判定 |
| --- | --- | --- | --- |
| `/login` | 200 | 0 | 通过 |

说明：严格 console 门禁直接访问旧入口时会把顶层文档 404 记录为 console error，这是本切片期望行为，不代表运行时异常。因此旧入口用 HTTP 404 作为判定条件，另用 `/login` 控制页证明本地 production server 没有通用 runtime console error。

## 5. 未验证项与残余风险

- 未验证旧外部书签的迁移提示，因为本切片目标是删除兼容壳而不是提供 410 或迁移页。
- 未跑后端测试；本任务没有修改后端代码。
- 未处理既有 lint warning；后续重构可按模块分批处理。

## 6. 验证结论

验证通过。旧 redirect route 已从代码、route 文档和辅助识别逻辑中移除，正式入口保持不变，旧 URL 按预期返回 404。
