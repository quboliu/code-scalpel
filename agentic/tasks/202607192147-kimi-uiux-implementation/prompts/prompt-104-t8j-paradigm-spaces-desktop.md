# T8-J / P21—P23：三类 Paradigm space 页面桌面端自主实现

你在隔离分支 `feat/202607192147-kimi-uiux-lane-a-t8j-paradigm-spaces`，工作树是当前目录；基线为正式 UI/UX 功能分支 `6d1390f`。用户已明确：**不做移动端**。你主导本批产品实现；Codex 只在结束后独立审计、测试、提交、合并与部署。

## 冻结事实与阅读范围

先完整阅读以下文件并以源码为准：

- `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md` 的 T8-J 行和 P21/P22/P23 映射；
- `src/modules/paradigms/pages/space-page.tsx`；
- `src/modules/paradigms/pages/_components/use-paradigm-space-filters.ts`；
- `src/components/hf/SearchInput.tsx`、`SelectionActionBar.tsx`、`FilterRail.tsx`；
- `src/components/paradigms/ParadigmViewTitle.tsx`、`ParadigmSpaceCard.tsx`、`paradigm-ui.ts`、`fusion-navigation.ts`；
- `src/__tests__/paradigms/paradigm-space-filters.test.ts`、`src/__tests__/components/paradigm-space-card.test.tsx` 和相邻 paradigms 测试惯例；
- `messages/{en,zh,zh-TW,ja,ko,ru}.json` 的 `paradigms` 段；
- `src/app/(dashboard)/paradigms/{codeset,diagram,document}/page.tsx`。

实际已确认：三个路由只是同一 `ParadigmSpacePage({kind})` 的实例；`FilterRailItem.icon` 已有扩展点，**不得改 FilterRail**；`ParadigmSpaceCard`/`linked-assets.ts` 属于 T8-K，**不得改**；当前 space query 仍使用完整 `hydrateShelfItem`，T8-J 不重做 T8-I 的渐进水合；`buildFusionHref` 和其 storage-failure toast 语义必须原样保持。

## 唯一写入白名单

- `src/modules/paradigms/pages/space-page.tsx`
- `src/modules/paradigms/pages/_components/use-paradigm-space-filters.ts`
- `messages/en.json`、`messages/zh.json`、`messages/zh-TW.json`、`messages/ja.json`、`messages/ko.json`、`messages/ru.json`（只限 `paradigms.*` 新增/调整 key）
- `src/__tests__/paradigms/paradigm-space-uiux.test.tsx`（新建）
- 允许为 hook 追加必要断言：`src/__tests__/paradigms/paradigm-space-filters.test.ts`
- 本 prompt 与 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/t8j-paradigm-spaces-implementation.md`

禁止修改卡件、API client/types、model、FilterRail、共享组件、route 文件、全局 CSS、配置、Docker、后端、任何 T8-K/T9 文件。不得 Git、npm/Vitest/lint/typecheck/build、服务/端口/浏览器/网络、部署、子 agent。只可静态读源码；不要自行运行 shell 命令。

## 实施目标（单一推荐方案，桌面优先）

完成计划中 T8-J 全部条目，保留项目亮色、紧凑、可扫描的设计语言：

1. **P21 Codeset space**：顶部工具行收编为 canonical `SearchInput`（独立可访问 clear label，不再手写搜索框）；复用 `SelectionActionBar` 正常文档流（真实 count、clear、少于两项 disabled、`aria-pressed` 模式开关、融合 href/error 契约不变）；将“前往实例列表并从所选实例提取范式”的入口作为明确但次级的行动，不放假链接；facet 结构改为按 `kind` 的声明式配置，Codeset 不显示无意义的 diagram engine facet；正确消费 `--topbar-h`，不要定义 CSS 变量。
2. **P22 Diagram space**：在上述共用体验上，diagram 的 engine facet 必须有稳定、非纯文字的可见 icon（只在 hook 通过 `FilterRailItem.icon` 提供，不改 FilterRail）；engine 段在 filter rail 中置顶；只有可证明至少两个有效 engine 时才出现；提取入口语义与 Codeset 一致；空态说明必须引导到真实 Diagram sets 实例页。
3. **P23 Document space**：在上述共用体验上，保持 document 无 engine facet；对“文档实例”的现实链接使用已有 `instanceListHref('document')` 和现有 document 路由语义，不虚构详情/API；空态和提取引导精准指向真实文档集合入口。
4. 不得新增移动端专属 UI、断点、抽屉、触摸处理、移动 load-more；现有窄屏代码若不妨碍桌面可原样保留，不能扩展。
5. 状态完整：loading/error/empty/filter-empty/partial filter counts；搜索与 facet 的 OR（同段）/AND（跨段）逻辑、排序、选择剪枝必须保持或补齐。筛选/搜索导致不可见选项时不得留下隐藏的 fusion selection。
6. 语言：新增可见文本必须六语 `paradigms.*` 同构、无硬编码/locale ternary；不要借本批修复无关既有语言缺口。

## 强制测试与报告

新页面测试必须使用真实 `ParadigmSpacePage`、SearchInput、SelectionActionBar、FilterRail 和真实 Card（仅可 mock navigation/API/peek 的必要边界），至少覆盖：

- 三个 kind 的顶行/真实实例入口/空态；
- 搜索清除、facet OR/AND、筛选后 selection 剪枝；
- selection 操作条、aria、clear、fuse href 与 storage-error 不导航；
- diagram engine icon + 首段顺序 + 单 engine 隐藏；document 不显示 engine；
- loading/error retry/filter-empty，不得用伪 0 值掩盖状态。

报告用华文逐条对应 P21/P22/P23，列源码事实、桌面取舍、现有移动行为未扩大、i18n key 清单、文件级变更、测试点、风险/回滚、白名单自检、未运行命令声明和任何实际越界。完成后停止，不要进入 T8-K。
