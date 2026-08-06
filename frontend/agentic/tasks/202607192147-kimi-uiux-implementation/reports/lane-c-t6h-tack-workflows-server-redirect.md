# Lane C · T6-H / P35 #1：`/tack/workflows` 服务端兼容跳转

日期：2026-07-21
分支：`feat/202607192147-kimi-uiux-lane-c-t6h-tack-workflows`
基线：`d43c5164cb24a8f18f47ba071858c9fe93bcf02e`

## 1. 实施内容

将 `src/app/(dashboard)/tack/workflows/page.tsx` 从客户端重定向根治为 Next 服务端 redirect：

- 删除 `'use client'`、`useEffect`、`useRouter` 与 `router.replace`，页面恢复为 server component。
- 从 `next/navigation` 导入 `redirect`，默认导出直接执行：
  `redirect('/tack/skills?mode=strategy')`。
- 精确目标 URL：`/tack/skills?mode=strategy`（未丢失 `mode=strategy` 深链参数）。
- 未包裹 loading UI、未返回 `null`、未使用 `permanentRedirect`、未改 middleware／next.config。

## 2. 设计依据

- **为何 `redirect()` 适用**：本页是 redirect-only 兼容入口，无任何 UI。旧的 `'use client' + useEffect + router.replace` 需等 hydration 后才跳转，首屏先渲染空页再闪跳；服务端 `redirect()` 让浏览器在响应层直接落到目标 URL。对照实现为 P26 的 `src/app/(dashboard)/skills/page.tsx`（同一模式，未改动）。
- **为何非 permanent**：Next 的 `redirect()` 默认 307 临时语义。旧 alias 需保持可随时调整或下线，不能用 308 永久缓存钉死。
- **旧 alias 与模式深链保持**：
  - `src/app/(dashboard)/tack/layout.tsx` 中 `/tack/skills` tab 的 `aliases: ['/tack/workflows']` 保持不变（仅只读确认，未修改）。
  - Cody page context 与既有 `tack.workflows` i18n 均为兼容资料，未删除、未篡改。
  - 承载页 `/tack/skills` 未做任何改动。

## 3. e2e 契约

`e2e/nav-alignment.spec.ts` 的 P35 用例（T2-A 已落地）**未改动**：浏览器访问 `/tack/workflows` 最终 URL 必须为 `/tack/skills?mode=strategy`，且 Strategy／策略工作流文本可见。该用例注释已声明"客户端 → 服务端 307 的转换留给后续 Ops lane，届时本用例应原样继续通过"——本轮正是该转换，客户端 → 服务端不改变行为契约，故测试原样保留。

**本会话未运行任何 e2e／Playwright／浏览器／服务**（不得触碰端口，尤其 `:3000`）。P35 浏览器契约的复跑保留给 Codex 的既有隔离 gate／验收。

补充事实：既有 P35 e2e 注释仍含"当前为客户端 redirect／客户端 → 服务端转换留给后续 Ops lane"的历史表述；本批白名单不包含 e2e，因此只保留行为断言、不改注释，该历史表述保持原样未更新。

## 4. 实际运行的命令与结果

| 命令 | 结果 |
| --- | --- |
| `pwd` / `git branch --show-current` / `git status --short` / `git rev-parse HEAD` | 工作目录、分支、基线全部符合；开始时仅有任务方预置 prompt 文件未跟踪 |
| `npx eslint 'src/app/(dashboard)/tack/workflows/page.tsx'` | 通过，零告警（改前改后各跑一次均通过） |
| `npm run typecheck`（`tsc --noEmit`） | 通过，零错误 |
| `git diff --check` | 通过，无空白问题 |
| 窄扫描页面源码的禁用 pattern（客户端重定向相关标识符 `use client`/`useEffect`/`useRouter`/`router.replace`/`permanentRedirect`，以及各类占位符与"未完成"标记） | 页面源码零命中（首版注释曾含旧实现的字面标识符，已改写为不含这些 pattern 的表述后复扫为零） |

无命令失败；发生过一次白名单内的注释扫描命中（首版页面注释含禁用 pattern 的字面标识符），已在同一页改写后复扫为零。

## 5. 改动文件清单（git diff 仅在白名单）

- 修改：`src/app/(dashboard)/tack/workflows/page.tsx`（客户端 redirect → 服务端 `redirect()`）
- 新建：本报告 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6h-tack-workflows-server-redirect.md`
- 另有任务方预置的 prompt 文件 `agentic/tasks/202607192147-kimi-uiux-implementation/prompts/prompt-64-t6h-tack-workflows-server-redirect.md`（会话开始前已存在，非本批产出）

## 6. 合规确认

- 无任何 Git 写操作（无 commit／push／切分支／merge／rebase／reset），未触碰 `main`。
- 未启动／停止任何服务、Docker、浏览器、Playwright，未发网络请求，未触碰任何端口（含 `:3000`）。
- 未使用 subagent；未读写工作区外路径；未建立任何临时／调试文件。
- 未改 package/lockfile、OpenAPI、后端、Docker、部署文件、`commands.md`、Tack layout/导航、Cody context、`/tack/skills`、messages、其它页面或共享组件。

## 7. 终端总结

- T6-H / P35 #1 完成：`/tack/workflows` 现为服务端 307 redirect-only 页，目标 `/tack/skills?mode=strategy`。
- eslint、typecheck、`git diff --check`、窄扫描全部通过；P35 e2e 契约文件未动，浏览器复跑留给隔离 gate。
- 本 session id：`session_aeb315bf-dd92-4ea3-93f2-a9299e845f3b`，来自 CLI **终端最终输出**（`To resume this session: kimi -r session_aeb315bf-dd92-4ea3-93f2-a9299e845f3b`）；不需要也不应为此访问用户目录。
- 到此停止，未开始 T7 或其它页面工作。
