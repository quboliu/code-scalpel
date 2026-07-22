# T7-G：Codeset 详情页 P07 #1/#3/#4/#6/#7/#8（K3 自主实施）

模型／任务：你是 Kimi Code K3。只完成本 packet 的 Codeset 详情页精修；不要开始 T7-H 或任何其它批次。

## 已冻结现场

- 工作目录必须是 `/home/quboliu/WorkSpace/Aranya/ResumeProj/00-代码手术刀/code-scalpel-wt-uiux-c-ops`。
- 允许写入的 lane 分支：`feat/202607192147-kimi-uiux-lane-c-t7g-codeset-detail`，基线为正式集成 `3894909864e7704b31d4cea9f5693e7b61f4fa20`。
- `main` 与 `origin/main` 都是冻结的 `1e61a82a0959e99349fcc75ad23395fdf8ce41a6`；绝不切换、提交、推送或改动它们。
- 这是 P07 的后续切片。P07 #2（三栏 loading shell）和 #5（ProfileCardReader 移动 disclosure／PaneRailChrome）已经完成，**绝不能重做或改动**。
- 不改变三分支状态门（`needsSource`／无 profile／有 profile）、轮询周期和条件、`isFullContentPage`／`usesIsolatedPaneScroll` 滚动语义、API 契约、路由集合或 query key 的既有含义。

## 允许读取（仅项目内这些精确文件）

1. `src/app/(dashboard)/codesets/[id]/layout.tsx`
2. `src/app/(dashboard)/codesets/[id]/page.tsx`
3. `src/app/(dashboard)/codesets/[id]/_components/ProfileEmptyState.tsx`
4. `src/app/(dashboard)/codesets/[id]/_components/SourceUploadCard.tsx`
5. `src/components/codeset-workspace/AnimatedSegmentedSwitch.tsx`
6. `src/components/doc-collection/markdown-scroll-sync.ts`
7. `src/lib/use-reduced-motion.ts`（只能读取既有 SSR-safe 契约；除非证据表明本批根修必须，默认不改）
8. `src/lib/api/_client.ts`、`src/lib/api/domains/projects.ts`、`src/lib/api/domains/space.ts` 及它们所需类型（只读，用于 `ApiError.status` 和缓存事实）
9. `src/__tests__/codeset-detail-loading.test.tsx`、`src/__tests__/codesets/profile-card-reader-rails.test.tsx`、`src/__tests__/components/markdown-scroll-sync.test.ts`（只读，最后一个可按下述写域修改）
10. `messages/{en,zh,ja,ko,ru,zh-TW}.json`（仅为把新增 key 放到既有 namespace；不得整体排序或重排无关内容）
11. 本 prompt、`06-kimi-implementation-plan.md` 的 T7-G 行、P07 §文件级实施表（只读）。

不要递归读取目录、不要读取其它历史报告、其它页面、私有 Kimi session 文件或任何凭证。

## 允许写入（闭集白名单）

- `src/app/(dashboard)/codesets/[id]/layout.tsx`
- `src/app/(dashboard)/codesets/[id]/page.tsx`
- `src/app/(dashboard)/codesets/[id]/_components/ProfileEmptyState.tsx`
- `src/app/(dashboard)/codesets/[id]/_components/SourceUploadCard.tsx`
- `src/components/codeset-workspace/AnimatedSegmentedSwitch.tsx`
- `src/components/doc-collection/markdown-scroll-sync.ts`
- 新建 `src/__tests__/codesets/codeset-detail-uiux.test.tsx`
- 可修改 `src/__tests__/components/markdown-scroll-sync.test.ts`
- `messages/en.json`、`messages/zh.json`、`messages/ja.json`、`messages/ko.json`、`messages/ru.json`、`messages/zh-TW.json`（只能新增本批 `projectOverview`／必要的现有 namespace key；六语言 key 集合必须相同，不能以英文占位）
- 本 prompt（仅允许补充执行事实，若确有必要）
- 新建 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t7g-codeset-detail.md`

除此以外一律禁止写。尤其禁止改 `ProfileCardReader.tsx`、`ProfilePaneChrome.tsx`、`messages` 的无关块、`src/lib/use-reduced-motion.ts`、`src/lib/api/**`、`src/components/hf/**`、全局 CSS、配置、package/lock、e2e、Docker、端口服务、部署文件、Git hooks。

## 必须交付的行为

### #1 主切换：发现性 + 键盘 roving tabindex

- Codeset 主切换在 `lg`（≥1024px）显示每个项目的图标和文字；小于 `lg` 保持图标优先、名称仍存在于可访问名称中。不要靠客户端窗口测量造成 hydration／首帧跳变。
- `AnimatedSegmentedSwitch` 的 tablist 实现方向键 roving tabindex：仅当前可聚焦 tab 是 `tabIndex=0`，其余为 `-1`；`ArrowLeft`／`ArrowRight` 按循环顺序把焦点移到上一／下一项，`Home`／`End` 到首／尾。必须处理 `<Link>` 与 `<button>` 两种 item，不吞掉其它按键，不改变 href／Chat toggle 的业务语义。
- 焦点移动不应靠点击来改变路由或 Chat 状态；仅移动 DOM focus。可见 focus ring 仍然存在。
- 保持 motion-reduce 不动效；不要把五个 tab 变成五个顺序 Tab 停靠点。

### #3 Empty State

- `ProfileEmptyState` 去掉在页面白底上的外框／框中框感，仍保留内容可读的居中布局和既有生成交互。
- Space 操作旁以本地化文字说明 Space 的用途，而不是只给裸词；失败状态必须用语义一致的 danger 样式，不能继续伪装为 `neutral`。
- 所有新可见文字走现有 i18n；保持 zh 与其他 locale 的真实语言文案。

### #4 上传卡

- 拖入时的虚线边框及背景使用现有产品蓝 accent（`--cs-accent` 可用），不是近黑；深色态仍有足够对比。
- 错误必须区分本地校验、源码包上传失败、上传成功后启动分析失败；当前把两个网络步骤合成一个 `error` 不够。保留前置 `.zip`／100MB 检查及请求时序（上传成功后才 create job），不制造假的“重试”按钮。
- 错误使用本地化、阶段清晰的主文案；如保留服务端详细错误，需作为补充而非替代阶段说明。

### #6 reduced motion

- `scrollMarkdownHeadingIntoContainer` 请求 `smooth` 时，在调用前安全检查用户 reduced-motion 偏好；命中则以 `auto` 滚动。SSR、无 `matchMedia` 的 jsdom／旧 WebView 必须安全回退，不得写全局 `window.matchMedia`，不得改 `useReducedMotion` 来给本地 helper 打补丁。
- 为 smooth 与 reduced-motion 分支补可靠断言。

### #7 壳顶栏全局进度

- Layout 顶栏基于既有 `['project', codesetId]` 和 `['space-profile-card', codesetId, locale]` 缓存／同一 API 合约，在分析中、Profile queued 或 generating 时提供简洁、本地化、可访问的进行中徽章；切换 Code／Visual／Space 后仍由 layout 显示，终态自动消失。
- 不另建状态 store、不得变更轮询频率或在 layout 引入独立的人工轮询。徽章文本须说明当前进度类型，不能只显示装饰 spinner。

### #8 Not found 与网络错误

- `page.tsx` 按 `ApiError.status === 404` 区分项目不存在（含返回 `/codesets` 的 CTA）和网络／其它加载失败（可重试当前 query 的 CTA）。加载中仍用既有 `CodesetDetailLoadingShell`。
- 绝不能把任何错误渲染成“项目不存在”；不修改成功、上传、Profile 生成三分支。

## 测试与报告

- 新的页面级 Vitest 覆盖至少：desktop／mobile 标签结构和五段 roving 焦点、Space 说明与失败语义、上传三阶段错误和蓝 accent、layout 进行中徽章的分析／queued／generating／完成消失、404 返回 CTA 与网络 retry、reduced-motion 的即时滚动。测试必须使用现有公开 API mock，不能 import Next 私有内部路径，不能全局污染 `matchMedia`。
- 测试可扩展现有 scroll-sync test；若 React Query／Next router mock 需要设置，在每例后完全恢复。
- `reports/lane-c-t7g-codeset-detail.md` 必须用华文记录：每个 #1/#3/#4/#6/#7/#8 的具体产物及证据、写入文件清单、i18n key 与六语同构自检、未触碰 #2/#5 的证据、测试建议（由 Codex 执行）、风险与偏差。不得声称运行过被禁止的命令。

## 禁止操作与停止线

不运行 Git、npm、npx、node、Vitest、lint、typecheck、build、Playwright、Docker、服务、浏览器、网络请求或端口操作；不启动／停止／触碰 `:3000`；不使用 subagent；不执行部署。不要创建临时 debug 文件。

完成后仅做允许的静态通读、`git diff --check`、精确 `git status --short` 和针对本批文件的占位／禁用词扫描（这些都是只读）。确认写域闭合并在终端总结：完成项、修改文件、静态检查、未执行的验证、已知风险与任何偏差。随后停止等待 Codex 验收。
