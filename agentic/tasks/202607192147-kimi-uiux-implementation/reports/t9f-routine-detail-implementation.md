# T9-F / P40 Routine 详情页精修（仅桌面）— 实施报告

- worktree：`code-scalpel-wt-uiux-f-t9f-routine-detail-r2`
- branch：`feat/202607192147-kimi-uiux-lane-f-t9f-routine-detail-r2`（实施前已核验，未切换、未写入 main 或其它 worktree）
- 基线：`e6faf0c`（`git log --oneline -1` 实测为 `e6faf0c merge: 汇入 T9-B 范式详情精修`）
- 范围：desktop-only；未新增任何 `sm:`/`md:`/`lg:`/`xl:`/`2xl:`/`max-*:` 断点类（已用 `git diff` 逐行 grep 核验，见 §五）；未做移动抽屉/窄屏重排/移动专属交互；既有基线断点（`AssetGrid className="sm:grid-cols-2 xl:grid-cols-4"` 两处）原样保留、未顺手重写。
- 条目归属：评审 §P40 实施表 #1/#3/#4/#5/#7 归 T9-F（#2 归 T1-G 已落地、#6 v1 归 T9-C 落 P37 页、v2=B7 后端登记，见 `06-kimi-implementation-plan.md` §1.3 P40 行与 §2.9 T9-F 行）。

## 一、源码事实核对（实施前已逐条读源码确认）

1. `page.tsx`（改前 331 行）：T1-G 已落地双分区 retry/陈旧标记、页头 trigger/setState 双按钮、15s/10s 双档轮询；InfoCard 仍硬套 `AssetCard`（`typeLabel="详情"` 角标 + 重复 description/tag，`truncate` 长值仅靠 `titleText` 悬浮）；prompt 卡 `whitespace-pre-wrap` 无最大高度；RunRow 时长为 `(duration_ms/1000).toFixed(1)s` 固定秒；`viewTrace` 链接无 `aria-label`；运行历史 50 条上限无口径提示。
2. `formatDurationMs` 真实位置在 `src/components/viz/theme.ts:33`（与计划 §4.3-D6 记录一致）：`!Number.isFinite(ms) || ms <= 0 → '—'`，`<1000 → ms`、`<60s → x.x s`、否则 `x.x m`；零依赖、测试安全。
3. 长内容 disclosure 既有先例：`src/app/(dashboard)/tack/memory/page.tsx:330-376`——阈值 + `line-clamp-2` 折叠、完整原文常驻 DOM、按钮 `aria-expanded`/`aria-controls`、短内容不出控件。本批 InfoCard 沿用同一模式（阈值按本页卡宽取 40 字符，见 §二 #3）。
4. `RoutineRun`（`api-types.gen.ts:4699-4723`）：`id` 为 uuid 字符串、`session_id?: string | null`、`duration_ms: number`。viewTrace 仍只能链到既有 `/tasks/agent` 页面级地址（B7 会话级深链为后端登记，本批不虚构 URL/端点）。
5. i18n 现状：六语 `tasks.routines.detail` 段均存在；ja/ko/ru/zh-TW 该段既有值为英文占位（如 `"viewTrace": "View trace"`），本批新键按各语言给出真实翻译，不回填、不改写既有占位。
6. 测试基建：`routine-detail-page.test.tsx`（T1-G 建，5 条用例）mock 掉 react-query/next-link/api/sonner/i18n 及 hf 组件；i18n mock 的 `t` 原样返回 key（`vars.date` 特例除外），行为断言以 key 为可访问名。

## 二、逐条对应（评审 P40 实施表 #1/#3/#4/#5/#7）

### #1 页头动作与返回

- 返回入口：既有 `Link href="/tasks/routines"`（`ArrowLeft` 图标 + `detail.back` 文案）原样保留，原生锚点天然键盘可达；测试断言其 `href`。
- 动作组：既有「立即触发」/「暂停|启用」双按钮复用 T1-G 既有 `trigger`/`setState` mutation（`api.routines.trigger`/`api.routines.update(id,{state})`）、各自 `isPending` 与 toast/失败语义，未做任何乐观假 UI。本批仅将两按钮容器加 `role="group"` + `aria-label={t('tasks.routines.detail.actions')}`，使「一致的 action group」对辅助技术可辨。
- 动作可见性：沿用 `routine && nextState ? ... : undefined`——routine 不存在（加载失败/无数据）时动作组不在 DOM 中，更不可能执行；新增测试覆盖该保护。
- loading/初始失败/后台刷新失败陈旧/空 runs 四分区逻辑零改动（T1-G 既有用例原样通过，见 §四）。

### #3 InfoCard 语义与长内容

- 8 张信息卡弃用 `AssetCard`，改为每卡一个语义 `<dl>`：`<dt>` 为标签、`<dd>` 为值（含完整原值），`AssetGrid` 网格容器与既有断点类不动。顺带消除 `typeLabel="详情"` 角标与重复 description/tag（评审原文意图）。
- 长值（>40 字符，阈值常量 `LONG_VALUE_THRESHOLD`，页面内注释说明）：`<dd>` 加 `break-words` 并在折叠态 `line-clamp-2`，**完整原值始终常驻 DOM**；卡内出现原生 `<button>` 展开/收起，`aria-expanded` 同步、`aria-controls` 指向该卡 `<dd>` 的唯一 id（8 个固定 id：`routine-detail-state/-kind/-schedule/-timezone/-next-run/-last-run/-failures/-origin`，页面内唯一，测试断言 `querySelectorAll` 计数为 1）。短值（≤40 字符）不渲染任何控件（测试断言网格内仅 1 个按钮）。
- 信息顺序（state/kind/schedule/timezone/nextRun/lastRun/failures/origin）、状态 tone（`stateTone`/失败计数 `text-rose-700`）与既有后端值口径（`schedule_kind:expr` 原值拼接、`fmt` 的 `—` 防护、`String(consecutive_failures)`）全部不变；dl 结构选择"每卡一个 `<dl>`（`<div>` 合法包裹 `<dt>`/`<dd>`）"以兼容既有 AssetGrid 网格，HTML 合法。
- 视觉语言保持亮色紧凑：卡片沿用 `rounded-xl border border-black/[0.07] bg-white p-4 shadow-sm`，与 prompt 卡/历史卡同款。

### #4 Agentic prompt

- 保留既有 `routine.kind === 'agentic' && routine.prompt` 出现条件（不伪造空内容；非 agentic 或无 prompt 时整节不在 DOM，测试覆盖）。
- prompt 正文包进 `max-h-[320px] overflow-y-auto` 滚动区（评审给定尺寸），超长 prompt 限定卡内滚动、不再撑长整页；滚动区 `tabIndex={0}` + `aria-label={t('tasks.routines.detail.prompt')}`（复用该节既有标题键，自然命名），键盘可聚焦后用方向键滚动。

### #5 运行历史

- 时长：每一 run 改调共享 `formatDurationMs(run.duration_ms)`（不再自复制 `(x/1000).toFixed(1)s`）；0/invalid 的 `—` 语义来自共享工具本身，行内不再对 `duration_ms > 0` 做条件隐藏（`—` 即真实口径），长运行按 m 显示。测试覆盖 1200→`1.2s`、90000→`1.5m`、0→`—`。
- 50 条口径：历史区标题行（条数徽章旁）新增 `detail.historyWindow` 说明（zh「仅显示最近 50 次运行」/en「Showing up to the 50 most recent runs」等六语）——明示 `runs(id, 50)` 是窗口上限/数据口径，不足 50 时也不暗示全量历史；常显于分区头部，loading/error/empty 各态均不缺席。
- run 标识与 trace：每个 `<article>` 加 `aria-label={t('...runLabel', { id: run.id })}`（含真实 run id），整行对读屏可辨识；`viewTrace` 链接（仅 `run.session_id` 存在时渲染，既有条件不动）加 `aria-label={t('...viewTraceForRun', { id: run.id })}`，`href` 仍为既有 `/tasks/agent` 页面级链接——未假设任何不存在的详情 URL 或 API（B7 深链为后端登记）。
- 成功/失败徽章、错误信息、输出摘要、时间、双分区失败/陈旧保护零改动。

### #7 测试

- 在既有 `routine-detail-page.test.tsx` 追加 describe「detail polish (T9-F / P40 #1/#3/#4/#5)」8 条行为用例：
  1. 返回链接 `href` + 具名 action group 内含两动作按钮（#1）；
  2. routine 加载失败时动作组与两按钮均不在 DOM（#1）；
  3. 8 对 `term`/`definition` 角色、顺序与真实值口径（#3）；
  4. 长时值 disclosure：`aria-expanded` false→true→false、`aria-controls` 指向唯一 id、折叠时完整原值仍在 DOM、短值无控件（#3）；
  5. 长 prompt 滚动区 `tabIndex=0` + `max-h-[320px]` + `overflow-y-auto` + 全文在 DOM（#4）；
  6. 非 agentic 不出现 prompt 节（#4）；
  7. 时长 `1.2s`/`1.5m`/`—` + 50 条窗口口径文案（#5）；
  8. run article 与 trace 链接含 run id 的可访问名、无 session 的 run 不渲染链接（#5）。
- 全部为行为断言（角色/可访问名/href/DOM 文本），不断言私有实现细节；T1-G 既有 5 条（双分区陈旧/独立 retry/pending 隔离/mutation 接线/换 id 不串数据）原样保留并通过。
- 顺带修正测试基建一处真实缺陷（见 §五「过程记录」）：`next/link` mock 原只透传 `href/className/children`，丢弃 `aria-label` 等其余 props，改为 `...rest` 透传——否则页面新增的无障碍属性在测试中被 mock 吞掉，属于 mock 失真而非页面问题。

## 三、i18n 键（六语严格同构，均置于 `tasks.routines.detail`）

新增 6 键：`actions` / `expand` / `collapse` / `historyWindow` / `runLabel {id}` / `viewTraceForRun {id}`。

- zh：例程操作 / 展开 / 收起 / 仅显示最近 50 次运行 / 运行 {id} / 查看运行 {id} 的轨迹
- zh-TW：例程操作 / 展開 / 收合 / 僅顯示最近 50 次執行 / 執行 {id} / 查看執行 {id} 的軌跡
- en：Routine actions / Expand / Collapse / Showing up to the 50 most recent runs / Run {id} / View trace for run {id}
- ja：ルーチン操作 / 展開 / 折りたたむ / 直近 50 件の実行のみを表示 / 実行 {id} / 実行 {id} のトレースを表示
- ko：루틴 작업 / 펼치기 / 접기 / 최근 50개의 실행만 표시 / 실행 {id} / 실행 {id} 트레이스 보기
- ru：Действия с рутиной / Развернуть / Свернуть / Показано не более 50 последних запусков / Запуск {id} / Открыть трассировку запуска {id}

校验：node 脚本实测六语 `detail` 段 key 集合完全一致（各 26 键）、值均非空、六个 JSON 均可解析。prompt 滚动区 aria-label 复用既有 `detail.prompt` 键，未新增。JSX 中无新增硬编码中英文案（既有 `zh ? '次运行' : 'runs'` 计数为基线遗留，不在本批条目，未动）。

## 四、实际执行的验证命令与结果

| 命令 | 结果 |
| --- | --- |
| `npm ci` | 成功（worktree 首次装依赖；仅 audit 提示，与本次改动无关） |
| `npm test -- src/__tests__/tasks/routine-detail-page.test.tsx` | **13 passed (13)**（T1-G 5 条 + 新增 8 条），vitest 4.1.0 |
| `npm run typecheck`（`tsc --noEmit`） | 通过，无输出 |
| `git diff --check` | 通过，无输出 |
| `npx eslint` 两个改动源码文件 | 通过，无输出 |
| `git diff` grep 新增行断点类 | 无新增 `sm:/md:/lg:/xl:/2xl:/max-*:` 断点类（`max-h-[320px]` 为尺寸类、非断点） |

## 五、过程记录（含失败与修正，如实记录）

1. 首次 `npm test` 失败：`vitest: not found`——本 worktree 从未安装依赖。根因明确后执行 `npm ci` 根治，非代码问题。
2. 首次跑通后 12/13 过、1 败：「trace 链接可访问名」用例发现渲染出的 `<a>` 没有 `aria-label`。根因是测试文件既有 `next/link` mock 只解构透传 `href/children/className`，丢弃其余 props。修 mock 为 `...rest` 透传后 13/13 通过。页面代码本身无误。
3. 无越界写入：全程仅改动白名单内 8 个文件（见 §六）；未触碰 `use-routines.tsx`、列表页、共享组件/API/类型/路由/全局 CSS/锁文件；未做任何 git mutation、未起停服务、未碰 `:3000`、未使用 subagent。

## 六、白名单 diff 清单（`git status --porcelain` 实测核对）

| 文件 | 变更 |
| --- | --- |
| `src/app/(dashboard)/tasks/routines/[id]/page.tsx` | #1 动作组 `role="group"`+`aria-label`；#3 InfoCard 改语义 `<dl>/<dt>/<dd>` + 长值 disclosure（阈值 40、固定唯一 id、`aria-expanded/aria-controls`、完整原值常驻 DOM、短值无控件）；#4 prompt 卡内滚（`max-h-[320px] overflow-y-auto` + `tabIndex={0}` + `aria-label`）；#5 `formatDurationMs` + `historyWindow` 口径 + run article/trace 链接含 run id 的 `aria-label`；移除不再使用的 `AssetCard`/`Repeat` 导入 |
| `src/__tests__/tasks/routine-detail-page.test.tsx` | 新增 8 条行为用例（describe「detail polish (T9-F)」）；`next/link` mock 改为透传全部 props；移除不再使用的 `AssetCard` mock |
| `messages/zh.json`、`zh-TW.json`、`en.json`、`ja.json`、`ko.json`、`ru.json` | `tasks.routines.detail` 各加同 6 键（见 §三），六语同构非空 |

`git status --porcelain` 另有一条 `?? agentic/tasks/202607192147-kimi-uiux-implementation/prompts/prompt-115-t9f-routine-detail-desktop.md`——本任务 prompt 文件，任务下发时已存在于工作区，非本批产生，未改动。

## 七、风险与未虚构声明

- **未虚构任何后端能力**：动作复用既有 `api.routines.trigger/update`；trace 仍是 `/tasks/agent` 页面级链接（B7 会话级深链为后端独立排期，本批只在链接可访问名中包含真实 run id）；50 条窗口文案只陈述既有 `runs(id, 50)` 口径，未暗示存在"加载更多"端点。
- 长值判定用字符数阈值（40），是启发式：极端窄字体/宽字符场景下个别 40 字符内的值理论上仍可能折行被裁——但完整原值常驻 DOM 且 `break-words`，视觉裁剪不造成数据不可达；该模式与 memory 页既有先例一致。
- `formatDurationMs` 改无条件渲染后，`duration_ms=0` 的 run 由"不显示时长"变为显示 `—`——这是共享工具的既有 `—` 语义（任务条目明确要求保持），属有意的口径修正而非回归。
- 既有基线遗留未动（不在本批条目）：页头 `zh ? '次运行' : 'runs'` 硬编码计数、ja/ko/ru/zh-TW 的 `detail` 段英文占位。改动面保持最小。
