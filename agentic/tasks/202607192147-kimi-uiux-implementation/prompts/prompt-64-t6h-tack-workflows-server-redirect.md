# Kimi K3 自主任务：T6-H `/tack/workflows` 服务端兼容跳转

Model/task：你是 Kimi Code K3。本轮由你自主完成 T6-H / P35 #1：把 `/tack/workflows` 从客户端重定向根治为 Next 服务端 `redirect('/tack/skills?mode=strategy')`。这是一个 redirect-only 页面，不是新工作流 UI；请完成实现与报告，不要扩张为其它 Tack 页面或组件工作。

## 0. 工作目录、分支与铁律

- 唯一工作目录：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`
- 唯一允许分支：`feat/202607192147-kimi-uiux-lane-c-t6h-tack-workflows`
- 基线 commit：`d43c5164cb24a8f18f47ba071858c9fe93bcf02e`。
- 开始时仅用 `pwd`、`git branch --show-current`、`git status --short`、`git rev-parse HEAD` 护栏；分支、基线或干净状态不符即停止并报告。
- 禁止任何 Git 写操作：不 commit、不 push、不切分支、不 merge、不 rebase、不 reset；绝不触碰 `main`。
- 不得启动/停止服务、Docker、部署、浏览器、Playwright、网络请求或端口；尤其绝不触碰 `:3000`。
- 不使用 subagent；不读写工作区外路径（包括 `~/.kimi-code/**`），不建立临时／调试文件。
- 不改 package/lockfile、OpenAPI、后端、Docker、部署文件、`commands.md`、Tack layout/导航、Cody context、`/tack/skills`、messages、其它页面或共享组件。

## 1. 只读范围

只读下列输入；如无必要不要扩大范围：

- 本 prompt 和 `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` 的 T6-H/P35 行。
- `src/app/(dashboard)/tack/workflows/page.tsx`
- `src/app/(dashboard)/skills/page.tsx`（P26 已实现的服务端 redirect 对照）
- `e2e/nav-alignment.spec.ts` 中 P35 的既有兼容契约（仅阅读；本批不得改动）。
- `src/app/(dashboard)/tack/layout.tsx` 仅用于确认旧 alias 保持，不得修改。

## 2. 唯一写入白名单

只可写：

- `src/app/(dashboard)/tack/workflows/page.tsx`
- 新建 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6h-tack-workflows-server-redirect.md`

本轮不新建页面测试、不改 e2e：P35 的浏览器契约已由 T2-A 放在 `e2e/nav-alignment.spec.ts`；本批只转换实现机制并在报告中记录该契约保持。若你认为必须改白名单外文件，停止并报告，绝不顺手改。

## 3. 已冻结事实与唯一实现

1. 现页是 `'use client'`，使用 `useEffect + useRouter().replace('/tack/skills?mode=strategy')`；它造成客户端 hydration 后才跳转。
2. `src/app/(dashboard)/skills/page.tsx` 已有 canonical 对照：从 `next/navigation` 导入 `redirect`，默认导出函数直接调用 `redirect('/tack/skills')`；Next 的 `redirect()` 默认服务端临时 307 语义。
3. `/tack/workflows` 是旧入口／兼容 alias；真实承载页是 `/tack/skills?mode=strategy`。`tack/layout.tsx` 的 aliases、Cody page context 与既有 `tack.workflows` i18n 都是兼容资料，不得删除或篡改。
4. T2-A 已有 Playwright P35 契约：浏览器最终 URL 必须是 `/tack/skills?mode=strategy`，并可见 Strategy／策略工作流。该 e2e 的注释可能提及历史客户端实现，但本轮计划的测试落点是“复跑既有契约”，不是修改测试。

## 4. 必须完成的行为

- 删除 `'use client'`、`useEffect`、`useRouter` 与 `router.replace`；页面恢复为 server component。
- 从 `next/navigation` 导入 `redirect`，在默认导出中直接执行：
  `redirect('/tack/skills?mode=strategy')`。
- 不包裹 loading UI、不返回 `null`、不使用 `permanentRedirect`、不改为 middleware／next.config、不得丢失 `mode=strategy`，保持 307 临时兼容跳转语义。
- 保留必要的华文注释，说明这是 P35 的 redirect-only 兼容入口、为何必须服务端跳转，以及 P35 e2e 契约所在位置；注释不可杜撰后端事实。

## 5. 自检与报告

可实际运行、且应运行：

- `npx eslint 'src/app/(dashboard)/tack/workflows/page.tsx'`
- `npm run typecheck`
- `git diff --check`
- 窄扫描该页及报告：`use client|useEffect|useRouter|router\.replace|permanentRedirect|TODO|TBD|PLACEHOLDER|待补|同上|后续再说`；前四项在页面源码应为零命中（报告可解释 pattern）。

不要运行 e2e／Playwright、浏览器或服务，因为本会话不得碰端口；在报告中如实说明 P35 浏览器契约保留给 Codex 的既有隔离 gate／验收，不能写成你已运行。

新建华文报告，必须包含：

- P35 #1 的实施与精确目标 URL；为何 `redirect()` 适用、为何非 permanent；旧 alias 与模式深链保持的事实。
- 改动文件、未改动的 `e2e/nav-alignment.spec.ts` 契约与理由。
- 实际运行的命令／结果、所有失败或偏差、最终 git status；无 Git/main/服务/端口/工作区外读写/临时文件/subagent 的确认。
- 终端总结须列 session id（若 CLI 最终输出提供）或如实说未提供；不得为查询它访问用户目录。

完成前确认最终 git diff 仅在白名单，加上本任务方预置的 prompt；到此停止，不得开始 T7 或其它页面。
