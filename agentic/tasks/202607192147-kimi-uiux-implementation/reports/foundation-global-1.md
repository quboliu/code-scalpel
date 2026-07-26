# F-GLOBAL-1 实施报告（Kimi K3）

- 分支：`feat/202607192147-kimi-uiux-foundation-global`
- 基线 HEAD：`8c872ac43b780838c118d02ca77738d9af512d30`（开工时工作区干净）
- 范围：仅 T2-A（导航 E1—E8/P26/P35 契约）与 T2-B（P18 `/module-disabled` 全页升级）。D1—D3 未触碰，留给下一 session。
- 本轮（Codex 运行纠偏）：仅改 4 个文件——单测、两个 e2e spec、本报告；生产实现 / messages / next.config.js 未再改。

## 一、实施项

### T2-A：导航根治与契约

1. **`next.config.js`（只改 E6/E7 两条）**
   - `/templates` 308 目标：`/doc-templates`（不存在）→ `/diagram-sets`。
   - `/templates/:path*` 308 目标：`/doc-templates/:path*` → `/diagram-sets/:path*`，深链段与 query 由 `:path*` 及 Next 默认 query 透传保留。
   - 其余 redirects / rewrites / headers / CSP / webpack 一律未动（E9/E10 `/draw` rewrite 配置原样保留，见第四节）。

2. **`src/app/(dashboard)/skills/page.tsx`（仅注释）**
   - 保持服务端 `redirect('/tack/skills')` 的 307 语义不变；注释补明：这是有意保留的临时 redirect，兼任 skills 模块门 alias，不升级 permanentRedirect(308)、不引入中间页，行为由 P26 契约钉住。

3. **`e2e/nav-alignment.spec.ts`（保留全部既有像素对齐测试，追加独立 describe）**
   - 新增 `导航兼容契约 E1–E8 / P26 / P35`：与像素测试互不干扰（独立用例、无共享状态、各自 `login`）。
   - HTTP 层用 `page.request.get(..., { maxRedirects: 0 })` 钉状态码 + Location；浏览器层钉最终落地 URL。
   - E1 `/codesets/` 直接 200、不去尾斜杠；E2/E3 `/workbench*`→`/studio`(308)；E4/E5 `/projects*`→`/codesets*`(308，深链+query)；E6 `/templates`→`/diagram-sets`(308)；E8 `/observability`→`/tasks`(308)；P26 `/skills`→`/tack/skills`(307)。
   - E7 真实深链：先在已登录浏览器 `/diagram-sets` 实际 DOM（含点开首张卡片后的详情抽屉）找现存 id，找不到则以明确报错停止——**不用任意 id + EmptyState 冒充语义保留**。落地证明（本轮加强）：先等详情页专属编辑区标识 `Source` 真实渲染（骨架/空态/列表页均无此标识，id 无效则超时失败），再断言「未找到该图集 / Diagram set not found」空态为零、h1 可见，且落地 URL 与取到的 id 完全一致、query 保留。
   - P35 只钉行为契约：`/tack/workflows` 落地 `/tack/skills?mode=strategy` 且 strategy 模式 pill 可见。当前仍是客户端 redirect，本 packet 未改实现；后续 Ops lane 改服务端 307 时该用例应原样通过。
   - spec 内不启停/杀任何进程。

### T2-B：P18 `/module-disabled`

1. **`src/app/(dashboard)/module-disabled/page.tsx`（server page）**
   - 接收 `module?` 与 `from?`（含数组形参兜底，取首值）。
   - `from` 经现有 `safeRedirect()` 归一，非法/缺失回退 `/codesets`；归一后的 path 才传给 notice，攻击者原文不上页面。
   - 非法 `module`（注册表查无）：不崩溃，按通用模块名降级渲染，并 `console.warn` 一次暴露脏链接；无 `module` 参数的正常缺省不 warn。

2. **`src/platform/modules/disabled-module-notice.tsx`（client）**
   - 保留 amber 卡片与亮色设计语言；整页 `bg-neutral-50` → `bg-background`；图标 `aria-hidden`；全页唯一 h1。
   - 全部内联 `zh ? ... : ...` 文案移除，改走六语言 `moduleDisabled.*`。
   - 明确展示：模块被部署功能开关关闭、需联系管理员/部署方；归一后的原请求路径；「重试访问」→ 安全 `from`；主 CTA「返回代码集」→ `/codesets`；次链接「返回营销首页」→ `/`。
   - `data-testid="module-disabled-notice"` / `data-testid="module-disabled-from"` 供 e2e 稳定挂钩（locale 无关）。

3. **messages（六语言，key 结构对称，未修整份文件格式）**
   - 新增 `moduleDisabled.*`：`backHome / backToCodesets / description / genericModule / requestedPath / retry / title`（`description` 含 `{module}`、`requestedPath` 含 `{path}` ICU 参数）。
   - ja/ko/ru/zh-TW 均为本地化文案，无原始 key/英文占位。
   - 补齐 ja/ko/ru/zh-TW 的 `paradigms.moduleLabel`（パラダイム / 패러다임 / Парадигмы / 範式）；其他现有 message 语义未改。

## 二、测试

- **`src/__tests__/platform/disabled-module-notice.test.tsx`**
  - 按仓库既有模式（services-i18n）mock `next/navigation`：保留 actual exports，`useRouter` 返回 `refresh/push/replace/prefetch` 的 `vi.fn()`；**不 mock `@/lib/i18n`**，真实验证六语言 messages 与 ICU interpolation。
  - 六语言 `moduleDisabled.*` key 存在/对称/非空、`paradigms.moduleLabel` 六语言齐全；ja/ko/ru/zh-TW 非英文占位。
  - 英/中渲染：标题、功能开关说明、原请求路径、主次动作 href（`/codesets`、安全 from、`/`）。
  - server page 行为（mock 注册表）：非法 `module` warn 一次且通用名降级；合法/缺省不 warn；query 数组形参取首值；合法站内 from 原样保留。
  - 安全 from 参数化覆盖评审要求的四族攻击值：`https://attacker…`、`//attacker…`、`/\attacker…`、`javascript:…`——每族断言显示/重试 href 回退 `/codesets` 且攻击者原文不在 DOM。只断言角色/文案/href，不断言实现细节。
- **`e2e/module-disabled.spec.ts`（不启动服务）**
  - `@module-disabled`（隔离 `:3108`，`NEXT_PUBLIC_DISABLED_MODULES=market`）：地址栏保持 `/market`、通知可见、h1 唯一、重试指向 `/market`、主次链接就位；四族恶意 from 逐个 `page.goto` 循环断言——`module-disabled-from` 显示回退 `/codesets`、通知 DOM 不含该族原文、无 `javascript:` href。
  - `@module-enabled`（隔离 `:3109`）：`/market` 渲染真实 Market 页（hero searchbox 可见）、无禁用通知。
  - 两个 tag 为纯 ASCII，已校验文件无零宽字符，可 `--grep` 分别运行。
- **`e2e/nav-alignment.spec.ts`**：E1—E8/P26/P35 契约（见上）。

## 三、Codex 真实运行记录与本轮纠偏

第一轮交付后由 Codex 真实执行，结果与修正如下：

- `npm run typecheck`：**通过**。
- 生产/测试/e2e 文件定向 ESLint：**通过**。
- `vitest run src/__tests__/platform/disabled-module-notice.test.tsx`：**10 tests 中 2 passed、8 failed**。
  - 失败形态：8 个渲染测试全部在 `I18nProvider -> useRouter()` 处抛 `invariant expected app router to be mounted`，未走到业务断言。
  - 根因：`I18nProvider` 内部调用 `useRouter()`，jsdom 下没有 app router 挂载；仓库既有 services-i18n 测试已有 mock `next/navigation` 的模式，本测试漏配。
  - 修正：按既有模式补 mock（保留 actual、仅替换 `useRouter`），不动 `@/lib/i18n`，保证 messages/interpolation 仍走真实路径。
- 同轮按评审要求补强（均属测试侧，实现未改）：
  - 单测安全 from 由 2 族扩到 4 族并参数化；补数组取首值用例与合法 from 正向用例。
  - `e2e/module-disabled.spec.ts` 禁用态恶意 from 由单条 `https://` 扩为四族循环逐次断言。
  - `e2e/nav-alignment.spec.ts` E7 落地证明加强：排除空态 + URL 与真实 id 一致，替代原「任意 h1 可见」。
- **Codex 纠偏后复验**：定向 Vitest 1 file / 14 tests 全绿；`npm run typecheck` 全绿；6 个生产/测试/e2e 文件定向 ESLint 全绿；Playwright `--list` 成功发现 2 个 spec 共 13 个测试，证明配置与测试收集正常。
- **仍待真实环境**：e2e 两套（`:3108` 禁用态 / `:3109` 启用态、导航契约对 edge）仍需实际前端与真实数据执行；Kimi session 按护栏未自行运行测试。

## 四、需 Codex 真实环境验收的项

- **E7（真实深链）**：契约已按 packet 写入 spec——从 `/diagram-sets` 实际 DOM 取现存 id 后验证 `/templates/<id>` → `/diagram-sets/<id>`；环境无可用 id 时用例会清晰报错停止而非冒充通过。需在含真实 diagram-set 数据的部署上由 Codex 验收。
- **E9/E10（Draw 上游健康）**：`/draw` → `DRAWIO_UPSTREAM` 的 rewrite 属部署/上游健康范畴，**不伪造为前端可控单测**；`next.config.js` 中 rewrites 配置未动，由 Codex 在部署环境验收。
- **P35 服务端化**：本 packet 只建立行为契约；客户端 redirect → 服务端 307 的转换归后续 Ops lane，转换后既有契约用例应原样通过。

## 五、写入文件清单

- 第一轮（生产+测试）：改 `next.config.js`、`e2e/nav-alignment.spec.ts`、`src/app/(dashboard)/skills/page.tsx`（仅注释）、`src/platform/modules/disabled-module-notice.tsx`、`src/app/(dashboard)/module-disabled/page.tsx`、`messages/{en,zh,ja,ko,ru,zh-TW}.json`；新 `src/__tests__/platform/disabled-module-notice.test.tsx`、`e2e/module-disabled.spec.ts`、本报告。
- 本轮（Codex 纠偏，仅 4 文件）：改 `src/__tests__/platform/disabled-module-notice.test.tsx`、`e2e/module-disabled.spec.ts`、`e2e/nav-alignment.spec.ts`、本报告。
- 始终未触碰：middleware / registry / flags / safeRedirect / P35 实现 / D1—D3 相关文件。
