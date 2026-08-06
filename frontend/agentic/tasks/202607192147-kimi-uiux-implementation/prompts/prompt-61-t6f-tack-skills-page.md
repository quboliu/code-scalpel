# Kimi K3 自主任务：T6-F `/tack/skills` 技能台账页精修

Model/task：你是 Kimi Code K3。本轮由你自主完成 T6-F / P33 #3—#7 的整包实现；Codex 不会在过程中给你拆分、纠偏或代写，只会在你结束后做独立验收。请直接完成代码、测试、六语文案和报告，不要只给方案。

## 0. 工作目录、分支与铁律

- 唯一工作目录：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`
- 唯一允许分支：`feat/202607192147-kimi-uiux-lane-c-t6f-tack-skills`
- 基线 commit：`07f227b4c8905415c0251a7f48ce24407c3e8575`。
- 开始时仅用 `pwd`、`git branch --show-current`、`git status --short`、`git rev-parse HEAD` 做护栏；分支、基线或干净状态不符即停止并报告。
- 不得执行任何 Git 写操作：不 commit、不 push、不切分支、不 merge、不 rebase、不 reset；绝不触碰 `main`。
- 不得启动/停止服务、部署、Docker、浏览器、网络请求或端口；尤其绝不触碰 `:3000`。
- 不使用 subagent；不读写工作区外路径（包括 `~/.kimi-code/**`）。
- 不改 package/lockfile、OpenAPI、后端、Docker、部署文件、Studio、`/tack/workflows`、其它页面或共享组件；不改 `commands.md`。

## 1. 只读范围

只读以下输入；为实现、类型或测试所需，可在这些路径的直接依赖内做窄范围读取，但不可全仓扫描：

- 本 prompt 与 `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` 的 T6-F/P33 段。
- `src/app/(dashboard)/tack/skills/page.tsx`
- `src/__tests__/tack/skills-page.test.tsx`
- `src/components/hf/SearchInput.tsx`、`src/components/hf/AssetCard.tsx`、`src/components/hf/AssetGrid.tsx`、`src/components/hf/ErrorState.tsx`、`src/components/hf/EmptyState.tsx`、`src/components/hf/PageHeader.tsx`、`src/components/hf/Tag.tsx`
- `src/components/tack/Pill.tsx`、`src/lib/i18n.tsx`、`src/lib/api/types/agent.ts`
- `messages/{en,zh,ja,ko,ru,zh-TW}.json` 的 `tack.skills` 子树。

## 2. 唯一写入白名单

只可写下列文件：

- `src/app/(dashboard)/tack/skills/page.tsx`
- `src/__tests__/tack/skills-page.test.tsx`
- `messages/en.json`
- `messages/zh.json`
- `messages/ja.json`
- `messages/ko.json`
- `messages/ru.json`
- `messages/zh-TW.json`
- 新建 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6f-tack-skills-page.md`

如果正确实现必须超出此白名单，停止并在总结中说明；不要以调用点 workaround 或顺手重构越界。

## 3. 已冻结的源码事实与不得退化的契约

1. 当前页面已完成 T4-D：`TackSkillsPage` 是带 `<Suspense>` 的 client 页面，`TackSkillsContent` 通过 `useSearchParams()` 派生 `mode`，`deriveSkillMode()` 仅接受 `freeform|strategy`，其余回落 `all`；Pill 点击仅用 `router.replace(..., { scroll: false })` 改 URL。这个单一真源必须保持：不得恢复 `window.location`、独立 `mode` state 或 URL 同步 effect。
2. 当前 `SearchInput` 已是 canonical shared component。它要求 `value`、`onChange`、`aria-label`、`clearLabel`，支持 placeholder 和自动清除按钮。只消费它，不修改它。
3. 当前 `AssetCard` 的 `footer` slot 会在同一张 `<article>` 内渲染。详情必须并入该卡的 footer/内容层次，不能再以卡片外的并列白色详情面板制造视觉断裂；本任务不可修改 `AssetCard`。
4. `Skill` 的 `owner_id` 为源数据。`owner_id` 为空/缺失表示内置技能；有值表示用户技能。不得臆造 API、不得改接口。
5. 现有 `parseList()` 把 malformed JSON 与非数组静默吞成空数组；必须升级为稳定的 `{ items, error }` 返回形状。非法数据不能 crash，也不能伪装成「无限制／无步骤」；在展开详情中给出诚实、可访问、已本地化的降级说明。
6. 既有 mode、category、namespace、搜索、加载、错误重试、空态、mode count 和 deep-link 行为均为已验收能力，零功能损失。状态值若来自服务端可原样展示，但任何本轮新增或现存的可见 UI 文案均须走 `t('tack.skills.*')`。

## 4. 必须完成的 T6-F 行为

### A. 详情 disclosure 的可访问性（P33 #3）

- 每张技能卡的「详情」控制器必须是可键盘操作的 `<button>`，带准确 `aria-expanded` 和稳定、全局唯一的 `aria-controls`。
- 展开内容必须拥有对应 id，使用可被辅助技术识别的 region（有可访问名，例如由技能名衍生）；折叠时不留孤立的 controls 引用。
- role prompt 的 `<pre>` 必须可经 Tab 聚焦（`tabIndex={0}`），并有本地化的清晰可访问名；保留换行、长内容滚动和安全文本渲染。
- 避免双 `<footer>`、嵌套 interactive control 或用纯点击 `<div>` 伪造控制器。

### B. 详情融入 AssetCard 与损坏元数据诚实呈现（P33 #4）

- 详情视觉上和 DOM 语义上归属同一张 `AssetCard`；不能保留当前 AssetCard 外层 `space-y-2` + 相邻详情面板。
- `parseList` 对 `allowed_tools` 与 `steps` 都只解析一次并返回 `{ items, error }`。无效 JSON 或非 array 要生成 error；合法空数组不是 error。
- tools metadata 无效时不能把它显示成「所有工具可用」；strategy steps metadata 无效时不能把它显示成「无步骤」。在对应详情区呈现简明、已本地化的说明（建议 `role="status"`），保留其它可用详情。
- 合法无 allow-list 时，保留「所有工具可用」的既有语义；strategy 合法空步骤时可不渲染步骤区，但不可与解析失败混淆。

### C. 搜索框收编（P33 #5）

- 移除本页手写 `<Search>` + `<input>` 组合，改用 `SearchInput`；不新增第三套搜索框视觉。
- 给 `aria-label`、placeholder、clear button 都提供 `tack.skills.*` 的本地化 key；清除后筛选结果应立即恢复。
- 保持现有按 `name/slug/description/category/namespace` 的大小写不敏感搜索，不改变 mode/category/namespace 的组合逻辑。

### D. 内置／用户筛选（P33 #6）

- 增加一个清晰的 facet（在现有侧栏体系内，遵守亮色 Tack 设计语言），将内置和用户技能按 `owner_id` 空/非空区分；没有相应数据时不要渲染零值 Pill。
- 与已有 category、namespace、search、mode 交集过滤；同一来源的重复点击可取消；`clearFilters` 必须同时清除这个新 facet，并让计数准确反映当前 mode 数据集。
- 必须有非颜色的文字标签与 `Pill` 的既有 pressed 状态，移动窄屏也不会横向溢出或失去操作入口。

### E. 本地化与视觉完整性

- 收编本页所有可见内联文案，禁止新增或遗留 `zh ? ... : ...` 文案三元表达式；`namespaceLabel`、`categoryLabel`、mode/filter labels、详情标题、计数、empty/error 说明、status/metadata 说明、tooltip/aria label 均需使用 `tack.skills.*`。
- 只扩充 `tack.skills` 子树，六份 JSON key 集必须严格一致、非空、合法；ja/ko/ru/zh-TW 不得落 key 名或未翻译的占位文案。
- 保持既有亮色卡片和布局语言，绝不引入暗色首页或无关主题重做。不要为了视觉改动共享件。

## 5. 测试与自检（由你自主完成）

扩展既有 `src/__tests__/tack/skills-page.test.tsx`，至少覆盖：

1. 内置与用户 facet 按 `owner_id` 正确筛选、可组合并由 clear 恢复；无对应来源不产生误导性的 facet。
2. 展开／收起有正确 `aria-expanded`、`aria-controls`、对应 region；role prompt 的 pre 可聚焦并具本地化可访问名。
3. malformed `allowed_tools` 与 malformed strategy `steps` 显示诚实降级说明，且不被误判为「all tools」／正常步骤。
4. SearchInput 搜索与清除交互仍能即时过滤／恢复；以可访问名查找，不绑定不稳定 class。
5. T4-D 全部 mode URL 单一真源回归仍绿：missing/illegal/all、freeform、strategy、query preserving replace、无 render 后 replace。
6. retryable error、加载与既有筛选语义不退化。

可运行且建议实际运行：

- `npm run test -- src/__tests__/tack/skills-page.test.tsx`
- `npm run test -- src/__tests__/tack`
- `npm run typecheck`
- `npx eslint 'src/app/(dashboard)/tack/skills/page.tsx' 'src/__tests__/tack/skills-page.test.tsx'`
- `git diff --check`

不要跑服务、Playwright、Docker 或真实端口。若命令失败，先定位并修正本白名单内根因后重跑；如无法解决，如实报告，不要跳过。

## 6. 交付报告与停止边界

以华文写报告 `reports/lane-c-t6f-tack-skills-page.md`，必须包含：

- 每一项 P33 #3—#6 的实现位置和行为；`parseList` 的 error 语义；内置/用户的 `owner_id` 判定。
- 所有写入文件、所有新增 `tack.skills` keys、测试数/命令/实际结果。
- mode URL 契约保持不变的证据；无服务、无部署、无 `:3000`、无 main/Git 写操作、无 subagent 的确认。
- 若有失败命令、修复过程、白名单偏差或未决风险，必须如实写出；不要声称未运行的验证已通过。

完成前自检：

- `git status --short`
- `git diff --check`
- 对页面与测试窄范围扫描 `TODO|TBD|PLACEHOLDER|待补|同上|后续再说|window.location|setMode\\(|useState<.*mode|zh \\?`
- 用脚本确认六语 `tack.skills` key set 完全相同且 value 非空。

到此停止，不得开始 T6-G 或任何其它页面。终端总结必须列出 session id、改动文件、验证命令与结果、是否存在偏差及是否需要 Codex 纠偏。
