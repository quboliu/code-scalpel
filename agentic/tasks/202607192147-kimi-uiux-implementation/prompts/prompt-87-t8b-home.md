# T8-B · 首页 P01 全项（K3 自主实施）

模型／任务：你是 Kimi Code K3。在隔离 lane `feat/202607192147-kimi-uiux-lane-a-t8b-home` 实施 T8-B / P01 首页全部 #1—#8。你主导实现、测试与报告；完成后立即停止，不得开始 T8-C 或任何其他页面。

## 已冻结的源码事实

- 唯一规格：`agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` 的 T8-B 行。
- 页面由 `src/app/page.tsx` 编排；营销组件均在 `src/components/home/`。首页必须维持**亮色基调**，深色只允许既有局部深色组件，不能改成暗色首页。
- 当前 `HOME_GLOBAL_CSS` 在 `src/components/home/shared.tsx` 含 Google `@import` 与 `csFloat/csFloat2`；必须取消远端 `@import`，以 `next/font/google` 取代，并为浮动动画加系统 reduced-motion 保护。
- 真实锚点只有四个：`#capabilities`、`#diagrams`、`#tack`、`#platform`。Hero 当前有 `navDocs` 外链和次 CTA `/codesets`，它们分别是要移除的假链接与要替换为 `#capabilities` 的 CTA。
- 资产实际尺寸：`diagram/skills/studio/market/monitor.png`=1440×1000；`graph.png`=2934×1708；`profile.png`=2934×1726。
- 六语 `home.landing` 现均为 89 key。只有确实新增的可见文案才可编辑六个 `messages/*.json`，并保持 key set 完全同构；不要为了本批无意义重写文案或排序。

## 允许读取

1. 本 prompt、实施计划 T8-B 行；
2. `src/app/page.tsx`、`src/app/layout.tsx`；
3. `src/components/home/**`（全部只读，除写白名单外）；
4. `src/lib/utils.ts`、现有字体 CSS、`next.config.js`（只读）；
5. 六个 `messages/*.json` 的 `home.landing`；
6. `public/homepage-design/*` 的文件名与上述固定尺寸；
7. 相邻 home / app 测试惯例。

## 唯一写入白名单

1. `src/components/home/shared.tsx`；
2. `src/components/home/HeroSection.tsx`；
3. `src/components/home/FooterSection.tsx`（只为锚点/链接事实收敛所必需的最小改动）；
4. `src/app/page.tsx`；
5. `src/app/layout.tsx`；
6. `src/__tests__/home/home-page-uiux.test.tsx`（新建）；
7. 六个 `messages/{en,zh,zh-TW,ja,ko,ru}.json`（仅有真实新增 key 时）；
8. `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-a-t8b-home.md`（新建）；
9. 本 prompt（仅事实性勘误）。

绝不修改其它文件，特别是任何 API、配置、依赖/lock、globals.css、任务计划、commands.md、其它 home section、部署/Docker 文件。

## 必须完成的单一方案

1. **视觉 token 收敛**：在 `shared.tsx` 导出明确、可复用的 `homeTokens`（或等价只读 token registry），只收敛重复出现的关键间距/容器/色彩/圆角或阴影 token；保留现有首页的明暗交替节奏、近黑 CTA 与视觉身份，不搞全页重绘。
2. **字体**：移除 `HOME_GLOBAL_CSS` 的外部 `@import`；通过 `next/font/google` 以本地自托管方式提供当前首页的 Space Grotesk、Noto Sans SC、JetBrains Mono（在 app/layout 或 page 的正确 server 边界落点），并让 `FONT_BODY/FONT_DISPLAY/FONT_MONO` 实际消费 font variables/class，不引入 hydration 问题。不得改 CSP/middleware。
3. **动画**：保留默认 `csFloat/csFloat2` 视觉；在 `prefers-reduced-motion: reduce` 时明确关闭该动画（不以 JS 监听实现）。
4. **导航和 CTA**：所有首页导航只指向上述四个真实 anchor；移除 `navDocs` 的外部假文档链接；hero 次 CTA 改为 `#capabilities`。品牌 `#top` 与主 CTA `/codesets` 保持其合理用途。不要创建伪链接。
5. **图片**：将 `ScreenshotFrame` 的 `<img>` 迁到 `next/image`，并按上述实际尺寸传递 intrinsic width/height 与适当 `sizes`；保持 `alt`、响应式 `w-full h-auto` 和 screenshot frame 的现有尺寸/裁剪语义。不要改变 `LogoMark`（不是本条目的截图资产）。
6. **响应式/可访问性**：保持现有桌面/移动布局与亮色基调，修正能从源码确定的对比度/断点问题；四个 section 锚点须可被键盘聚焦（`tabIndex={-1}` 或等价可达语义）且不破坏现有 scroll。不要把动画或视觉关键交给不稳定运行时计算。
7. 只在需要时变动 messages；若移除 `navDocs` 后 key 成为死 key，可保留以免本批无谓 i18n 破坏，报告必须说明。

## 测试与报告

新建 `home-page-uiux.test.tsx`，至少覆盖：

- 四个锚点均存在且可聚焦；Hero 的导航 href 集合只属于 `#capabilities/#diagrams/#tack/#platform`，不存在外部 docs 假链接，次 CTA 为 `#capabilities`；
- `HomeStyles` 输出不含 `@import`，且含 reduced-motion 动画关闭规则；
- `ScreenshotFrame` 使用 Next Image 所需的可观察结构/尺寸契约（不复制原生 `<img>` 截图实现）；
- `homeTokens` 为稳定导出、且首页仍是亮色 main 基调；
- 字体实现不在客户端 effect/运行时注入中完成。

报告必须为华文：逐项映射 #1—#8、列出精确文件和 assets 尺寸、无障碍/桌面/移动行为、i18n 是否变动、写域、风险/回滚、未执行命令与未触碰项。不能杜撰截图、性能数据或浏览器实测。

## 绝对禁止

禁止终端/Bash/Python/Node/npm/Git/测试/lint/typecheck/build；禁止 service/端口/浏览器/Docker/网络/部署；禁止 subagent；禁止读取工作区外目录。不要启动下一批。

## 停止

完成白名单内产品代码、测试、报告后立即停止。最终回复只列修改文件、逐项实现摘要、测试/报告位置、未执行命令与未触碰项。
