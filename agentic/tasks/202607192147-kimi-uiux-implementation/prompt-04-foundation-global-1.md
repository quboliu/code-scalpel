# F-GLOBAL-1 实施 packet（Kimi K3）

本 session 只实施 T2-A/T2-B：兼容导航 E1—E8/P26/P35 契约，以及 P18 `/module-disabled` 全页升级。D1—D3 由同 worktree 的下一个新 session 处理，本次不提前做。

## 1. 强制环境护栏

- 唯一工作目录：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-foundation-global`
- 唯一允许分支：`feat/202607192147-kimi-uiux-foundation-global`
- 开始时只用 `pwd`、`git branch --show-current`、`git status --short`、`git rev-parse HEAD` 做只读护栏；若已有非基线改动则停止上报。
- 禁止任何 Git 写操作；禁止 lint/typecheck/Vitest/Playwright/build/Docker/启停服务/网络/子 agent。不碰 `:3000`。

## 2. 只读输入白名单

- `package.json`、`tsconfig.json`、`vitest.config.ts`、`playwright.config.ts`
- `next.config.js`
- `src/middleware.ts`
- `src/lib/safeRedirect.ts`
- `src/platform/modules/disabled-module-notice.tsx`
- `src/platform/modules/registry.ts`、`flags.ts`、`types.ts`
- `src/app/(dashboard)/module-disabled/page.tsx`
- `src/app/(dashboard)/skills/page.tsx`
- `src/app/(dashboard)/tack/skills/page.tsx`
- `src/app/(dashboard)/tack/workflows/page.tsx`（本 packet 只读）
- `src/modules/diagram-sets/pages/list-page.tsx`、`detail-page.tsx`
- `src/app/(dashboard)/market/page.tsx`
- `e2e/nav-alignment.spec.ts`、`e2e/helpers/auth.ts`
- `src/__tests__/lib/safeRedirect.test.ts`
- `src/__tests__/tasks/services-i18n.test.tsx`
- `messages/en.json`、`zh.json`、`ja.json`、`ko.json`、`ru.json`、`zh-TW.json`

禁止读完整评审文档、其他 task 目录/仓库/worktree。

## 3. 唯一写入白名单

- `next.config.js`
- `e2e/nav-alignment.spec.ts`
- `src/app/(dashboard)/skills/page.tsx`（仅注释）
- `src/platform/modules/disabled-module-notice.tsx`
- `src/app/(dashboard)/module-disabled/page.tsx`
- `messages/en.json`、`zh.json`、`ja.json`、`ko.json`、`ru.json`、`zh-TW.json`
- `e2e/module-disabled.spec.ts`（新建）
- `src/__tests__/platform/disabled-module-notice.test.tsx`（新建）
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/foundation-global-1.md`（新建）

## 4. T2-A：导航根治与契约

- `next.config.js` 只改 E6/E7：`/templates` 308 目标从不存在的 `/doc-templates` 改为 `/diagram-sets`；`/templates/:path*` 改为 `/diagram-sets/:path*`，保留深链和 query。其他 redirects/rewrites/security/CSP 一律不动。
- `/skills` 保持服务端 `redirect('/tack/skills')` 的 307 语义，只在现有注释补明：这是有意保留的临时 redirect 和模块门 alias，不改 permanentRedirect/中间页。
- `e2e/nav-alignment.spec.ts` 保留既有像素对齐测试，增加互不干扰的导航契约：
  - E1 `/codesets/` 直接服务；E2/E3 `/workbench*`→`/studio`；E4/E5 `/projects*`→`/codesets*` 保留深链/query；E6/E7 `/templates*`→`/diagram-sets*`；E8 `/observability`→`/tasks`。
  - P26 `/skills`→`/tack/skills`；P35 `/tack/workflows`落地 `/tack/skills?mode=strategy` 且 strategy 模式可见。P35 此时仍是客户端 redirect，本 packet 只建立行为契约，不改它，后续 Ops lane 改服务端 307。
  - E7 真实深链必须在已登录浏览器中从 `/diagram-sets` 实际 DOM 找到现存 id 后再验证旧链；如环境无可用 id，用清晰失败/停止讯息，不用任意 id + EmptyState 冒充语义保留。
  - 不把 E9/E10 Draw 上游健康伪造为前端可控单测；保留配置不动，在报告中标注由 Codex 部署验收。
- Playwright spec 只定义测试，不在 spec 内启停/杀进程。

## 5. T2-B：P18 `/module-disabled`

- server page 接收 `module?` 和 `from?`；`from` 必须经现有 `safeRedirect()` 归一，非法/缺失回退 `/codesets`。归一后的 path 再传给 notice，不显示攻击者原文。
- 非法 `module` 不崩溃，展示通用模块名，并 `console.warn` 一次以暴露脏链接；正常缺省时不要无故 warn。
- 保留 amber 卡片和亮色设计语言；整页 `bg-neutral-50`→`bg-background`，图标 `aria-hidden`，h1 唯一。
- 全部内联 `zh ? ... : ...` 文案迁入六语言 `moduleDisabled.*`。不可让 ja/ko/ru/zh-TW 落原始 key/英文占位，要给合理本地化文案。
- 明确展示：模块被部署功能开关关闭，需联系管理员/部署方；原请求路径；「重试访问」链接指向安全 `from`。
- 主 CTA 「返回代码集」→`/codesets`；次链接「返回营销首页」→`/`。文案要说清目的地。
- 补齐 ja/ko/ru/zh-TW 的 `paradigms.moduleLabel`，不改其他现有 message 语义。
- `disabled-module-notice` 单测覆盖：六语言 key 存在/英中渲染、主次动作、安全 from、非法 module warn，不断言实现细节。
- `e2e/module-disabled.spec.ts` 定义两条可分别 grep 的用例：`@module-disabled` 禁用态（外部工作会以 `NEXT_PUBLIC_DISABLED_MODULES=market` 在隔离 `:3108` 启动）和 `@module-enabled` 启用态（隔离 `:3109`）。tag/测试名必须使用这两个纯 ASCII 字串，不可混入零宽字符。禁用态验证地址栏保持 `/market`、通知和安全链接；启用态验证 Market 真正页面且不出现禁用通知。spec 不启动服务。

## 6. 完成标准

- 不改 D1/D2/D3 文件，不改 P35 实现，不改 middleware/registry/safeRedirect。
- 六个 JSON 保持合法，key 结构对称；不修整份文件格式。
- 完成后仅用只读 `git status --short` 和白名单 `git diff` 自查，不运行测试/服务。
- 写 `reports/foundation-global-1.md`：华文列出实施项、message keys、测试、未运行验证、E7/E9/E10 需 Codex 的真实环境验收。
- 最终只报完成状态、写入文件、报告路径、越界/阻塞。
