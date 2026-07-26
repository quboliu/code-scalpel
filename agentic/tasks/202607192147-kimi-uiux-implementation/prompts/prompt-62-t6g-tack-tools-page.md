# Kimi K3 自主任务：T6-G `/tack/tools` 工具目录页精修

Model/task：你是 Kimi Code K3。本轮由你自主完成 T6-G / P34 #2—#7 的整包实现；Codex 在你结束前只作低频只读监控，绝不拆分、代写或中途纠偏。请完成代码、测试、六语文案和报告，不要只输出方案。

## 0. 工作目录、分支与铁律

- 唯一工作目录：`/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`
- 唯一允许分支：`feat/202607192147-kimi-uiux-lane-c-t6g-tack-tools`
- 基线 commit：`072025ca384cd28444f71eb4409656280c4a6a73`。
- 开始时仅用 `pwd`、`git branch --show-current`、`git status --short`、`git rev-parse HEAD` 做护栏；分支、基线或干净状态不符即停止并报告。
- 禁止任何 Git 写操作：不 commit、不 push、不切分支、不 merge、不 rebase、不 reset；绝不触碰 `main`。
- 不得启动/停止服务、部署、Docker、浏览器、网络请求或端口；尤其绝不触碰 `:3000`。
- 不使用 subagent；不读写工作区外路径（包括 `~/.kimi-code/**`）。
- 不改 package/lockfile、OpenAPI、后端、Docker、部署文件、Studio、`/tack/workflows`、其它页面或共享组件；不改 `commands.md`。

## 1. 只读范围

只读下列输入；仅在实现/类型/测试所需时，才可窄读其直接依赖，禁止全仓扫描：

- 本 prompt 与 `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` 的 T6-G/P34 段。
- `src/app/(dashboard)/tack/tools/page.tsx`
- `src/app/(dashboard)/tack/tools/lib/toolI18n.ts`
- `src/__tests__/tack/tools-page.test.tsx`
- `src/components/hf/SearchInput.tsx`、`AssetGrid.tsx`、`CardSkeleton.tsx`、`EmptyState.tsx`、`ErrorState.tsx`、`PageHeader.tsx`
- `src/components/tack/Pill.tsx`、`src/lib/i18n.tsx`
- `src/lib/api/domains/agent.ts` 的 `listTools`、`src/lib/api/types/agent.ts` 的 `AgentToolMeta`、`src/lib/api-types.gen.ts` 的 `ToolMeta/ToolInfo/ListToolsResponse`、observability response 的 `tool_stats` 类型。
- `messages/{en,zh,ja,ko,ru,zh-TW}.json` 的 `tack.tools` 子树。

## 2. 唯一写入白名单

只可写下列文件：

- `src/app/(dashboard)/tack/tools/page.tsx`
- `src/__tests__/tack/tools-page.test.tsx`
- `messages/en.json`
- `messages/zh.json`
- `messages/ja.json`
- `messages/ko.json`
- `messages/ru.json`
- `messages/zh-TW.json`
- 新建 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6g-tack-tools-page.md`

若正确实现必须超出白名单，停止并报告；不要顺手修改 API domain、生成类型、`toolI18n.ts`、`SearchInput` 或其它共享件。

## 3. 已冻结的源码/契约事实

1. 当前页面以手写搜索框、div-grid 六列“伪表格”呈现所有宽度；窄屏无专用信息卡，行 button 也没有 `aria-expanded` / `aria-controls` / region。
2. 当前 `SearchInput` 是既有 canonical component，要求 `value`、`onChange`、`aria-label`、`clearLabel`；只消费，不修改。
3. 当前 `Pill` 已提供文字和 `aria-pressed`，可直接用于筛选；只消费，不修改。
4. `api.agent.listTools()` 的 OpenAPI 事实是 `ToolMeta | ToolInfo` 的 union：enriched `ToolMeta` 有 `category`、`parameters`、`is_read_only`、`is_concurrency_safe`；legacy `ToolInfo` 只有 `name`、`description`、`args`、可选 `example`。当前页面把响应强 cast 成 enriched `AgentToolMeta[]`。本轮不得改 API/type/OpenAPI，但页面本地必须安全显示两种真实形态，不能因 legacy fallback 崩溃、渲染 `undefined` 或假造后端字段。
5. `api.observability.getAgent()` 的 `tool_stats` 是可选运行观测；缺少某工具统计和统计存在但 `call_count === 0` 是不同事实。不得把它们混成同一种 `—` 语义，也不要虚构实时性/刷新时间。
6. `toolI18n.ts` 是既有中英人话描述表，接受 `zh` boolean；不得修改它。继续把其回退输出当工具契约/人话内容，不要错称成实时指标。
7. 现有 category、read-only、搜索、错误重试、query key、亮色 Tack 视觉语言都是已存在能力；必须零功能损失。

## 4. 必须完成的 T6-G 行为

### A. 响应式双视图（P34 #2）

- `<md`：使用语义清晰的工具信息卡（不是 6 列压缩表），每张卡必须可一眼读到名称、分类、简述、能力徽章、参数数和观测摘要；卡内 disclosure 可展开参数/契约详情。
- `md+`：使用真正的语义 `<table>`，包裹横向滚动容器，表自身最小宽度 `min-w-[720px]`；保留列对比能力，不能挤压或截断为不可读的窄格。
- 可以在 DOM 同时保留两套响应式分支，但每个 disclosure 的 `id` 必须跨 mobile/desktop 都全局唯一（例如明确 variant suffix）；不可产生重复 id 或一个控制器指到隐藏的同 id 区域。
- 保持低风险：不改共享组件、不引入新依赖、不做暗色或全站主题重写。

### B. 行/卡 disclosure 语义和选中状态（P34 #3）

- 每条工具的展开控制必须是原生 button，具备本地化的可访问名、准确 `aria-expanded` 和对应 `aria-controls`。
- 展开区域有 stable unique id、`role="region"` 与本地化可访问名；参数区、raw contract 区在该区域内。折叠时不留下无效引用。
- 展开的 row/card 必须有不只颜色的可感知 selected/open 状态（如文字状态、`data-state="open"`、边框/背景），同时不能嵌套 interactive controls。
- 真实 table 内用合法 table DOM：summary/content 以额外 `<tr><td colSpan>` 或等价合法结构承载；不要把 block div 直接塞进 tbody。

### C. 徽章、图例与表格可访问性（P34 #4/#6）

- 把当前视觉缩写 `RO` 与 `∥` 保留为紧凑徽章，但每个徽章必须带 sr-only 全称（分别对应 read-only / concurrency-safe），不能只依赖色彩、符号或 title。
- 在目录内容区提供一条简洁、已本地化的 legend，解释两枚徽章。手机卡和桌面表都可理解，不重复制造噪音。
- 桌面表头全为真实 `<th scope="col">`；参数子表也完整使用 `scope="col"`。required 的星号必须有文字语义，不能只显示 `*`。

### D. 状态诚实与筛选（P34 #5）

- 明确区分并给出已本地化、对用户有用的文案：
  1. 工具 API 成功但列表为空（当前没有已注册/可用工具）；
  2. 有工具但当前筛选/搜索无匹配；
  3. 单工具没有 observability 统计（未知/未提供）；
  4. 统计存在且 zero calls（明确显示 0，而不是未知）。
- `avg_duration` / `error rate` 同样不能把「无观测」伪装为零；零调用时可显示清晰的零调用口径，非零统计保持原有格式与阈值语义。
- 保持 API 主列表失败的 `ErrorState + Retry`；observability 失败不得把工具目录伪装为空或阻塞工具清单，应该诚实标为观测暂不可用（不增加 API）。
- category/read-only/search 继续交集过滤，clear 同时清除所有本地 facets；每一个可见字符串、heading、aria label、legend、empty/error/telemetry 描述和数值替代文案都迁至 `tack.tools.*`。不要留下 `zh ? ... : ...`。

### E. SearchInput 收编（P34 #6）

- 移除本页手写 `<Search>` + `<input>`，改用 `SearchInput`；提供 `aria-label`、placeholder、clearLabel 的六语 key。
- 保持 name、description 和既有 `toolI18n` 人话描述的大小写不敏感搜索；清除立刻恢复筛选结果。

## 5. 测试与自检（由你自主完成）

扩展 `src/__tests__/tack/tools-page.test.tsx`，至少覆盖：

1. API error 可 retry，成功空工具列表与「有工具但筛选无匹配」是不同空态。
2. legacy `ToolInfo` fallback（`args`）不会崩溃且能显示安全 fallback；不要把 legacy item 假称有 RO/并发 metadata。
3. `<md` 信息卡与 `md+` 真实 table 两个结构均存在对应 testid/语义；desktop table 有 column header 的 scope，table 最小宽度契约存在。
4. desktop 与 mobile disclosure 的 `aria-expanded`/`aria-controls`/region 有效、全局 id 不重复、展开 selected state 可断言。
5. RO/并发 badge 有可访问全称，legend 存在；required 星号有文字语义。
6. observability missing 与 `call_count: 0` 显示不同，不把未知写为零；非零指标仍显示。
7. SearchInput 搜索/清除、category/read-only 交集和 clear 全部回归。
8. 六语 key set/非空与 `zh ?` 禁用扫描由你自检；T6-F Skills 与其它 Tack 测试不退化。

可运行且建议实际运行：

- `npm run test -- src/__tests__/tack/tools-page.test.tsx`
- `npm run test -- src/__tests__/tack`
- `npm run typecheck`
- `npx eslint 'src/app/(dashboard)/tack/tools/page.tsx' 'src/__tests__/tack/tools-page.test.tsx'`
- `git diff --check`

不要跑服务、Playwright、Docker 或真实端口。若命令失败，先在白名单内定位并根治后重跑；无法解决须如实报告，不得跳过。

## 6. 报告与停止边界

新建华文报告 `reports/lane-c-t6g-tack-tools-page.md`，必须包含：

- P34 #2—#6 的逐项实现、responsive DOM/id 方案、table/card 语义和 Legacy `ToolInfo` fallback 事实。
- 「工具空列表／筛选空／无观测／零调用」的区分规则。
- 所有写入文件、新增 `tack.tools` keys、每项验证的真实命令与结果。
- 无 Git 写、无 main、无服务/部署/`:3000`、无 subagent、无越界文件的确认。
- 任何失败命令、重试、偏差或未决风险；禁止把未运行的验证写成通过。

完成前自检：

- `git status --short`
- `git diff --check`
- 对页面/测试/报告窄范围扫描 `TODO|TBD|PLACEHOLDER|待补|同上|后续再说|zh \\?|window.location`
- 脚本确认六语 `tack.tools` key set 完全一致且 value 非空。

到此停止，不得开始 T6-H 或任何其它页面。终端总结要列出 session id、改动文件、验证结果、偏差与是否需要 Codex 审计纠偏。
