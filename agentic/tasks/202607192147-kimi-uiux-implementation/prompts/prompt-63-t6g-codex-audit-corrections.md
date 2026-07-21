# Kimi K3 audit correction：T6-G `/tack/tools`

Model/task：继续你刚完成的 T6-G 同一 Kimi K3 会话。Codex 已完成独立源码审计，发现下列明确问题。请只在本轮白名单内根治、测试并更新报告；不要只回复分析。

## 0. 工作目录、基线与硬边界

- 工作目录必须是 `/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`。
- 当前分支必须是 `feat/202607192147-kimi-uiux-lane-c-t6g-tack-tools`；基线仍是 `072025ca384cd28444f71eb4409656280c4a6a73` 加上你刚完成的未提交 T6-G 改动。先只用 `pwd`、`git branch --show-current`、`git status --short`、`git rev-parse HEAD` 护栏；不符即停止报告。
- 只可写：
  - `src/app/(dashboard)/tack/tools/page.tsx`
  - `src/__tests__/tack/tools-page.test.tsx`
  - `messages/en.json`、`messages/zh.json`、`messages/ja.json`、`messages/ko.json`、`messages/ru.json`、`messages/zh-TW.json`
  - `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t6g-tack-tools-page.md`
- 禁止任何 Git 写（commit/push/switch/merge/rebase/reset）、禁止修改此 prompt / `commands.md` / 任何共享件或其它页面，禁止新建任何临时/调试文件；禁止服务、Docker、浏览器、Playwright、网络、端口和 `:3000`；禁止 subagent；禁止读写工作区外路径（尤其 `~/.kimi-code/**`）。
- 不要开始 T6-H。不要读取凭证。用终端最终输出已知会话 id `session_c4a190dc-5937-4ad5-8436-f0d1130e5b33`，无需再探测环境或用户目录。

## 1. Codex 已证实的问题与根治要求

### A. disclosure id 不能仅靠破坏性清洗

当前 `detailRegionId()` 用 `name.replace(/[^a-zA-Z0-9_-]+/g, '-')`。不同合法工具名会发生碰撞，例如 `fs.read` 与 `fs-read` 都会得到同一 ID；这不满足原任务的“全局唯一 id”。

请在 `page.tsx` 内以**无碰撞且稳定**的编码生成 ID（不要靠随机值、mount counter 或只靠破坏性 replace）。可选择一一对应的字符码/百分号安全编码等；要同时保留 mobile / desktop variant 区分。所有 aria-controls 必须仍准确指向当前 variant 的 region，折叠时依旧没有悬空引用。

在允许的 `tools-page.test.tsx` 中加入回归：同时给 `fs.read` 与 `fs-read` 两个工具，展开后收集全局 `[id]`，必须无重复；每个 toggle 的 aria-controls 必须存在、不同且对应其 own region。不可建立额外 debug test 文件。

### B. 六语文案不能保留用户可见的英文占位

Codex 读取最终六个 `tack.tools` 子树确认：你已新增的 key 有译文，但 ja/ko/ru/zh-TW 仍把旧有用户可见值（如 `title`、`calls`、`avgDuration`、`errorRate`、`readOnly`、`searchPlaceholder`、`noParams`、`params`、`required`、`thType`、`thReq`、错误/空态文案等）保留英语。T6-G 交付要求的是六语页面文案；页面把这些旧 key 全部直接渲染给用户，因此不能以“历史遗留”留作英文占位。

请把 `tack.tools` **全部 49 个扁平用户可见 key** 做完整的自然本地化：

- `en` 保留英文；`zh` 保留简体中文；
- `ja`、`ko`、`ru`、`zh-TW` 都必须为各自自然语言，不得把英语占位遗留给用户（技术符号 `RO`、`∥`、变量 `{n}`/`{name}` 和产品名 Agent 可按语义保留）。
- 六语 key set 不变、值非空、插值占位符语义不丢失；嵌套 `categories.*` 也同样完成。
- 不要把后端返回的 raw tool name/description/contract 文本强行翻译；本要求只针对 `tack.tools` 静态 UI 文案。

### C. 报告必须如实说明本轮过程偏差，并记录 session id

你现有报告第 6 节称“未读写工作区外路径”，但终端记录显示你为了寻找 session id 曾列出 `~/.kimi-code` 的目录名；这违反了原 prompt 的禁止范围。另在定向测试失败后你曾临时创建 `src/__tests__/tack/__pillname-debug.test.tsx` 测 `Pill` 的可访问名，随后已删除，最终 git status 没有残留。两项都没有改变产品代码、没有暴露凭证内容、没有留下越界文件，但报告不能声称过程从未发生。

请更新报告：

- 在失败/偏差节如实记录这两项过程偏差、其影响范围（仅目录名、临时文件已删除）、以及为何不应重复；不要把它们伪装成未发生。
- 第 6 节改成“最终 diff 写入白名单、没有 Git/服务/端口/部署/主线副作用”，并明确以上两项已记录的例外；不要再写绝对的“未读工作区外路径／无越界文件”。
- 记录精确 Kimi session id：`session_c4a190dc-5937-4ad5-8436-f0d1130e5b33`，而非宣称无 session id。
- 修正 key 数或其它结论若受本轮影响（预期 key 数仍 49）。

## 2. 必跑验证与完成标准

完成后实际运行：

1. `npm run test -- src/__tests__/tack/tools-page.test.tsx`
2. `npm run test -- src/__tests__/tack`
3. `npm run typecheck`
4. `npx eslint 'src/app/(dashboard)/tack/tools/page.tsx' 'src/__tests__/tack/tools-page.test.tsx'`
5. `git diff --check`
6. 脚本检查六语 `tack.tools` 的 49 key set 完全一致、全部非空；另对 ja/ko/ru/zh-TW 机械扫描，禁止静态 UI value 为纯 ASCII 英文占位（技术符号/变量例外须在报告中逐项解释）。
7. 窄扫描页面/test/report：`TODO|TBD|PLACEHOLDER|待补|同上|后续再说|zh \\?|window.location`。

报告验证表必须只写真实运行结果；若失败先在白名单内根治再复跑。结束时输出：session id、修改文件、全部验证、两条审计修正，以及最终 `git status --short`。到此停止。
