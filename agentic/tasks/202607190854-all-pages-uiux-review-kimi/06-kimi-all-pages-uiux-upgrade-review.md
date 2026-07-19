# Code Scalpel 前端全页面 UI/UX 升级评审（Kimi 主文档）

- **作者**：Kimi Code（模型 `kimi-code/k3`），由 Kimi 主 agent 亲自阅读当前源码撰写，未使用子代理。
- **Task ID**：`202607190854-all-pages-uiux-review-kimi`
- **评审时间**：2026-07-19（EDT）
- **评审范围**：经页面共识门冻结的 **P01—P41（41 个 route template = 38 完整 UI + 3 redirect-only）+ D1—D5 特殊 UX 表面**。冻结口径见 `prompt-01-page-consensus.md` / `prompt-02-consensus-correction.md` 的共识结论；清单不得增删或合并省略。
- **证据纪律**：所有结论以当前仓库源码、真实 route 文件、真实组件与既有 API（`src/lib/api`）为准；不依赖旧 build 输出或文档转述；不虚构后端能力——确实缺后端的点标注为 **后端请求**。
- **批次状态**：批次一 P01—P10、批次二 P11—P20、批次三 P21—P30（含 P26/P27）、批次四 P31—P41（含 P35）、批次五 **D1—D5、E1—E11 与跨页面综合章节全部完成**。至此 **P01—P41 + D1—D5 + E1—E11 评审全覆盖，无占位**。

---

## 1. 执行摘要

本次评审覆盖产品全部 **41 个 route template**（38 完整 UI + 3 redirect-only）与 **5 个特殊 UX 表面**，外加 11 条兼容导航/重写规则（E1—E11）。范围从营销首页（P01）、认证（P02/P03）、代码集工作区（P05—P12）、图集（P13/P14）、文档（P15/P16）、市场（P17）、范式体系（P19—P25）、Studio（P27）、Tack 配置台账（P28—P35）到 Tasks 监控（P36—P41）。

总体判断：

1. **信息架构与功能语义健康**，不需要推翻。镜像 IA（实例 ⇄ 范式）、统一壳复用（Studio/Space）、台账式列表（FilterRail+AssetGrid）、监控轮询预算纪律（observability 0.2 req/s 桶精确分配）都是成熟设计，升级落在**状态诚实、共享收敛、a11y 基线与移动端结构**上。
2. **最大问题族是状态不透明**：查询失败被渲染成空态或默认值（P29/P31/P33/P34/P32）、部分来源失败被 fail-soft 静默（P36/P38）、陈旧数据无标记（P37/P41）、三层异形 loading（D5）、骨架与成品不同构（D4）。根治靠 `hf/ErrorState` + `errorsBySource` 模式 + 陈旧条契约（T1 切片）。
3. **危险操作确认语言四种并存**：无确认（P04/P08/P11）、`window.confirm`（P39/P13）、行内两段（P31/studio 正确样本）、radix dialog（P20/P05）——收敛为一个 `ConfirmDialog`（dialog 档）+ 行内两段（高密度档）。
4. **深链与交接有真实断点**：`/templates*` 308 到不存在的 `/doc-templates*`（E6/E7，已按 P14 M4 注释定案改目标 `/diagram-sets`）；`/tasks/all?status=` 断链（P38）；`?assets=`/`?ids=` 撞 URL 物理上限（P24/P25，定案 selection-handoff helper 零丢失）。
5. **i18n 债务集中可清**：P10 map 全文件 hardcoded 中文（最大单笔）、Explorer 面板混入、内联 `zh ? … : …` 三元（P13/P14/P18/P34/折叠轨）、`paradigms.moduleLabel` 缺 4 语言。cards locale 已确认为全局桥接（无双轨）。
6. **a11y 基线五项**：选中态 `aria-pressed/selected`（Pill/mode tabs）、disclosure `aria-expanded/controls`（折叠轨）、错误 `role="alert"` + 一次性 focus（D2/D3/表单）、canvas 键盘等价声明（P10）、reduced-motion 全覆盖（P01/P07/P10/D4/D5）。
7. **两处护栏级违规已定案**：cards 状态壳硬编码 `dark-gold`（P10 #4 亮化）；P14 裸 `<textarea>` 编辑器与 `#1e1e2e` 暗面（纳入 `--code-bg` token 决策）。
8. **后端缺口全部登记**（13 项，B1—B13）：均可先做不依赖后端的部分；**B1（`can_manage_runtime_config` 字段）明确阻塞 P30 阶段 3**（按能力值切换读写），但阶段 1（403 诚实化）不阻塞。

实施路线为 9 个 tracer-bullet 切片（T1/T2 为 P0，T3—T7 为 P1，T8/T9 为 P2），每片含共享根修、页面切片、确定测试落点与真实用户路径验收；全覆盖映射保证 41 页 + 5 表面 + 11 规则每一项落入至少一个切片（§6.5/§6.6）。

---

## 2. 基础设计语言护栏

### 必须保留

- **亮模式基调**：白/浅中性色画布；近黑（`#16171A`/`gray-950`）只用于关键组件与主 CTA（如首页主按钮、Explorer 布局面板选中项）；蓝色 accent（`--cs-accent`/blue-600 族）。
- **克制的圆角、ring 与轻阴影**：`rounded-xl/2xl`、`ring-1 ring-gray-200/80`、`shadow-sm` 量级的现有卡片语言（P04 sessions 卡、P05 codeset 卡是正面样本）。
- **现有信息架构、module 边界、功能与数据语义**：零功能损失。所有 API 调用点（`api.projects`、`api.artifacts`、`api.graph`、`api.files` 等）保持不变。
- **首页的明暗交替节奏**：DualForm/Mission 两个近黑横幅是首页既有品牌资产，保留；它不属于"把应用改暗"。
- **已存在的良好交互资产**：P07 的阅读偏好持久化与双栏折叠轨、P09 的命令面板/快捷键/状态栏、P10 Explorer 的 URL 深链（`writeExplorerURL`）与快照、ErrorBoundary 包装。

### 可以升级

- 灰色阶统一：`gray-*`/`neutral-*`/`slate-*` 混用收敛到一套（建议向 shadcn token `muted/border/foreground` 对齐）。
- 字号/间距进入 token 或固定比例尺，替换魔法像素（P01 全部 `text-[54px]`/`px-[26px]` 类任意值）。
- icon-only 控件补可见标签或短文本（在宽度允许处），`title` 之外补 `aria-label` 与键盘可达性说明。
- loading 从"纯文本/spinner"升级为与成品布局同构的骨架（P09、P10 map）。
- 错误态统一为"图标 + 说明 + 重试"结构（新建 `src/components/hf/ErrorState.tsx` 共享组件）。
- 断点从任意值（`max-[1120px]` 等）收敛到 Tailwind 标准断点语义。

### 禁止事项

- 不得把首页整体改暗、不得把专业工具（P07—P10）降级成营销模板。
- 不得另造品牌体系（新 logo、新命名、新色板）。
- 不得删除或弱化任何现有功能入口（包括 P10 Explorer 的 15 个工具按钮对应的能力）——只能重组呈现，不能移除。
- 不得引入虚构后端能力的 UI（如"按会话单独吊销"这类当前 API 不支持的按钮）；确有需要标 **后端请求**。
- 不得做逐调用点的样式补丁堆叠；同族问题必须在共享层根治。

---

## 3. 权威覆盖矩阵（P01—P41 + D1—D5）

填写状态：`✅ 批次一完成`（P01—P10）/`✅ 批次二完成`（P11—P20）/`✅ 批次三完成`（P21—P30）/`✅ 批次四完成`（P31—P41）/`✅ 批次五完成`（D1—D5 + E1—E11 + 跨页综合）= 实施级深评已写入，全部完成无占位。

| 编号 | Route pattern | 入口文件（`src/app/` 下） | 真实渲染目标 | 类型 | 填写状态 |
|---|---|---|---|---|---|
| [P01](#p01--) | `/` | `page.tsx` | `Home`（9 个 section，`@/components/home/*`） | 完整 UI | ✅ 批次一完成 |
| [P02](#p02--login) | `/login` | `login/page.tsx` | `LoginForm` | 完整 UI | ✅ 批次一完成 |
| [P03](#p03--register) | `/register` | `register/page.tsx` | `RegisterPage` | 完整 UI | ✅ 批次一完成 |
| [P04](#p04--account) | `/account` | `(dashboard)/account/page.tsx` | `AccountPage` | 完整 UI | ✅ 批次一完成 |
| [P05](#p05--codesets) | `/codesets` | `(dashboard)/codesets/page.tsx` | `ProjectsPageContent` + `CodesetCard/Toolbar/FilterRail/NewCodesetDialog` | 完整 UI | ✅ 批次一完成 |
| [P06](#p06--codesetsnew) | `/codesets/new` | `(dashboard)/codesets/new/page.tsx` | 服务端 `redirect('/codesets?new=1')` | redirect | ✅ 批次一完成 |
| [P07](#p07--codesetsid) | `/codesets/[id]` | `(dashboard)/codesets/[id]/page.tsx` | `ProjectDetailPage` → `ProfileCardReader` / `ProfileEmptyState` / `SourceUploadCard` | 完整 UI | ✅ 批次一完成 |
| [P08](#p08--codesetsidartifactsartifactid) | `/codesets/[id]/artifacts/[artifactId]` | 同路径 `page.tsx` | `StudioArtifactDetailPage`（`../../_components`） | 完整 UI | ✅ 批次一完成 |
| [P09](#p09--codesetsidfiles) | `/codesets/[id]/files` | 同路径 `page.tsx` | `FileBrowserPage`（`FileBrowserSidebar/Viewport`、`use-file-browser-page`） | 完整 UI | ✅ 批次一完成 |
| [P10](#p10--codesetsidgraph) | `/codesets/[id]/graph` | 同路径 `page.tsx` | `GraphPage` dispatcher → `ExplorerView` / `MapLibreView` / `CardsGraphPage` | 完整 UI（3 视图） | ✅ 批次一完成 |
| [P11](#p11--codesetsidrunsrunid) | `/codesets/[id]/runs/[runId]` | 同路径 `page.tsx` | `StudioRunDetailPage` | 完整 UI | ✅ 批次二完成 |
| [P12](#p12--codesetsidspace) | `/codesets/[id]/space` | 同路径 `page.tsx` | `SpaceStudioView` | 完整 UI | ✅ 批次二完成 |
| [P13](#p13--diagram-sets) | `/diagram-sets` | `(dashboard)/diagram-sets/page.tsx` | `@/modules/diagram-sets/pages/list-page` | 完整 UI | ✅ 批次二完成 |
| [P14](#p14--diagram-setsid) | `/diagram-sets/[id]` | `(dashboard)/diagram-sets/[id]/page.tsx` | `@/modules/diagram-sets/pages/detail-page` | 完整 UI | ✅ 批次二完成 |
| [P15](#p15--doc-collections) | `/doc-collections` | `(dashboard)/doc-collections/page.tsx` | `DocCollectionsPage` | 完整 UI | ✅ 批次二完成 |
| [P16](#p16--doc-collectionsdocumentid) | `/doc-collections/[documentId]` | 同路径 `page.tsx` | `DocumentDetailPage` | 完整 UI | ✅ 批次二完成 |
| [P17](#p17--market) | `/market` | `(dashboard)/market/page.tsx` | `MarketPage` | 完整 UI | ✅ 批次二完成 |
| [P18](#p18--module-disabled) | `/module-disabled` | `(dashboard)/module-disabled/page.tsx` | `DisabledModuleNotice` | 完整 UI | ✅ 批次二完成 |
| [P19](#p19--paradigms) | `/paradigms` | `(dashboard)/paradigms/page.tsx` | `@/modules/paradigms/pages/list-page` | 完整 UI | ✅ 批次二完成 |
| [P20](#p20--paradigmsid) | `/paradigms/[id]` | `(dashboard)/paradigms/[id]/page.tsx` | `@/modules/paradigms/pages/detail-page` | 完整 UI | ✅ 批次二完成 |
| [P21](#p21--paradigmscodeset) | `/paradigms/codeset` | `(dashboard)/paradigms/codeset/page.tsx` | `ParadigmSpacePage kind="codeset"` | 完整 UI | ✅ 批次三完成 |
| [P22](#p22--paradigmsdiagram) | `/paradigms/diagram` | `(dashboard)/paradigms/diagram/page.tsx` | `ParadigmSpacePage kind="diagram"` | 完整 UI | ✅ 批次三完成 |
| [P23](#p23--paradigmsdocument) | `/paradigms/document` | `(dashboard)/paradigms/document/page.tsx` | `ParadigmSpacePage kind="document"` | 完整 UI | ✅ 批次三完成 |
| [P24](#p24--paradigmsdraft) | `/paradigms/draft` | `(dashboard)/paradigms/draft/page.tsx` | `@/modules/paradigms/pages/draft-page` | 完整 UI | ✅ 批次三完成 |
| [P25](#p25--paradigmsfuse) | `/paradigms/fuse` | `(dashboard)/paradigms/fuse/page.tsx` | `@/modules/paradigms/pages/fusion-page` | 完整 UI | ✅ 批次三完成 |
| [P26](#p26--skills) | `/skills` | `(dashboard)/skills/page.tsx` | 服务端 `redirect('/tack/skills')` | redirect | ✅ 批次三完成 |
| [P27](#p27--studio) | `/studio` | `(dashboard)/studio/page.tsx` | `StudioShell enableDeepLink` | 完整 UI | ✅ 批次三完成 |
| [P28](#p28--tack) | `/tack` | `(dashboard)/tack/page.tsx` | `TackOverview` | 完整 UI | ✅ 批次三完成 |
| [P29](#p29--tackhooks) | `/tack/hooks` | `(dashboard)/tack/hooks/page.tsx` | `HooksPage` | 完整 UI | ✅ 批次三完成 |
| [P30](#p30--tackllm) | `/tack/llm` | `(dashboard)/tack/llm/page.tsx` | LLM 运行时配置页 | 完整 UI | ✅ 批次三完成 |
| [P31](#p31--tackmemory) | `/tack/memory` | `(dashboard)/tack/memory/page.tsx` | 记忆条目管理页 | 完整 UI | ✅ 批次四完成 |
| [P32](#p32--tackmodels) | `/tack/models` | `(dashboard)/tack/models/page.tsx` | `ModelsPage` | 完整 UI | ✅ 批次四完成 |
| [P33](#p33--tackskills) | `/tack/skills` | `(dashboard)/tack/skills/page.tsx` | `SkillsPage` | 完整 UI | ✅ 批次四完成 |
| [P34](#p34--tacktools) | `/tack/tools` | `(dashboard)/tack/tools/page.tsx` | `ToolsPage` | 完整 UI | ✅ 批次四完成 |
| [P35](#p35--tackworkflows) | `/tack/workflows` | `(dashboard)/tack/workflows/page.tsx` | 客户端 `router.replace('/tack/skills?mode=strategy')` 渲染 `null` | redirect | ✅ 批次四完成 |
| [P36](#p36--tasks) | `/tasks` | `(dashboard)/tasks/page.tsx` | `TasksOverviewPage` | 完整 UI | ✅ 批次四完成 |
| [P37](#p37--tasksagent) | `/tasks/agent` | `(dashboard)/tasks/agent/page.tsx` | `TasksAgentPage` | 完整 UI | ✅ 批次四完成 |
| [P38](#p38--tasksall) | `/tasks/all` | `(dashboard)/tasks/all/page.tsx` | `AllTasksInner` | 完整 UI | ✅ 批次四完成 |
| [P39](#p39--tasksroutines) | `/tasks/routines` | `(dashboard)/tasks/routines/page.tsx` | `RoutinesPage` | 完整 UI | ✅ 批次四完成 |
| [P40](#p40--tasksroutinesid) | `/tasks/routines/[id]` | 同路径 `page.tsx` | `RoutineDetailPage` | 完整 UI | ✅ 批次四完成 |
| [P41](#p41--tasksservices) | `/tasks/services` | `(dashboard)/tasks/services/page.tsx` | 服务状态页 | 完整 UI | ✅ 批次四完成 |
| [D1](#d1--全局-404) | 全局 404 | `not-found.tsx` | `NotFound`（服务端，`common.errorBoundary` 文案） | 特殊表面 | ✅ 批次五完成 |
| [D2](#d2--全局渲染错误global-error) | 全局渲染错误 | `global-error.tsx` | `GlobalError`（自含 `html/body`，中英自判） | 特殊表面 | ✅ 批次五完成 |
| [D3](#d3--dashboard-错误边界) | Dashboard 错误边界 | `(dashboard)/error.tsx` | `DashboardError`（带 `reset` 重试） | 特殊表面 | ✅ 批次五完成 |
| [D4](#d4--codeset-详情-loading) | Codeset 详情 loading | `(dashboard)/codesets/[id]/loading.tsx` | 骨架屏（标题条+3 卡+主面板） | 特殊表面 | ✅ 批次五完成 |
| [D5](#d5--graph-loading) | Graph loading | `(dashboard)/codesets/[id]/graph/loading.tsx` | 骨架屏（工具条+左栏+画布） | 特殊表面 | ✅ 批次五完成 |

---

## 4. 逐页面章节（P01—P41）

## P01 — /

### 页面使命、用户任务与源码证据

公开营销落地页，承担"讲清产品双面性（人读 + agent 读）→ 引导进入应用"的使命。主要用户任务：30 秒内理解产品定位；跳转 `/codesets`（主 CTA）或 `/login`；切换语言。

证据链：入口 `src/app/page.tsx`（**罕见的服务端组件**，`getTranslations('home.landing')` 组装 copy）；渲染 `src/components/home/` 下 9 个 section（HeroSection→DualFormSection→WhoReadsSection→CapabilitiesSection→DiagramsSection→TackSection→PlatformOverview→MissionSection→FooterSection）；共享原语集中在 `shared.tsx`（`IconBlock`/`ScreenshotFrame`/`PlatformCard`/`ChipStack`/`HOVER_TRANSITION`/`HomeStyles`）；copy 类型在 `copy.ts`；截图资产在 `public/homepage-design/`。无数据请求、无鉴权依赖。

### 值得保留的设计语言与交互资产

- `shared.tsx` 把 pill/card/blob/截图框收拢为一组原语，全页视觉一致性有单一事实来源——这正是"同族问题在共享层根治"的正面样本。
- `max-w-[1240px]` 内容列宽 + 明暗交替的 section 节奏（白→`#16171A` 黑→白→`#F7F8F9` 灰→白→黑→白）可读性好。
- `ScreenshotFrame`（浏览器三色点 chrome + 大圆角 + 深阴影）是有效的产品感载体。
- 服务端直出，无 loading 态问题；`dangerouslySetInnerHTML` 注入全局 CSS 的水合坑已在注释中说明并规避。

### UI 问题

- **魔法像素全面失控**：`text-[54px]`、`px-[26px]`、`py-[15px]`、`gap-[7px]`、`rounded-[9px]`、`tracking-[-0.02em]` 等任意值遍布所有 section，完全游离在 Tailwind 比例尺与任何 token 之外；同义值并存（`text-[17px]`/`text-[17.5px]`/`text-[18.5px]`）。
- **断点是任意值**：`max-[1120px]`/`max-[900px]`/`max-[640px]` 三档自定义断点 + `max-[640px]:!px-[18px]` 的 `!important` 覆盖，与全站 `sm/md/lg` 体系不通用。
- **装饰 Blob 与内容竞争**：`CapabilitiesSection`/`DiagramsSection`/`TackSection` 的彩色 Blob 绝对定位在截图后方，中间断点（900—1120px）下会与截图边缘相切产生脏边。
- **色彩体系与产品内不一致**：首页用 `#FFD23F` 黄 + `#22B8FF` 青 + 6 色 section accent（`#3B82F6/#10B981/#8B5CF6/#F43F5E/#14B8A6/#EC4899`），而应用内是蓝 accent + 中性灰。作为营销页可保留个性，但 IconBlock 的 6 色应声明为"首页专属 token"，不要回流进应用。
- **字体加载方式原始**：`HOME_GLOBAL_CSS` 里 `@import` Google Fonts（Space Grotesk/Noto Sans SC/JetBrains Mono），注入位置在 `<main>` 内的 `<style>`——阻塞渲染、无 `font-display` 之外的子集控制、与应用内 `tailwind.config.js` 的 `fontFamily.sans`（Source Sans Pro）形成第三套字体。
- 页脚小字 `#9AA0A8`（约 3.4:1）在 13.5px 下对比度不足。
- 长页面（9 section）无返回顶部、无当前 section 指示。

### UX 问题

- **导航锚点失信**：头部 7 个 NavLink 中 Articles/Monitor/Market/Studio 四项全部指向 `#platform`，Code 指 `#capabilities`——用户点不同菜单落到同一位置，发现性为负。定案：收敛为 4 个真实唯一锚点（`Code → #capabilities`、`Diagrams → #diagrams`、`Tack → #tack`、`Platform → #platform`），删除四个重复入口；页脚 `FooterColumn` 的 human/agent 两组链接也同步只指真实锚点（当前全部指向 `#capabilities`）。
- **双 CTA 同址**：Hero 的 `cta1` 与 `cta2` 都指向 `/codesets`，次 CTA 没有承担"了解更多"的分流职责；Mission 区再次出现两个 `/codesets` CTA。未登录用户点 `/codesets` 会被 dashboard 布局的 auth guard 弹回 `/login?redirect=/codesets`（`(dashboard)/layout.tsx` 中 `router.push('/login')`），路径正确但多一次跳转。
- `navDocs` 外链 GitHub backend README——对前端产品用户是错误的目的地预期。
- 文案层级：h1 两行 + 18.5px 副文案信息密度合理；但 `WhoReadsSection` 与 `CapabilitiesSection` 语义重叠（都在讲"人能做什么"），首屏后第 2—3 屏有冗余感。
- 无 offline/慢网专项态（服务端页面，可接受）；字体加载失败时 `FONT_DISPLAY` 无 system fallback 之外的度量兼容（标题换行点 `whitespace-nowrap` 在 fallback 字体下可能溢出）。

### 桌面与移动端升级蓝图

桌面（≥1024）：保持现有两栏 Hero + 交替 section 骨架；只做 token 化与锚点修正。移动端（<768）：Hero 已单列（`max-[900px]:grid-cols-1`），需补：插图 `aspectRatio 1.16/1` 在 375px 下偏高，建议移动端限制 `max-h-[320px]`；头部 nav 已横向滚动（`max-[1120px]:overflow-x-auto`），应加左右渐隐边提示可滚；CTA 组 `gap-[22px]` 在 320px 下会挤，改 `flex-col items-stretch`。

```
桌面 Hero:                          移动端 Hero:
┌───────────────┬─────────────┐    ┌───────────────────┐
│ badge         │             │    │ badge             │
│ H1 两行        │ illustration│    │ H1 两行            │
│ sub + 双 CTA   │  (blob+svg) │    │ sub               │
└───────────────┴─────────────┘    │ [主CTA 全宽]       │
                                   │ [次CTA 全宽]       │
                                   │ illustration ≤320h │
                                   └───────────────────┘
```

### a11y

- `@keyframes csFloat/csFloat2` 无限动画与 `html{scroll-behavior:smooth}` 均无 `prefers-reduced-motion` 兜底——必须加（`@media (prefers-reduced-motion: reduce)` 内停掉动画、关 smooth scroll）。
- 锚点跳转无 `:target` focus 管理；`#top` 等目标 section 无 `tabIndex={-1}`，键盘用户跳转后焦点丢失。
- NavLink 用 `<a>`（页内锚点）可接受，但 4 个同 href 项对屏幕阅读器是噪音。
- 对比度：正文 `#5B6169`（≈5.9:1）合格；页脚 `#9AA0A8` 13.5px（≈3.4:1）不合格，需升至 `#6B7280` 级。

### 可感知性能

- 服务端直出 + 静态 copy，LCP 风险点只在 Google Fonts `@import` 与截图 `<img>`。截图未声明宽高比外框占位（`ScreenshotFrame` 内 `img` 无 `width/height` 属性），有 CLS 风险。
- 建议：字体改 `next/font/google`（构建期自托管、自动 `font-display: swap`）；截图一律 `next/image` 并填真实宽高。
- 无限 CSS 动画只耗 GPU 合成层，但 4 个 Blob 同屏时建议 `content-visibility: auto` 给屏外 section。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/components/home/shared.tsx` | 新增 `homeTokens` 常量（`H2_SIZE/SECTION_PY/CONTENT_W/GUTTER` 等），全 section 改引用；任意 px 值收敛进 4—6 档 | 根治魔法像素，单点可调 | 无；纯前端 |
| 2 | `shared.tsx` `HOME_GLOBAL_CSS` | 加 `@media (prefers-reduced-motion: reduce)`：停 `csFloat/csFloat2`、`html{scroll-behavior:auto}` | a11y 合规硬缺口 | 无 |
| 3 | `shared.tsx` + `src/app/layout.tsx` | 字体 `@import` 迁移到 `next/font/google`（root layout 注册 CSS 变量），`FONT_DISPLAY/FONT_BODY` 改读变量 | 去阻塞加载、去第三套字体游离 | CSP 已确认放行：由 `src/middleware.ts` `buildCSP()` 下发（已从 next.config.js 迁入），`font-src 'self' data: https://fonts.gstatic.com`（`middleware.ts:36`），`next/font` 自托管字体同源即合规 |
| 4 | `HeroSection.tsx` + `FooterSection.tsx` | nav 锚点收敛为 4 个真实唯一锚点：`Code → #capabilities`、`Diagrams → #diagrams`、`Tack → #tack`、`Platform → #platform`（删除 Articles/Monitor/Market/Studio 四个重复落 `#platform` 的入口）；页脚产品链接同步只指真实锚点；各 section 根加 `id`+`tabIndex={-1}` 支持焦点管理 | 修导航失信 | 无 |
| 5 | `HeroSection.tsx` | 次 CTA `cta2` 固定锚 `#capabilities`（保留主 CTA `/codesets`）；移除指向 backend README 的 `navDocs` 链接（当前无产品文档路由，不伪造替代 URL；内容请求登记，不阻塞实施） | 双 CTA 分流；无假链接 | 文案走 `messages/*.json`，零功能损失 |
| 6 | `ScreenshotFrame`（`shared.tsx`） | `img` 一律换 `next/image` 并填真实宽高（两档资产：`1440×1000`（diagram/market/monitor/skills/studio）与 `2934×1708`（graph）/`2934×1726`（profile），按文件逐一对应）；Blob 容器加 `overflow-hidden` 护边 | 消 CLS、消拉伸、消脏边 | 资产尺寸已盘点（本文件 P01 风险节） |
| 7 | `FooterSection.tsx` | 小字色 `#9AA0A8`→`gray-500` 级；版权行 `flex-col` 断点从 `max-[640px]` 对齐标准 `sm` | 对比度达标；断点统一 | 随 #1 一起做 |
| 8 | `src/app/page.tsx` | `<main>` 不动；各 section 根加 `id`+`tabIndex={-1}` 支持焦点管理 | 锚点 a11y | 随 #4 |

### 可量测验收标准

1. 桌面 1440/1280/1024 三档宽度下无水平滚动条，Hero 插图不与文字重叠。
2. 移动 375/414 下 Hero CTA 纵向全宽堆叠，插图高度 ≤320px，nav 横向滚动有渐隐提示。
3. 开启 `prefers-reduced-motion` 后：Blob 静止、锚点跳转瞬时完成（无平滑滚动）。
4. 头部 4 个 nav 项各自指向唯一 section id（`#capabilities`/`#diagrams`/`#tack`/`#platform`）；键盘 Tab 可达，激活后焦点落在目标 section（`document.activeElement` 为 section 根）。
5. Lighthouse（本地构建）：CLS < 0.05；字体请求为同源 `next/font`；无 hydration 报错（console 干净）。
6. 页脚小字对比度 ≥4.5:1（axe DevTools 扫描 0 项 color-contrast 违规）。

### 优先级、工作量、风险与顺序

- 优先级：P2（营销面，不阻塞核心工作流，但 a11y 项 #2/#4 是合规缺口，提到 P1）。
- 工作量：M（1—1.5 天，集中在 shared.tsx token 化 + 逐 section 替换）。
- 风险：截图资产已盘点为两档宽高比——`1440×1000`（diagram/market/monitor/skills/studio）与 `2934×1708/1726`（graph/profile），`width/height` 需按资产分档填写，不可一刀切；回归面仅首页，e2e `nav-alignment.spec.ts` 已覆盖锚点，需同步更新断言。
- 顺序：#2（reduced-motion）→ #1（token）→ #4/#5（锚点/CTA）→ #3（字体）→ #6/#7/#8。

## P02 — /login

### 页面使命、用户任务与源码证据

认证入口。任务：邮箱+密码登录；失败后理解原因；跳注册；登录后回到 `redirect` 目标（默认 `/codesets`）。

证据链：`src/app/login/page.tsx`（client）——`LoginForm` 内 `useAuthStore().login`；`safeRedirect(searchParams.get('redirect'))` 防开放重定向/反射 XSS（task 202607120521 的 R3 修复，注释在案）；成功后 `window.location.href = redirect` 整页跳转；外层 `TopNavbar` + `Suspense` + `<Cody />`；样式依赖全局类 `.cs-auth-bg`/`.form-input`/`.btn-primary`。

### 值得保留的设计语言与交互资产

- 品牌图标骑跨卡片上缘的构图（`-translate-y-1/2`）有记忆点；卡片 `rounded-2xl border shadow-sm` 符合亮模式护栏。
- `safeRedirect` 白名单、正确的 `autoComplete="email"/"current-password"`、`required` 原生校验、submit 中禁用按钮——安全与表单语义底子好。
- 错误框红系配色克制。

### UI 问题

- 标题 `text-4xl font-bold` 对一张 448px（`max-w-md`）登录卡过重，与副标题 `mt-1` 的间距被标题行高压扁，视觉头重脚轻。
- `.form-input`/`.btn-primary` 是全局 CSS 类（已确认定义于 `src/app/globals.css:490`/`:522`，`.cs-select` 在 `:526`），与 shadcn token（`border-input`、`ring-ring`）双轨并存——改主题时要改两处，是 P03/P05 同族问题的源头之一。
- 品牌 `<img>` 有 `eslint-disable @next/next/no-img-element`——未用 `next/image`，无尺寸声明（`h-16 w-16` 靠 class）。
- 错误框只在 `error` 非空时渲染，出现/消失造成卡片高度跳动（无 min-height 占位）。
- `dark:` 变体写了全套（`dark:bg-gray-900` 等）——已读源码确认这些类**是活的**：根 `src/app/layout.tsx:30—43` 读 `cs_theme` cookie 并在 `<html>` 上挂 `dark` class，登录页在根布局之下、随全站主题切换。真实缺口是：认证页自身没有主题切换入口（主题只能在进入应用后改），且暗色下认证卡的视觉未经过打磨验证（ hover/边框在暗背景上的层次未定义）——是"生效但未打磨"，不是死样式。

### UX 问题

- `Suspense fallback` 是空 `div.cs-auth-bg`——`useSearchParams` 解析期间整卡白屏闪烁（慢网/低端机可见）。
- 无邮箱自动聚焦；无可见的"登录中"骨架——只有按钮文案变 `submitting`，慢 API 下用户可能重复点击（按钮已 disabled，好，但无 spinner）。
- 无"忘记密码"入口——当前 API/页面均无此能力，如产品需要属 **后端请求**（reset 流程），本评审只在信息架构上预留位置，不画假按钮。
- `<Cody />` 挂在登录页：已读源码确认未登录时 Cody **仍渲染**浮窗，仅历史/会话加载被 `authed` 门控（`src/components/cody/Cody.tsx:51,104,146`）——匿名用户看到一个功能残缺的聊天入口。**定案：保留现状不改动挂载**，用认证回归测试钉住该行为（实施表 #6），不在本次升级中顺带移除既有功能。
- 登录成功整页跳转（`window.location.href`）会重建整个 SPA——可接受（刷新 token cookie 语义简单），但应在按钮上保留 `aria-busy` 过渡。

### 桌面与移动端升级蓝图

桌面：卡片列居中不变；标题降档、错误框占位化。移动端（<640）：`px-4 py-12` 已合理；品牌图标 `h-16` 在小屏减半为 `h-12`；卡片 `px-8`→`px-5`。无需结构改动。

```
桌面/移动同构:
┌────────────────────────────┐
│        (brand icon)        │
│ ┌────────────────────────┐ │
│ │ H3 标题 (非 4xl)        │ │
│ │ subtitle               │ │
│ │ ┌ error 占位区(aria-) ┐ │ │
│ │ email    [label+input] │ │
│ │ password [label+input] │ │
│ │ [主按钮 全宽 + spinner]│ │
│ │ noAccount → /register  │ │
│ └────────────────────────┘ │
└────────────────────────────┘
```

### a11y

- 错误框需 `role="alert"`——当前渲染时机晚于提交，屏幕阅读器不主动播报。
- 邮箱 `autoFocus` + 表单 `noValidate={false}` 保持原生校验；提交中按钮补 `aria-busy`。
- `label htmlFor` 已正确；focus ring 依赖 `.form-input` 全局定义，需在 token 化时确认 `:focus-visible` 环存在且 ≥2px。
- 品牌 img `alt="Code Scalpel"` 在表单语境属装饰，改 `alt=""` + `aria-hidden`。

### 可感知性能

- Suspense fallback 换成与卡片同形的骨架（灰块标题+两输入+按钮），消白屏闪烁。
- `useAuthStore` 持久化 hydration 期间 `isLoading` 为 false——无竞态；登录 API 单一请求，无可预取项。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | 新建 `src/components/auth/AuthCard.tsx` | 抽取"品牌图标+卡片+标题/副标题+错误占位+底部链接"壳，login/register 共用 | P02/P03 同构率 >80%，共享层根治 | 无 |
| 2 | `login/page.tsx` | 错误框 `role="alert"` + 固定占位（`min-h`）；标题 `text-4xl`→`text-2xl`；邮箱 `autoFocus`；按钮 `isLoading` 时内置 spinner | 公告可及；密度合理；防重击 | #1 |
| 3 | `login/page.tsx` | `Suspense fallback` 改卡片同形骨架 | 消白屏 | #1 |
| 4 | `src/app/globals.css`（`.form-input`/`.btn-primary`/`.cs-select` 定义处，475—533 行）+ login/register | 把两类的视觉并入 shadcn token（`border-input focus-visible:ring-ring/50` 等），保留类名作兼容别名 | 双轨并一轨，主题单点可控 | 无（定义位置已定位） |
| 5 | `login/page.tsx` + `register/page.tsx` | `<img>`→`next/image`（`width={64} height={64}`），`alt=""` | 去 eslint-disable；消 CLS | 无 |
| 6 | `login/page.tsx`、`register/page.tsx` | 匿名态保留现有 `<Cody />`（不改变其挂载与行为，不放菜单项）；补认证页回归测试覆盖 Cody 存在性 | 既有行为零损失；行为有测试钉住 | `src/__tests__/auth-pages.test.tsx`（新建） |
| 7 | `messages/en.json` / `zh.json` | 副标题/错误文案统一走现有 `login.*` key，不新增硬编码 | i18n 纪律 | 无 |

### 可量测验收标准

1. 桌面 1280：卡片水平垂直居中，标题层级 ≤`text-2xl`，错误出现/消失不引起 >4px 布局跳动。
2. 移动 375：品牌图标不遮挡标题，输入框可点区域 ≥44px 高。
3. 提交错误密码后，屏幕阅读器（NVDA/VoiceOver）播报错误文本（`role="alert"` 生效）。
4. 键盘-only：Tab 顺序 图标(跳过)→email→password→提交→注册链接；全程可见 focus 环。
5. 慢网（Fast 3G 节流）：`useSearchParams` 解析期间显示骨架卡而非白屏；登录请求中按钮禁用且显示 spinner。
6. Console：无 hydration 警告；无 `img` 相关 eslint-disable 残留；`?redirect=javascript:...` 与 `?redirect=https://evil` 均回落到 `/codesets`（safeRedirect 回归）。

### 优先级、工作量、风险与顺序

- 优先级：P1（认证门面 + a11y 播报缺口）。
- 工作量：S—M（AuthCard 抽取 + 两页接入，约 0.5—1 天；#4 依赖全局类盘点，+0.5 天）。
- 风险：`window.location.href` 跳转语义不能动；safeRedirect 不能动（安全修复在案）；回归面集中在 e2e `golden-path.spec.ts` 的登录段。
- 顺序：#1→#2/#3→#5→#4→#6→#7。

## P03 — /register

### 页面使命、用户任务与源码证据

新账号注册。任务：填 display name/email/密码×2；理解校验规则；注册成功进入 `/codesets`；已有账号跳 `/login`。

证据链：`src/app/register/page.tsx`（151 行，client）——`useAuthStore().register(email, password, displayName)`；三条客户端校验在 `handleSubmit` 开头按固定顺序短路：displayName `<2` → 两次密码不一致 → 密码 `<8`，命中即 `setError` 并 return（源码 23—34 行）；成功后 `window.location.href = '/codesets'` 整页跳转；页面结构为 `TopNavbar` + `cs-auth-bg` 居中卡（`max-w-md`，品牌 `<img>` 骑跨卡顶 `-translate-y-1/2`）+ 全局类 `.form-input`/`.btn-primary` + `<Cody />`。

### 值得保留的设计语言与交互资产

- 卡片构图（`rounded-2xl border shadow-sm` + 骑顶品牌图标）与登录页形成一致的认证族视觉——用户在两页间跳转无环境切换感。
- 校验全部本地完成，不消耗网络往返；`autoComplete="name"/"email"/"new-password"` 语义正确，密码管理器可正常识别。
- 失败时不清空任何已填字段（`error` 之外的状态都保留），重试成本低。
- 错误文案三态（fallback/mismatch/length）已走 i18n key，非硬编码。

### UI 问题

- **校验顺序与反馈粒度错位**：按源码顺序，"两次密码不一致"先于"密码长度"检查——用户输入 5 位短密码且确认不一致时，只会看到 mismatch，改到一致后又撞上 length，一个本可一次说清的问题拆成两次提交往返。
- **四个字段无差别平铺**：`flex flex-col gap-4` 单列到底，displayName（低约束）与 password（强约束）视觉上完全同权；密码规则仅以 placeholder 呈现，focus 输入后即消失，规则可见性依赖短期记忆。
- 标题 `text-4xl font-bold` 在 448px（`max-w-md`）卡内过重，挤压副标题与首个字段的间距节奏（`mt-1`/`mt-8` 断档）。
- 品牌 `<img>` 无 `width/height` 属性且带 `eslint-disable @next/next/no-img-element`，加载前有 64px 高度的布局位移风险。
- 错误框按 `error &&` 条件渲染，出现/消失造成卡片高度跳动，无占位或过渡。
- 全套 `dark:` 变体（`dark:bg-gray-900` 等）——已确认是活的（根 `src/app/layout.tsx:30—43` 按 `cs_theme` cookie 在 `<html>` 挂 `dark` class，注册页随之变暗），但暗色下表单的 hover/边框层次未打磨，且认证页没有主题切换入口（用户只能带着应用内设好的主题进来）。
- 底部"已有账号→登录"链接 `text-blue-600` 是全页唯一的蓝色元素，与主按钮的近黑（`.btn-primary`）没有视觉层级呼应。

### UX 问题

- **三条校验全部押后到 submit**，且合并为一条笼统 `error`：用户无法知道是哪个字段出错；两次密码不一致要填完全部四个字段、点击提交后才暴露。这是注册页最核心的错误预防缺口。
- 无密码确认匹配的即时状态：用户输完确认框后没有任何"一致/不一致"的当前态指示。
- 提交中只有按钮文案切换（`submitting`），无 spinner、无 `aria-busy`；慢网下用户无法区分"卡死"与"处理中"（按钮已 disabled，重复提交被防住，这是好的一面）。
- 注册成功即 `window.location.href` 整页跳转，无"创建中→进入工作区"的过渡反馈；新用户落地 `/codesets` 时空列表，无新手引导衔接（属跨页信息流问题，此处仅登记）。
- `<Cody />` 挂在注册页：未登录态出现聊天浮窗。**定案：保留现状不改动挂载**，以认证回归测试钉住（P02 实施表 #6 同批），不在本次升级中顺带移除既有功能。
- 无邮箱占用检查的前置提示：邮箱已注册的错误要等后端 409 返回才知道（API 语义如此，前端能做的是把该错误锚定到 email 字段而非笼统展示）。

### 桌面与移动端升级蓝图

桌面（≥sm）：卡片壳不变；表单改为两区——"账号信息"（displayName + email，`sm:grid-cols-2` 双列）与"密码设置"（password + confirm 单列两行 + 常驻规则说明行）。移动（<sm）：保持单列，品牌图标 `h-16`→`h-12`，卡片 `px-8`→`px-5`。

```
桌面 ≥sm:                            移动 <sm:
┌──────────────────────────────┐    ┌────────────────────┐
│ H2 标题 + subtitle           │    │ H2 标题 + subtitle │
│ [error 占位区 role=alert]    │    │ [error 占位区]      │
│ displayName ─┬─ email        │    │ displayName        │
│ password     │  (双列)        │    │ email              │
│ 规则说明行 (常驻 text-xs)     │    │ password + 规则行   │
│ confirm [✓一致/✗不一致]      │    │ confirm [✓/✗]      │
│ [创建账号 全宽 + spinner]    │    │ [创建账号 全宽]     │
│ 已有账号 → /login            │    │ 已有账号 → /login   │
└──────────────────────────────┘    └────────────────────┘
```

### a11y

- 字段级错误：出错 input 标 `aria-invalid="true"`，`aria-describedby` 指到该字段的错误文本节点；汇总错误框 `role="alert"`（提交时整体播报）。
- 密码规则说明行用 `aria-describedby` 挂到 password 输入框——规则在输入前后都对读屏可达，不依赖 placeholder（placeholder 本就不应作为唯一提示手段）。
- 确认匹配状态必须"图标+文本"双编码（`Check`/`X` + "一致/不一致"），容器 `aria-live="polite"`，避免只靠颜色。
- `autofocus` 放 displayName（首字段）；全表单保持原生 `required` 与 label `htmlFor` 关联（现状已具备，不能因改造丢失）。
- 品牌图改为装饰：`alt=""` + `aria-hidden`（"Code Scalpel" 已由标题文本表达）。

### 可感知性能

- 本页无数据请求，唯一异步是 register mutation；感知优化点只有两处：提交中状态（spinner + `aria-busy`）与错误框的占位化（消除布局跳动）。
- 与登录页共享的卡片骨架/样式应按一个 `AuthCard` 组件收敛，避免两页各自漂移（该共享件的论证由 P02 发起，本页是它的第二个使用方；两页任何一侧先落地都可）。
- 保留 Cody 挂载（P02 #6 定案），其组件树 chunk 为既有成本，不在本页优化范围。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/register/page.tsx` | 接入 `AuthCard` 共享壳（P02 实施表 #1 新建于 `src/components/auth/AuthCard.tsx`）：品牌图标（`next/image` 64×64）、标题/副标题、错误占位区、底部链接槽 | 注册页卡片结构与登录页同构，壳层收敛后标题降档（`text-4xl`→`text-2xl`）、错误占位、图标尺寸声明一并解决 | P02 #1 |
| 2 | `src/app/register/page.tsx` | 校验改字段级：displayName/password/confirm 各自 `onBlur` 校验 + `aria-invalid`/`aria-describedby`；submit 保留完整终检（顺序调整为 length 先于 mismatch，一次报全可报之错）；汇总框 `role="alert"` | 把错误预防从提交后提前到填写中；消除"改完 A 错撞 B 错"的往返 | `messages/*.json` 扩展 `register.error.*` |
| 3 | `src/app/register/page.tsx` | 密码规则改常驻说明行（`text-xs`，`aria-describedby` 挂载），placeholder 仅作格式示例 | 规则可见性不依赖记忆，读屏可达 | 无 |
| 4 | `src/app/register/page.tsx` | 确认密码匹配状态：blur/change 即算，图标+文本双编码 + `aria-live="polite"` | 提交前暴露不一致，防整表返工 | 无 |
| 5 | `src/app/register/page.tsx` | ≥sm 断点表单分区：displayName/email 双列（`sm:grid sm:grid-cols-2 gap-4`），密码区单列 + 说明行 | 缩短纵向滚动；字段按约束强度分组 | #1 |
| 6 | `src/app/register/page.tsx`（与 `login/page.tsx` 同批） | 保留现有 `<Cody />` 挂载（P02 #6 同批认证回归测试覆盖）；把 `dark:` 变体按已生效主题（根布局 `cs_theme` → `html.dark`）打磨一遍暗色表单层次 | 既有功能零损失；暗色一致性 | P02 #6 |
| 7 | `messages/en.json`、`ja.json`、`ko.json`、`ru.json`、`zh-TW.json`、`zh.json`（六语言全量） | 新增字段级错误、规则说明、匹配状态文案 key | i18n 纪律：错误粒度提升必须文案先行 | 无 |

### 可量测验收标准

1. displayName 过短、密码过短、确认不一致三类错误分别在对应字段 blur 后即时出现，`aria-describedby` 指向可见文本；submit 终检仍兜底（绕过 JS 交互直接提交时后端/终检仍能拦截）。
2. 密码规则说明在输入前后均常驻可见；确认框匹配状态在输完确认后立即显示（文本非仅颜色）。
3. 提交中按钮显示 spinner 且 `aria-busy="true"`、保持 disabled；错误框出现/消失不引起 >4px 布局跳动。
4. 移动 375：单列、无横向滚动、所有可点控件 ≥44px；桌面 ≥768：displayName/email 双列。
5. 键盘-only 可完成全流程（Tab 序 displayName→email→password→confirm→提交→登录链接），focus 环全程可见；读屏能播报字段级错误与汇总错误。
6. 注册失败（邮箱已存在 409）显示后端 message 且已填字段不清空；成功跳转 `/codesets`。Console 无 hydration/键控警告。
7. 未登录访问 `/register` 时 Cody 保持现状挂载（`src/__tests__/auth-pages.test.tsx` 回归钉住）；暗色主题（`cs_theme=dark`）下表单边框/hover 层次与登录页一致。

### 优先级、工作量、风险与顺序

- 优先级：P1（注册是获客漏斗关键页；#2/#4 错误预防是核心缺口）。
- 工作量：S—M（0.5—1 天；#1 视 P02 AuthCard 落地顺序而定，两页合计最省）。
- 风险：字段级校验是纯增强，不得弱化 submit 终检与后端校验；`window.location.href` 成功跳转语义不动；`useAuthStore.register` 签名不动。回归面：注册手工矩阵 + 登录页联动视觉。
- 顺序：#1（与 P02 #1 同批）→#2→#3/#4→#5→#7→#6。

## P04 — /account

### 页面使命、用户任务与源码证据

个人账号中心。任务：查看自己的资料；管理登录会话（查看、刷新、全部登出）；挑选头像风格（DiceBear 7 款）。

证据链：`src/app/(dashboard)/account/page.tsx`（265 行，client）——`useAuthStore` 取 user；`api.auth.sessions()` 拉会话；`logoutAll` 走 store；头像风格存 `src/lib/avatar`（localStorage 级）；`Avatar` 组件（`src/components/Avatar`）；工具函数 `describeUserAgent`（轻量 UA 解析，注释说明 node/undici 归为 API 客户端）、`relativeSessionTime`（>7 天回落绝对时间）。

### 值得保留的设计语言与交互资产

- 会话列表的卡片解剖（设备图标 + 名称 + current 徽章 + IP + 相对/绝对时间双层）信息完整且克制。
- 会话加载骨架行（3 行脉冲）与成品行同构；`aria-pressed` 用于头像选择；`title` 悬浮显示完整 UA。
- 相对时间 >7 天回落绝对时间的细节判断，是成熟产品才有的处理。

### UI 问题

- **按钮体系双轨**：会话区的"刷新/全部登出"是手写 class 串（`inline-flex h-9 items-center gap-2 rounded-md border …`），与全站 `ui/Button`（CVA，`buttonVariants`）并存——hover/disabled/ring 行为漂移的温床。
- 页面三段（资料/会话/头像）仅靠 `mt-8` 分隔：资料段无卡片包裹，会话段有 `ring-1` 卡，头像段又是裸网格——三种容器语言混用，层级扁平。
- 头像选择网格 `grid-cols-3 sm:grid-cols-4 md:grid-cols-7` 在 md 下 7 列挤（每格含 56px 头像+标签），标签 `text-xs` 会截断。
- 选中态 `border-blue-500 ring-2 ring-blue-200` 与全站 accent 变量（`--cs-accent`）不挂勾，主题化时漏改。
- 会话卡 `divide-y` + `rounded-2xl` 在 3 行骨架时圆角内分割线对不齐（骨架行无 `first/last` 圆角处理）。

### UX 问题

- **`logoutAll` 无确认**：一键吊销全部会话（含当前设备外的所有登录），不可逆。这是本批最明确的安全 UX 缺口——定案使用共享 `ConfirmDialog`（实施表 #2）。
- 无"吊销单个会话"能力——`api.auth` 只有 `logoutAll`（当前证据），如需按会话吊销属 **后端请求**；前端不放假按钮。
- 会话刷新是手动按钮，无自动轮询——合理（低频页），但刷新中无行级禁用态之外的进度指示（仅图标 spin）。
- 头像选择即时生效（localStorage）无 undo，但成本极低可接受；选择后无 toast 确认，用户不确定是否已保存——需要轻量确认反馈。
- 空会话态（`noSessions`）只有一行灰字；用户未加载完成时整页只显示 `account.loading` 纯文本。
- 权限：页面在 dashboard auth guard 内，未登录被弹回 `/login`——行为正确。

### 桌面与移动端升级蓝图

桌面：`max-w-3xl` 居中列保留；三段统一为同构 section 卡（标题+说明+内容），资料段也入卡。移动端：会话行 `sm:grid-cols-[1fr_auto]` 已退化为单列堆叠，时间块改左对齐；头像网格 3 列保持，标签允许两行。

```
桌面:                            移动:
┌─ max-w-3xl ────────────────┐  ┌──────────────────┐
│ ┌ 资料卡 ────────────────┐ │  │ ┌ 资料卡 ──────┐ │
│ └────────────────────────┘ │  │ └──────────────┘ │
│ ┌ 会话卡 ────────────────┐ │  │ ┌ 会话卡 ──────┐ │
│ │ [刷新] [全部登出→确认] │ │  │ │ 行：图标+名称 │ │
│ │ 行×N（图标/名称/时间） │ │  │ │    时间下移   │ │
│ └────────────────────────┘ │  │ └──────────────┘ │
│ ┌ 头像卡（7列网格）─────┐ │  │ ┌ 头像卡 3列 ──┐ │
│ └────────────────────────┘ │  │ └──────────────┘ │
└────────────────────────────┘  └──────────────────┘
```

### a11y

- 头像网格已是 `button` + `aria-pressed`，好；需补 `aria-label`（当前可读名只有图标+短标签，可接受）。
- `logoutAll` 确认对话框需要焦点圈定（focus trap）与 ESC 关闭——已确认 `src/components/ui/dialog.tsx` 存在（radix `DialogPrimitive`，自带焦点圈定/ESC/`aria-modal`），直接以其为基础做 `ConfirmDialog`，无需新原语。
- 会话刷新按钮的 spin 图标加 `aria-hidden`，按钮文本本身表达状态。
- 对比度：`text-gray-400` 的到期时间（12px）在白色上 ≈2.8:1，不合格，需 `gray-500`。

### 可感知性能

- 会话列表短（个人会话量级），无虚拟化需求；骨架已同构。
- 头像 7 款为 SVG 生成（DiceBear），无网络图；选择即写 localStorage，零延迟——补一条 200ms 内的选中过渡即可感知"已生效"。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `account/page.tsx` | 手写按钮全部替换为 `ui/Button`（`variant="outline"` / `variant="destructive"` 风格映射） | 收编双轨按钮，行为单点可控 | 无 |
| 2 | `account/page.tsx` + 新建 `src/components/hf/ConfirmDialog.tsx` | `logoutAll` 加确认模式（说明影响面"将登出所有设备含本会话"，确认/取消；确认中 `isLoading`） | 不可逆操作防误触 | 无新原语需求：`src/components/ui/dialog.tsx`（radix）已存在，P05 NewCodesetDialog 已验证其用法 |
| 3 | `account/page.tsx` | 三段统一为 section 卡（复用 sessions 卡的 `ring-1 ring-gray-200/80 rounded-2xl` 语言），资料段入卡 | 容器语言统一 | 无 |
| 4 | `account/page.tsx` | 头像选中色接入 accent token（`border-[var(--cs-accent)] ring-[var(--cs-accent)]/30`）；网格 `md:grid-cols-7`→`lg:grid-cols-7` | 主题一致性；标签不截断 | 无 |
| 5 | `account/page.tsx` | 头像选择后轻量反馈（选中环过渡 + `sonner` toast 简短确认，项目已用 sonner） | 保存状态可感知 | 无 |
| 6 | `account/page.tsx` | 到期/上次活跃小字 `text-gray-400`→`text-gray-500`；骨架行补首尾圆角 | 对比度达标；骨架对齐 | 随 #3 |
| 7 | `account/page.tsx` | 用户未就绪态从纯文本改骨架（头像圆+两行线） | 加载感知一致 | 无 |
| 8 | （后端请求）`api.auth` | 按会话吊销（`DELETE /auth/sessions/{id}`）——当前无此 API，仅登记需求，前端不造假 | 会话管理完整度 | 后端排期后前端再加入口 |

### 可量测验收标准

1. `logoutAll` 点击后必须先出现确认 dialog；ESC/取消不触发请求；确认后才发 `logoutAll`；dialog 打开期间焦点不逃逸（Tab 循环在 dialog 内）。
2. 全部按钮来自 `ui/Button`，文件内不再出现手写 `inline-flex h-9 …` 按钮 class 串。
3. 三段容器为同构卡片；桌面 1280 与移动 375 下无布局断裂；头像标签在 768px 不截断（7 列仅在 ≥1024 出现）。
4. 头像选择 200ms 内出现选中环，且有 toast/状态确认；`aria-pressed` 状态同步。
5. axe 扫描：小字对比度 0 违规；dialog 有可访问名（`aria-labelledby`）。
6. 会话加载骨架与成品行高一致（切换无跳动）；刷新中图标旋转且按钮禁用。

### 优先级、工作量、风险与顺序

- 优先级：P1（#2 确认模式是安全 UX 硬缺口；其余 P2）。
- 工作量：S—M（0.5—1 天，其中新建 `src/components/hf/ConfirmDialog.tsx` 约半日——基于既有 radix `ui/dialog.tsx` 封装确认/取消双按钮模式，P08 #2 等后续页面直接复用，成本被摊薄）。
- 风险：dialog 焦点管理是主要技术点；`logoutAll` 流程不能改动 API 语义；回归面为账号页手工测试 + auth store 单测（`src/__tests__` 若有覆盖）。
- 顺序：#1→#2→#3/#6→#4/#5→#7；#8 仅登记。

## P05 — /codesets

### 页面使命、用户任务与源码证据

代码集（项目）总库——登录后的默认落点。任务：浏览/搜索/筛选/排序项目；新建项目（弹窗）；进入项目详情；圈选多个项目提取范式（→ `/paradigms/draft`）。

证据链：入口 `src/app/(dashboard)/codesets/page.tsx`（`ProjectsPageContent` + Suspense）；数据 `api.projects.listAll({page_size:100})`，`shouldPollCodesetsList` 控制分析中轮询；子组件 `_components/`：`codeset-card.tsx`（`CodesetCard`）、`codeset-toolbar.tsx`（`CodesetToolbar`）、`codeset-filter-chips.tsx`、`new-codeset-dialog.tsx`、`use-codeset-filters.ts`；共享件 `hf/FilterRail`、`hf/AssetGrid`、`hf/CardSkeleton`、`hf/EmptyState`；`?new=1` 消费（P06 redirect 的落点，`router.replace` 清参）；圈选浮动条 `router.push('/paradigms/draft?assets=…')`。

### 值得保留的设计语言与交互资产

- `lg:grid-cols-12` + FilterRail（3 列 sticky）+ 内容（9 列）的骨架，loading 骨架与成品同构（骨架也分 3/9 栏）——感知质量高。
- `CodesetCard` 解剖成熟：语言图标 + mono 字项目名 + 状态点 + 两行描述截断 + meta 行 + 框架/许可/测试标签。
- 空态区分"无项目"（带创建 CTA）与"筛选无结果"（引导调筛选）两种文案，是好实践。
- `?new=1` 消费后清参防刷新复弹，P06 兼容路由的接收端逻辑闭环。

### UI 问题

- **工具栏控件三轨**：搜索框手写 class（`rounded-full shadow-inner focus:shadow-xl`——focus 时阴影骤变，跳动且与全站 `focus-visible:ring` 语言不一致）；排序用 `.cs-select` 全局类；筛选按钮用 `.btn` 全局类。三个控件三种事实来源。
- 卡片状态行 `text-[10px] text-gray-400`（≈2.9:1）对比度不达标；meta 分隔点 `text-gray-300` 装饰性可接受但状态文字是信息。
- 圈选浮动条是 inline 一长串 class 的 ad-hoc 组件（`fixed inset-x-0 bottom-5 …`），圆角/阴影/层级自成一派，且只在 selectionMode 出现——无进入/退出过渡。
- `AssetGrid` 内卡片高随描述行数浮动（无统一 min-h），网格行视觉不齐。
- FilterRail `lg:sticky top-0 max-h-[calc(100vh-7rem)]` 的 7rem 魔数与顶栏实际高度耦合，顶栏变动即错位。

### UX 问题

- **列表错误态无重试**：`error` 时只渲染一行红字（`projects.failedToLoad`），无 retry 按钮——与 P04/P08 的反馈语言不一致。
- 圈选模式发现性弱：仅工具栏一个 outline 小按钮（`setSelectionMode` 切换），无快捷键、无卡片多选提示；进入圈选后卡片整体变 `<button>`，原跳转行为被替换——无模式横幅说明"现在点卡片是选择"。
- 搜索是即时过滤（客户端），无防抖说明；`page_size:100` 不是硬上限——已读 `src/lib/api/domains/projects.ts:18—42` 确认 `listAll` 会按 `total` 自动翻页拉完全部项目（`page=1` 起循环至拿齐）。真实的超长数据问题在别处：项目量大时 `listAll` 会串行发出 N 个分页请求、且 `AssetGrid` 一次性渲染全部卡片无虚拟化/分段，首屏与滚动都会随项目数线性变重。
- 分析中项目轮询（`refetchInterval`）存在，但卡片上无"分析中"进度反馈之外的 ETA 提示（可接受，状态点已表达）。

#### 新建弹窗 NewCodesetDialog 专项（已读源码）

证据：`src/app/(dashboard)/codesets/_components/new-codeset-dialog.tsx`（195 行）——基于 `src/components/ui/dialog.tsx`（radix `DialogPrimitive`：自带焦点圈定、ESC 关闭、`aria-modal` 语义）。结构：`DialogHeader`（title+description）+ `form space-y-5`（name `ui/Input` required、description `ui/Textarea`、sourceType `AnimatedSegmentedSwitch` grid 变体二选一 zip_upload/git_url、git_url 时条件插入 URL 输入框（`type="url"` required）、language `ui/Select` 六语言、visibility 同款 switch private/public）+ `DialogFooter`（取消/创建）。提交 `api.projects.create`；成功 → `invalidate ['projects']` + 关闭 + `resetForm` + `router.push('/codesets/{id}')`；失败 → 内联错误框（`ApiError.message` 或 `newProject.errorFallback`）。

已确认的行为事实：

- **loading**：`isPending` 期间 `handleOpenChange` 拒绝关闭（注释明示防状态脱节）、取消按钮 `disabled`、`showCloseButton={false}` 隐藏右上 X、提交按钮 `isLoading` 转 spinner——创建中状态设计完整。
- **error**：仅顶部内联错误框（`border-destructive/50 bg-destructive/10`），**无 `role="alert"`**，读屏不播报。
- **校验**：仅原生 `required` 与 `type="url"`。name 无客户端格式校验——纯空格名可通过 `required`，把本地可拦截的错误推给一次网络往返；git URL 无协议白名单提示（依赖后端）。
- **焦点**：radix 打开时焦点落到弹窗内首个可聚焦元素（当前 DOM 第一个是关闭 X，不是 name 输入框）；`?new=1` 自动打开路径同样走 radix 焦点管理（即 P06 验收 #4 的实测对象）。
- **移动端**：`DialogContent` 基础类 `fixed … w-full max-w-lg`（本弹窗 `sm:max-w-[520px]`），<sm 全宽居中、`sm:rounded-lg` 之前为直角——与卡片族圆角语言不连续（属 `ui/dialog` 全局表现，不单改本弹窗）；表单单列、两个 switch `grid w-full` 两列自适应，无溢出风险。
- **success 衔接**：push 到 `/codesets/[id]`（P07）后 ZIP 项目呈现 SourceUploadCard，"创建→上传"动线与默认 zip_upload 选项一致，但无 toast 明示"项目已创建，下一步上传源码"。

弹窗特有缺口（并入下方实施表 #8—#10）：错误框缺 `role="alert"`；name 空白可过客户端校验；git URL 条件输入只有 `aria-label`+placeholder 无可视 label、插入时无过渡且焦点不自动进入；成功跳转无下一步引导。

### 桌面与移动端升级蓝图

桌面：现有 12 栏骨架不变；工具栏控件统一到 `ui/` 体系。移动（<lg）：FilterRail 收进 `filtersOpen` 折叠面板（已存在），搜索框全宽；圈选浮动条改底部全宽安全区条（`inset-x-3 bottom-3`，配 `env(safe-area-inset-bottom)`）。

```
桌面 ≥lg:                       移动 <lg:
┌────────┬───────────────────┐  ┌──────────────────────┐
│ Filter │ Toolbar(搜/排/建) │  │ Toolbar(搜全宽/筛选钮)│
│ Rail   │ chips             │  │ [筛选面板 可展开]      │
│ (粘性) │ ┌───┬───┬───┐    │  │ ┌─────┐              │
│        │ │卡 │卡 │卡 │    │  │ │ 卡  │ 单列          │
│        │ └───┴───┴───┘    │  │ └─────┘              │
└────────┴───────────────────┘  │ [圈选条 底部全宽]     │
                                └──────────────────────┘
```

### a11y

- 圈选模式卡片是 `button[aria-pressed]`，好；但模式切换本身需要 `aria-live` 通告（"已进入多选模式"）。
- 搜索框缺显式 `label`（仅 placeholder）——固定补 `aria-label`（`hf/SearchInput` 自带）。
- 排序 `<select>` 有 `<label>` 包裹，好；浮动条焦点顺序在 DOM 末位，键盘用户进入圈选后焦点应移到浮动条。
- 状态点+文字的 10px 组合对比度不足——状态文字固定升至 `text-xs text-gray-600`（实施表 #3）。

### 可感知性能

- 骨架已同构；`staleTime` 默认 60s + 分析中轮询合理。
- 列表数据由 `listAll` 自动翻页完整拉取（`domains/projects.ts:18—42`），但项目量增长意味着分页请求数与卡片 DOM 全量同步增长——感知瓶颈在渲染侧而非数据侧，由实施表 #5 的分段渲染解决（数据语义不变）。
- 路由级预取：`CodesetCard` 是 `Link`——在 `onMouseEnter` 与 `onFocus` 时 `queryClient.prefetchQuery(api.projects.get)`，进入详情秒开（已纳入实施项 #7）。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `codeset-toolbar.tsx` | 搜索/排序/筛选三控件收编：搜索固定用 `hf/SearchInput`（新建共享件，带 `aria-label`），排序 select 走 token 化 class（替 `.cs-select`），筛选按钮用 `ui/Button variant="outline"`；focus 改 `focus-visible:ring-2` 统一语言 | 控件三轨并一轨 | 全局类定义位置已确认（`.cs-select` 与 `.btn` 在 `src/app/globals.css:526`/`:518`） |
| 2 | `codesets/page.tsx` | 错误态用已定案的 `src/components/hf/ErrorState.tsx`（§6.3/T1 canonical）：图标+说明+`重试`按钮（`refetch()`） | 错误可恢复 | `hf/ErrorState`（T1 首用件） |
| 3 | `codeset-card.tsx` | 状态行 `text-[10px] text-gray-400`→`text-xs text-gray-600`；卡片统一 `min-h` 使网格行对齐 | 对比度达标；网格整齐 | 无 |
| 4 | `codesets/page.tsx` + `codeset-card.tsx` | 圈选模式加模式横幅（"多选模式：点击卡片选择，再次点击取消"，`aria-live` 通告）+ 浮动条抽成 `SelectionActionBar` 共享件（含过渡、`role="region" aria-label`） | 模式可发现、可理解 | 与 P15（doc-collections 有同款浮动条）共用——跨页共享件 |
| 5 | `codesets/page.tsx` | 超长数据策略修正：已确认 `listAll` 自动翻页拉全量（`domains/projects.ts:18—42`），无需加分页 UI；定为渲染侧分批——项目数 >60 时 `AssetGrid` 按 60 条一批 + "显示更多"按钮（与 P15 `loadMore` 同一交互语言），避免一次性挂载全部卡片 | 大项目量下首屏与滚动性能 | 无（数据语义不变，纯渲染策略） |
| 6 | `codesets/page.tsx` | FilterRail sticky 偏移 `calc(100vh-7rem)` 改为 CSS 变量（`--topbar-h`）驱动 | 去魔数耦合 | 顶栏高度 token 化（跨页） |
| 7 | `codeset-card.tsx` | `onMouseEnter` 与 `onFocus` 预取 `api.projects.get(project.id)`（React Query `prefetchQuery`） | 详情页秒开感知；键盘用户同享 | 无 |
| 8 | `src/app/(dashboard)/codesets/_components/new-codeset-dialog.tsx` | 错误框加 `role="alert"`；name 输入框 `autoFocus`（使 radix 首焦点落在首字段而非关闭 X）；git URL 条件输入补可视 label 并在出现时自动聚焦 | 失败可播报；焦点行为与 `?new=1` 自动打开路径（P06 验收 #4）闭环 | 无（radix 焦点管理已在） |
| 9 | `src/app/(dashboard)/codesets/_components/new-codeset-dialog.tsx` | name 客户端校验：`trim()` 非空 + 超长提示，submit 前拦截；git URL 输入补协议提示文案（`https://` 开头说明） | 本地可拦截的错误不走网络往返 | `messages/*.json` 扩 `newProject.*` |
| 10 | `src/app/(dashboard)/codesets/_components/new-codeset-dialog.tsx` | 创建成功后 toast（sonner："已创建，上传源码开始分析"）再 `router.push` 详情页 | 新手动线衔接 P07 SourceUploadCard | 无 |

### 可量测验收标准

1. 工具栏三控件不再引用 `.cs-select`/`.btn` 全局类；focus 环全栏一致（`ring-2`）。
2. 列表 API 失败时出现带"重试"按钮的错误块，点击重新发起请求并成功渲染。
3. 状态文字对比度 ≥4.5:1（axe 0 违规）；卡片网格同行等高。
4. 进入圈选模式有可见横幅 + 读屏通告；浮动条键盘可达（Tab 序合理，ESC 退出圈选）。
5. 移动 375：搜索框全宽、筛选面板可展开收起、圈选条不遮挡内容（safe-area 适配）。
6. 项目数 >60 时列表渲染分段生效（首屏卡片数受控，滚动到底部可及全部项目）；数据完整性由 `listAll` 自动翻页保证，无静默截断。
7. hover 卡片后进入详情，首屏数据已命中缓存（React Query DevTools 可见 `project` query 预取）。
8. 新建弹窗：提交失败时错误框被读屏播报（`role="alert"`）；打开弹窗（含 `?new=1` 自动打开）时 `document.activeElement` 落在 name 输入框；纯空格 name 无法通过提交。
9. 新建弹窗移动 375：全宽居中无溢出、两个分段开关两列不折行；创建成功后出现 toast 并跳转详情页。

### 优先级、工作量、风险与顺序

- 优先级：P1（登录后第一屏，流量最大；#2/#4 是反馈缺口）。
- 工作量：M（1—1.5 天，含 SelectionActionBar 共享件）。
- 风险：`?new=1` 消费逻辑（P06 联动）不能破坏；轮询条件 `shouldPollCodesetsList` 不动；圈选浮动条参数编码（`encodeURIComponent(JSON)`）不动。回归面：e2e `golden-path.spec.ts` 新建项目流。
- 顺序：#1→#2→#3→#4→#5（先确认 API）→#6→#7→#8。

## P06 — /codesets/new

### 路由性质与源码证据

`src/app/(dashboard)/codesets/new/page.tsx`（7 行）：服务端组件内直接 `redirect('/codesets?new=1')`。存在理由（文件注释）：新建 codeset 已改为列表页浮窗（`NewCodesetDialog`），保留本路由兼容直达 URL 与 Cody 导航动作；`/codesets` 页消费 `?new=1` 自动开弹窗并 `router.replace` 清参。

### 评估

- **空白闪烁**：`redirect()` 在服务端 RSC 渲染期抛出——`/codesets/new` 不产生任何 HTML 主体，浏览器直接收到跳转响应，无"先渲染目标页再跳走"的双绘。闪烁面为 0。
- **服务端 vs 客户端跳转**：服务端跳转是本场景正确选择（对比 P35 `/tack/workflows` 的客户端 `router.replace`——后者需要下载 JS、hydrate、执行 effect 才跳，有白屏窗口；本页无此问题）。
- **历史栈**：Next 服务端 redirect 发出后浏览器地址栏直接落在 `/codesets?new=1`→随即被 `router.replace('/codesets')` 清为 `/codesets`；`?new=1` 不留历史，刷新/后退不会重复弹窗。后退一步回到 `/codesets/new` 之前的页面（redirect 替换语义），行为正确。
- **失效目标**：目标 `/codesets` 存在且完整（P05），无死链。对比 E6/E7（`/templates*→/doc-templates*`）的失效 redirect，本路由是健康样本。
- **a11y**：无渲染 UI，无焦点/公告问题；唯一注意点是弹窗打开后焦点应进入 `NewCodesetDialog` 首字段（由 P05 #8 的验收联动覆盖，本页验收 #4 即其联合验证）。
- **兼容策略**：Cody 导航动作与旧收藏深链依赖本路由，必须保留；不升级为 301（`permanentRedirect`）——`redirect()` 默认 307 语义更合适（目标页的 query 行为可能演进，不希望浏览器永久缓存）。

### 实现落点

| # | 目标文件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `codesets/new/page.tsx` | 保持现状，仅补一行注释说明"307 语义有意保留，勿改 permanentRedirect" | 防后续误改缓存语义 | 无 |
| 2 | `codesets/page.tsx`（P05 #8 联动） | 确认 `?new=1` 打开弹窗后焦点落入弹窗首字段 | 键盘/读屏连续性 | P05 #8 |

### 验收标准

1. 直接 GET `/codesets/new`：返回跳转且最终落在 `/codesets`，地址栏不残留 `?new=1`（弹窗打开一次后清参）。
2. 刷新 `/codesets`（弹窗已开过的状态）不再次自动弹窗。
3. 后退键不回到 `/codesets/new` 形成跳转循环。
4. 弹窗自动打开时焦点进入弹窗内（`document.activeElement` 在 dialog 中）。
5. Console 无 redirect 相关警告。

### 优先级与工作量

P3（仅注释级维护 + P05 验收联动）。工作量：XS。风险：无。顺序：随 P05 #8 一并验证。

## P07 — /codesets/[id]

### 页面使命、用户任务与源码证据

项目首页（Profile 画像 + 工作区入口）。三种内容面：(a) ZIP 项目缺源码/分析中/失败 → 上传引导；(b) Profile 未生成 → 生成 CTA；(c) Profile 已生成 → 三栏阅读器（大纲 / 文档 / 源文件）。

证据链：入口 `src/app/(dashboard)/codesets/[id]/page.tsx`（126 行，client）——`api.projects.get`（`analyzing` 时 3s 轮询）、`api.space.profileCard`（`generating/queued` 时 3s 轮询）、`api.artifacts.rerunTrack` 触发生成；分支渲染 `_components/SourceUploadCard`（136 行，拖拽上传 `.zip` ≤100MB + `api.projects.uploadSourceArchive` + `api.jobs.create` 自动分析）、`_components/ProfileEmptyState`（72 行）、`_components/ProfileCardReader`（188 行 + `ProfileDocumentHeader`/`ProfileMarkdownArticle`/`ProfileSourceRail`/`ProfileSourcePreviewPopover`/`ProfilePaneChrome`）。**父壳** `codesets/[id]/layout.tsx`（175 行）：顶栏（返回+项目名+语言 Tag+可见性徽章）、`AnimatedSegmentedSwitch` 五段主切换（Profile/Code/Visual/Space/Chat，`showLabels={false}` 图标态）、`ParadigmSoulStrip`、右侧 Chat 抽屉。本页走 `usesIsolatedPaneScroll`（自身管理滚动）。

### 值得保留的设计语言与交互资产

- 阅读器三栏栅格（outline `260px` / article `minmax(0,1fr)` / source `320px`，折叠退化为 `44px` 轨）+ 阅读偏好持久化（`profile-reader-preferences`：字体/行距/小字/全宽 820↔1120）——专业阅读工具的完整度。
- 大纲滚动同步（`findActiveMarkdownHeading` + rAF 节流）与 `history.replaceState` 锚点写入；源文件引用点击弹预览浮层（`ProfileSourcePreviewPopover`）——信息联动设计成熟。
- 三分支状态门（needsSource → 上传；无 profile → CTA；有 profile → 阅读器）语义清晰，golden path 被显式建模。
- `SourceUploadCard` 的错误预防（扩展名/大小前置校验）与"上传→自动分析"串联。

### UI 问题

- **父壳主切换 icon-only**：`showLabels={false}` 下 Profile/Code/Visual/Space/Chat 五个图标无文字，新用户无法建立图标→概念映射；`ariaLabel` 虽有但视觉发现性差。
- 阅读器骨架与成品不同构：loading 是 `Skeleton h-[720px] rounded-none` 一大块 + 8 条 `h-14`，成品却是三栏——切换瞬间布局跳变明显。
- `ProfileEmptyState` 外层有 `border border-gray-100`，放在父壳白底上形成"框中框"；与 `SourceUploadCard` 的无框居中卡语言不一致。
- 上传卡拖拽高亮 `border-gray-950`（近黑粗框）与全站蓝色 accent 反馈语言不一致。
- 阅读器文章宽 `max-w-[820px]` 正文 + 右栏 320px 源文件轨，在 1280px 屏（父壳 12 栏自适应后）中段偏挤；`fullWidth` 偏好只在 ≥1440 才舒服。
- 状态 Tag（`ProfileEmptyState` 的 status/`生成失败`）用 `variant="neutral"`，失败态仅靠另一 Tag 的红系 class 覆盖，状态色语义不统一。

### UX 问题

- **生成中的离开-回来路径**：Profile 生成中（3s 轮询）用户切去 Code/Visual 再回来，状态恢复正确（queryKey 缓存），但无全局进度指示——用户不知道后台在跑。父壳无任务进行徽章。
- `ProfileEmptyState` 的 Space 链接（`openSpaceHref`）在无 profile 时指向 `/space` 根——合理；但文案只字未提 Space 是什么（新用户面对"Space"裸词）。
- 上传卡：拖拽区即整卡，但卡内"选择 ZIP 文件"按钮是唯一键盘路径——拖拽区的 `onDrop` 无键盘等价（可接受，按钮等价存在）；上传失败错误以红框呈现但无重试按钮（需重新选文件，可接受但可更顺）。
- 分析失败态（`analysisFailed`）复用上传卡标题变"重新上传"，好；但失败后 `api.jobs.create` 的错误与上传错误混在同一 `error` state，不分阶段。
- 项目 not-found（`!project`）是红字框一行，无返回列表 CTA 之外的恢复路径（有 `t('projectOverview.notFound')` 但无骨架化区分 404 vs 网络错误）。
- 权限：私有/公开徽章只读展示，无切换入口（属设置功能，当前无此页面功能——不新增，标注为信息架构观察）。

### 桌面与移动端升级蓝图

桌面：三栏阅读器不变；父壳主切换在 ≥lg 显示图标+文字（`showLabels` 响应式）。移动（<lg）：阅读器已 `grid-cols-[minmax(0,1fr)]` 单列（大纲/源文件 `hidden lg:flex`），需在文档头补"大纲/源文件"抽屉入口按钮（当前移动端**无法**打开大纲——`ProfileDocumentHeader` 有 `onOutlineOpenChange`，但 aside 在 <lg 隐藏且 CollapsedRail 也隐藏（`hidden lg:flex` 体系），等于移动态功能缺失）。

```
桌面 ≥lg:                              移动 <lg:
┌────────────────────────────────────┐  ┌──────────────────────┐
│ 壳顶栏: ← 名 [Profile|Code|…|Chat] │  │ 壳顶栏: ← 名 [图标组] │
├────────┬─────────────────┬─────────┤  ├──────────────────────┤
│Outline │  DocHeader      │ Source  │  │ DocHeader [☰大纲][⇄源]│
│ 260px  │  Article ≤820px │ 320px   │  │ Article 全宽          │
│ (可折叠│  (滚动同步)      │(可折叠  │  │ (大纲/源改为抽屉)     │
│  44px) │                 │  44px)  │  │                      │
└────────┴─────────────────┴─────────┘  └──────────────────────┘
```

### a11y

- 大纲 `MarkdownOutline` 有 `ariaLabel="Profile outline"`，好；跳转用 `<a href>` + `preventDefault` + 平滑滚动——`scrollMarkdownHeadingIntoContainer` 的 `behavior:'smooth'` 无 reduced-motion 判断，需尊重 `prefers-reduced-motion`。
- 折叠轨按钮（已读 `ProfilePaneChrome.tsx` 源码确认）：`ProfilePaneHeader` 折叠按钮与 `ProfileCollapsedRail` 展开按钮都只有 `aria-label` + `title`，**均缺 `aria-expanded` 与 `aria-controls`**；且 label/title 为硬编码英文（`'Collapse outline'`/`'Collapse source files'`/`Open ${title}`，title 值来自 `ProfileCardReader.tsx` 传入的 `"Outline"`/`"Source files"` 字面量）——绕过 i18n。需补 `aria-expanded`/`aria-controls` 并改为 i18n 文案。
- 上传卡错误文本 `role="alert"`；拖拽区 `aria-label` 说明可拖。
- 父壳 icon-only 切换（已读 `AnimatedSegmentedSwitch.tsx` 源码确认）：`role="tablist"`/`role="tab"`/`aria-selected`/`aria-label`/`title` 齐备，href 项另带 `aria-current="page"`，非激活项标签文本以 `sr-only` 保留——语义基础好；但**未实现方向键导航与 roving tabindex**（组件内无 `onKeyDown`），五段各占一个 Tab 位，键盘用户过顶栏需按 5 次 Tab；宽度动画已带 `motion-reduce:transition-none`，无需另补。

### 可感知性能

- 双查询并行 + 条件轮询已合理；骨架同构化（三栏骨架）是主要感知改进。
- `api.files.tree`（阅读器右栏）`staleTime 10min`，好；预览浮层按需取内容（`ProfileSourcePreviewPopover`）。
- Markdown 渲染（`ProfileMarkdownArticle`）长文档无分块——超长 profile 首屏渲染全量（`content-visibility` 会干扰大纲滚动同步的定位计算，不采用）。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `codesets/[id]/layout.tsx` + `src/components/codeset-workspace/AnimatedSegmentedSwitch.tsx` | 主切换 ≥lg 显示文字标签（`showLabels` 改响应式：`<lg` 图标、`≥lg` 图标+字——组件已有 `showLabels` prop，改调用侧即可）；组件层补方向键导航（Left/Right 在 tab 间移动 + roving tabindex，`Home/End` 跳首尾），五段合并为单 Tab 位 | 主导航可发现性；键盘过顶栏从 5 次 Tab 降为 1 次 | 无（组件 prop 与 DOM 结构已支持，纯增量） |
| 2 | `codesets/[id]/page.tsx` | loading 骨架改三栏同构（260/弹性/320 三列脉冲块） | 消布局跳变 | 无 |
| 3 | `ProfileEmptyState.tsx` | 去外层 `border`（与父壳融合）；Space 按钮补一句说明文案；失败 Tag 用统一 `danger` 语义色 | 容器语言统一；状态色一致 | i18n key 新增 |
| 4 | `SourceUploadCard.tsx` | 拖拽高亮改 accent 蓝（`border-[var(--cs-accent)] bg-blue-50/50`）；错误区分上传失败/分析启动失败两阶段文案 | 反馈语言统一；排错定位 | i18n key |
| 5 | `ProfileCardReader.tsx` + `ProfilePaneChrome.tsx` | 移动态大纲/源文件补齐：<lg 时 DocHeader 的两颗按钮固定控制"内联可展开区块"（大纲/源文件置于文档头上方的内联 disclosure 面板，`aria-expanded`/`aria-controls` 齐备）；桌面态折叠/展开按钮同步补 `aria-expanded`/`aria-controls`，硬编码英文 label 改 i18n | 移动端功能补齐（当前 <lg 下两颗按钮无任何效果——`aside` 与 `CollapsedRail` 均 `hidden lg:flex`）；a11y 语义缺口修复 | 无（定案内联 disclosure，不使用抽屉） |
| 6 | `components/doc-collection/markdown-scroll-sync.ts` | 平滑滚动前查 `matchMedia('(prefers-reduced-motion: reduce)')`，命中则 `behavior:'auto'` | a11y 合规 | 无（P01 #2 同族） |
| 7 | `codesets/[id]/layout.tsx` | 生成/分析进行时在壳顶栏加全局进度徽章（读取 `project.analysis_status`/profile status query 缓存） | 跨页状态可见 | 复用现有 queryKey 缓存 |
| 8 | `codesets/[id]/page.tsx` | not-found 态区分 404（返回列表 CTA）与网络错误（重试按钮） | 错误可恢复 | `ApiError.status` 判定 |

### 可量测验收标准

1. ≥1024 主切换显示"图标+文字"，<1024 纯图标且有 `aria-label`；键盘左右键可在五段间移动。
2. 加载骨架与成品三栏布局等高等宽，切换无 >8px 跳变。
3. 移动 375：DocHeader 两颗按钮分别控制大纲与源文件的内联区块开合，`aria-expanded`/`aria-controls` 正确；收起后焦点留在触发按钮上，正文单列可读。
4. 上传 .zip 拖拽高亮为蓝色 accent；传非 zip 立即给出本地化错误且不发起请求。
5. reduced-motion 下大纲跳转瞬时定位；动画全部静止。
6. Profile 生成中切到 Code 再切回，进度状态持续可见（壳徽章）；生成完成后阅读器自动出现（轮询生效）。
7. 项目 404 显示"返回列表"CTA；网络错误显示"重试"。

### 优先级、工作量、风险与顺序

- 优先级：P1（项目首页，golden path 第一屏；#5 移动缺失、#1 导航发现性）。
- 工作量：M（1—2 天；#5 抽屉是新交互件）。
- 风险：三分支状态门（needsSource/profile 有无）逻辑不能动；轮询条件不能动；`layout.tsx` 的 `isFullContentPage` 滚动语义不能破坏（注释明确警告过）。回归面：`golden-path.spec.ts`（上传→分析→profile 流）与 studio ST（间接）。
- 顺序：#2→#3/#4→#1→#6→#7→#5→#8。

## P08 — /codesets/[id]/artifacts/[artifactId]

### 页面使命、用户任务与源码证据

单个生成产物（Artifact）的详情与质量回路：看内容、看生成报告、给反馈、触发修订版、沿血缘（lineage）切换版本、下载产物/报告。

证据链：`src/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page.tsx`（423 行，client）——5 个查询（`api.artifacts.get/getContent/getReport/getFeedback/getLineage`）；2 个 mutation（`api.artifacts.feedback`、`createRevision`）；下载走 `api.artifacts.download/downloadReport` + `triggerBrowserDownload`；子组件来自 `codesets/[id]/_components.tsx`（653 行共享：`StudioTopNav`/`WorkflowStepTimeline`/`EvidenceCoveragePanel`/`FeedbackList` 等）；UI 原语 `ui/Card/Badge/Tabs/Select/Textarea/Input/Button`。注意：本页不在 `codesets/[id]/layout.tsx` 的工作区壳语义内——它渲染自己的 `StudioTopNav`（返回 + 标题 + badges）。

### 值得保留的设计语言与交互资产

- 头部摘要卡（标题+摘要+run 状态徽章 + 4 格元数据）信息架构清晰；血缘列（300px）与主区 Tabs（content/report/activity）的二分合理。
- 全页使用 `ui/` 原语（无手写按钮串）——是本批最"正"的页面。
- 加载骨架与成品同构（头部条+摘要卡+双栏）；`EmptyState` 用于产物缺失。
- 反馈类型五档 + 评分 + 评论的表单语义完整，mutation 后 invalidate 精确。

### UI 问题

- **暗色代码面未声明**：content/report 两块的 `<pre>` 用 `bg-slate-950 text-slate-100` 暗面——"文档式暗代码块"本身可读性好，但与 P10 map 的 `slate-*`、其他页的 `gray-*` 无 token 层统一；且 `slate` 与全站 `gray/neutral` 是第三套灰色。
- 元数据 4 格的值用 `break-all`（run id/uuid 折行可读性差）；`xl:grid-cols-4 sm:grid-cols-2` 中间档（768—1280）两格过宽。
- `TabsList` 是 pill 容器（`rounded-full`）但 `TabsTrigger` 样式依赖默认——与 P09 侧栏 tab、P05 筛选 chips 的选中语言不统一（全站至少三种 tab 选中态）。
- 血缘卡当前项 `border-black` 近黑框——与蓝色 accent 选中语言不一致。
- activity tab 内两列表单（反馈+修订）卡间距 `space-y-4` 密度合理，但表单 Label 与控件间距依赖 `Select/Textarea` 各自实现，视觉节奏不齐。

### UX 问题

- **五查询全并行的错误处理缺失**：`isLoading` 是 5 查询 OR——任一慢则全页骨架；任一失败（如 lineage 404）页面静默渲染残缺数据（`lineage=[]` 时血缘列空白，无任何提示）。需要分区域错误态。
- **创建修订版（createRevision）无确认**：会生成新版本产物（写操作、消耗算力），一键即发；comment 可空——误触成本低但资源成本高。
- 反馈提交成功只有 toast，列表刷新（invalidate）无行级高亮新条目。
- 下载两个按钮无进行态（`handleDownloadArtifact` 是 async 但无 pending state），大文件时用户可能重复点击。
- 血缘位置徽章（`1/3`）语义好，但 lineage 长链（>10 版）时左侧列无滚动容器上限，页面整体拉长。
- `studio.artifactContentUnavailable` 作为 `<pre>` 内容兜底——空内容时暗块里一行灰字，视觉重。应走 EmptyState 语言。

### 桌面与移动端升级蓝图

桌面：`max-w-7xl` 不变；`xl:grid-cols-[300px_1fr]` 血缘+主区。移动（<xl）：血缘列目前 `space-y-4` 顺序堆在主区上方——合理，但应默认折叠为"版本选择器"（当前版本 + 下拉切换），长链不霸屏。

```
桌面 ≥xl:                            移动 <xl:
┌────────────────────────────────┐  ┌──────────────────────┐
│ StudioTopNav (← 标题 badges)   │  │ TopNav (折行)         │
├────────────────────────────────┤  ├──────────────────────┤
│ 摘要卡 (标题/4格元数据/下载)    │  │ 摘要卡 (元数据2列)     │
├─────────┬──────────────────────┤  ├──────────────────────┤
│ 血缘列   │ Tabs: content/      │  │ [版本选择器 ▾ v3/5]   │
│ 300px   │ report/activity      │  │ Tabs (横滚)           │
│ (滚动≤  │  pre 暗块 ≤780px     │  │ pre 暗块 全宽          │
│  60vh)  │                      │  │                      │
└─────────┴──────────────────────┘  └──────────────────────┘
```

### a11y

- Tabs（已读 `src/components/ui/tabs.tsx` 源码确认）：该文件是 `@radix-ui/react-tabs` 的薄封装——`Tabs` 直接 re-export `Root`，`TabsList/TabsTrigger/TabsContent` 仅在 `forwardRef` 上加 className，**不改变任何行为**。radix 自动提供 `role="tablist"/"tab"/"tabpanel"`、`aria-selected`、`aria-controls`、方向键/Home/End 循环导航与默认 `activationMode="automatic"`（焦点即激活）——键盘语义完整，本页无需额外 a11y 改造，唯一要留意的是样式层：触发器选中态 `data-[state=active]:bg-background` 的 pill 语言与全站其他 tab 形态不统一（见 UI 问题）。
- `pre` 暗块需 `tabIndex={0}` + `role="region" aria-label`（长内容键盘可滚动）。
- 反馈表单 `Select/Textarea` 有 label  prop，好；提交按钮 `isLoading` 时补 `aria-busy`。
- 血缘当前项 `aria-current="true"`。

### 可感知性能

- 五查询并行但骨架"一票否决"——改分区域骨架（摘要卡/血缘列/Tabs 区各自 loading），快数据先呈现。
- `max-h-[780px] overflow-auto` 已限高；`whitespace-pre-wrap` 大文本按现状全量渲染（不引入 `content-visibility`）。
- 下载按钮加 pending 防抖。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `artifacts/[artifactId]/page.tsx` | 5 查询拆分区加载/错误：摘要卡、血缘列、Tabs 三区各自 `isLoading/isError` 渲染骨架或带重试的错误块 | 慢/失败查询不再拖垮整页 | P05 #2 的 `hf/ErrorState` 共享件 |
| 2 | `src/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page.tsx` | `createRevision` 加确认模式（复用 P04 #2 `ConfirmDialog`：说明将生成新版本、消耗生成资源） | 写操作防误触 | P04 #2 |
| 3 | `src/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page.tsx` | 下载按钮 pending 态（`useState<'artifact' | 'report' | null>` 本地标记，完成/失败后复位），防重复点击 | 反馈时机 | 无 |
| 4 | `src/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page.tsx` | 暗色 `<pre>` 抽 `CodeBlock` 共享件（`bg-slate-950`→token `--code-bg`，`tabIndex={0} role="region" aria-label`，空内容走 EmptyState 语言） | 暗面成为显式决策；键盘可滚 | §6.3/T7 canonical `hf/CodeBlock` |
| 5 | `src/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page.tsx` | 血缘列：当前项 `border-black`→accent 选中语言 + `aria-current`；列加 `max-h-[60vh] overflow-y-auto`；移动态折叠为版本选择器 | 选中语言统一；长链不霸屏 | 无 |
| 6 | `src/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page.tsx` | 元数据格 uuid 值：`font-mono text-xs` + `break-all`，默认两行截断（`line-clamp-2`）+ "展开/收起"按钮（`aria-expanded`）显示全文——不以 `title` 悬浮作为唯一信息入口 | 可读性；全通道可达 | 无 |
| 7 | `src/app/(dashboard)/codesets/[id]/artifacts/[artifactId]/page.tsx` | 反馈提交成功后新条目行级高亮（`FeedbackList` 传 `highlightId`） | 反馈时机闭环 | `FeedbackList`（`_components.tsx`）小改 |
| 8 | `codesets/[id]/_components.tsx` | `StudioTopNav` badges 行在 <sm 允许换行/横滚 | 小屏顶栏不断裂 | 无 |

### 可量测验收标准

1. 人为让 `getLineage` 失败：血缘列显示带重试的错误块，其余区域正常渲染（不再全页骨架或静默空白）。
2. 创建修订版必须先确认；确认后才发请求；请求中按钮 `isLoading`。
3. 下载按钮点击后进入 pending，完成前不可重复点击；toast 成功提示保留。
4. 暗色代码块可 Tab 聚焦并键盘滚动（`role="region"`），空内容显示 EmptyState 风格占位。
5. 移动 375：血缘折叠为版本选择器，切换版本正常跳转；Tabs 横滚不溢出。
6. 血缘 >10 项时列内滚动，页面不被拉长；当前项 `aria-current` 且视觉为 accent 选中。
7. axe 扫描无 tab 语义/对比度违规；console 无 React Query 警告。

### 优先级、工作量、风险与顺序

- 优先级：P1（#1 分区容错、#2 确认模式）；其余 P2。
- 工作量：M（1 天；#4 涉及 token 决策需跨页共识）。
- 风险：5 查询的 invalidate 关系不能动（feedback→`artifact-feedback`、revision→`artifacts`）；`StudioTopNav` 与 runs 页（P11）共享 `_components.tsx`，改动会外溢——`CodeBlock` 抽取时注意 runs 页同用。
- 顺序：#1→#2→#3→#5/#6→#4→#7→#8。

## P09 — /codesets/[id]/files

### 页面使命、用户任务与源码证据

项目源码浏览器（IDE 式只读）。任务：树导航/搜索/大纲定位文件；多标签阅读代码；跳转定义/查引用；看文件级关系图（analysis 视图）；经右轨联动 Cody。

证据链：入口 `files/page.tsx`（159 行，client）——状态中枢 `use-file-browser-page.ts`（540 行 hook：tabs/树/内容/快捷键）；`_components/FileBrowserSidebar.tsx`（132 行：explorer/search/outline 三 tab）、`_components/FileBrowserViewport.tsx`（202 行：TabBar+BreadcrumbNav+CodeMirrorViewer+状态栏）；共享 `@/components/file-browser`（FileTree/SymbolOutline/SearchPanel/CommandPalette/AnalysisView/ReferencesPanel/CodeMirrorViewer/FILE_BROWSER_THEME_VARS）；右轨 `CodesetRightRail`；快捷键（`use-file-browser-page.ts:379` 起）：Ctrl/Cmd+P quick open、Ctrl+B 侧栏、Ctrl+Shift+P 命令面板；沉浸模式切换按钮。父壳为 `codesets/[id]/layout.tsx`（与 P07 共用同一壳，顶栏在 Files 态显示 `FilesTopbarControls`）。

### 值得保留的设计语言与交互资产

- 完整 IDE 语义：多标签（预览/固定双击）、面包屑、状态栏（行列/大小/行数/UTF-8/截断徽章）、快捷键组、命令面板双模式（commands/files）——功能密度是专业工具级的。
- 空态即教学：未选文件时居中提示三组快捷键——发现性设计好。
- 主题变量集中（`FILE_BROWSER_THEME_VARS`），侧栏/视口同源。
- 截断文件有 amber 徽章；二进制文件有专用态；文件图 analysis 视图空数据有说明卡。状态覆盖较全。

### UI 问题

- **加载态降级为文本**：树加载（`files.loadingTree`）与内容加载（`files.loadingContent`）都是一行灰字，与 P05/P07/P08 的骨架语言断裂；内容加载无 CodeMirror 轮廓骨架。
- 侧栏固定 `w-[260px]` 不可拖拽调宽，长路径树挤；侧栏 tab（文件/搜索/大纲）选中态是 `bg-white shadow-sm`——这是继 P08 pill Tabs 之后又一种 tab 选中语言，全站不统一。
- 状态栏 `hidden sm:flex` 右侧段——移动态丢失行列/语言信息（合理取舍但无替代入口）。
- 沉浸模式按钮是浮动圆形（`absolute right-3 top-3 z-30`），与视口内容（TabBar）可能重叠；且沉浸态下退出按钮是**唯一**出口，无 ESC。
- `--fb-*` 变量系与 shadcn token 双轨（`bg-[var(--fb-bg)]` vs `bg-background`）——文件浏览器自成一个主题小岛。

### UX 问题

- **移动态基本不可用**：260px 侧栏 + 视口在 375px 屏上侧栏一占即满；无"侧栏抽屉化/底部 tab"的响应式策略。文件页父壳 `isFullContentPage` 不滚动，小屏挤压。
- 树加载失败（`treeLoadError`）与内容加载失败（`contentLoadError`）都是一行红字无重试。
- Quick Open/命令面板双实例常驻 DOM（`open` 控制），好；但快捷键提示只在空态可见——选中文件后用户无入口回忆快捷键（命令面板可发现，但无 `?` 帮助）。
- 右轨（CodesetRightRail）与沉浸模式、侧栏显隐的联动状态多，窄屏下右轨出现会进一步挤压视口（无最小宽度保护）。
- analysis 视图与代码视图切换（`viewMode`）在 TabBar 上还是别处？——从证据看切换入口在 `FilesTopbarControls`（父壳），视图状态分跨壳与页两层，用户心智负担。

### 桌面与移动端升级蓝图

桌面：侧栏可拖宽（`min-w-[200px] max-w-[420px]`，拖拽 handle）；内容加载骨架化。移动（<md）：侧栏改全屏抽屉（文件/搜索/大纲三 tab 置底栏切换）；视口单栏；状态栏精简为"文件名+行列"。

```
桌面 ≥md:                              移动 <md:
┌────────┬──────────────────────────┐  ┌──────────────────────┐
│ 侧栏260 │ TabBar  [×][×]           │  │ TabBar (横滚)         │
│ [文件/  ├──────────────────────────┤  ├──────────────────────┤
│  搜索/  │ Breadcrumb               │  │ CodeMirror 全宽       │
│  大纲]  │ ┌──────────────────────┐ │  │                      │
│  tree  │ │ CodeMirror / Analysis│ │  │                      │
│  ◀拖拽▶│ │                      │ │  ├──────────────────────┤
│        │ └──────────────────────┘ │  │ 底栏:[📁][🔍][☰][⌘]  │
│        │ 状态栏 h-7               │  │ (抽屉开侧栏)          │
└────────┴──────────────────────────┘  └──────────────────────┘
```

### a11y

- 树（已读 `file-tree.tsx`/`file-tree-item.tsx` 源码确认）：节点行是裸 `<button type="button">`，**无 `role="tree"`/`treeitem`/`aria-expanded`/`aria-selected`，也无任何方向键处理**；每行各占一个 Tab 位。且树用 `react-virtuoso` 虚拟化（`file-tree.tsx:97`），视口外行被卸载——即使逐行 Tab 也走不完整棵树。这是当前确定的 a11y 缺口：需加 tree 语义 + roving tabindex（方向键导航，整树单 Tab 位），虚拟化下补 `aria-setsize`/`aria-posinset`。
- 命令面板 radix 语义应完整；补 `aria-keyshortcuts` 到全局快捷键说明（`?` 打开快捷键帮助浮层）。
- 状态栏 `role="status"`；截断徽章 `aria-label` 说明含义。
- 沉浸模式补 ESC 退出 + `aria-pressed`。
- CodeMirror 自带可及性（contenteditable），需确保 `Tab` 键可逃逸编辑器（CM 默认 Esc 后 Tab 逃逸，文档化即可）。

### 可感知性能

- 内容加载骨架（行状脉冲）替换文本；树加载骨架（树形缩进脉冲）。
- 大文件截断策略已有（`truncated`）；CodeMirror 动态语言包按需。
- 标签切换稳定性（已读源码确认）：`CodeMirrorViewer` 的 `EditorView` 只创建一次（`useEffect` 依赖 `[]`，`codemirror-viewer.tsx:243—306`），切换文件/标签走 `view.dispatch` 全量替换文档 + Compartment 重配语言包（308—315 行）——**不重建视图、无重挂载闪烁**；但整文档替换会**丢失滚动位置与选区**（切回旧标签回到顶部），且 `history()` 扩展在 readOnly 查看器里无实际用途。数据层：`queryKey ['file-content', projectId, selectedPath]` 按路径缓存 + 全局 `staleTime 60s`（`src/app/providers.tsx:39`）——60s 内切回即时命中，过期后陈旧数据先展示、后台重取，无二次闪烁。要补的是按 tabId 记忆并恢复滚动/光标。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `FileBrowserViewport.tsx` | 内容/树加载文本态改同构骨架（代码行脉冲/树缩进脉冲）；错误态改带重试的错误块 | 状态语言统一 | P05 #2 `hf/ErrorState` |
| 2 | `FileBrowserSidebar.tsx` | 侧栏宽度可调：`react-resizable-panels@^4.11.1` 已在依赖（`package.json:108`），用其 `PanelGroup/Panel/PanelResizeHandle` 改造 260px 固定栏，宽度持久化 localStorage | 长路径可用性；零新增依赖 | 无 |
| 3 | `src/components/hf/ResponsivePaneDrawer.tsx`（新建标准件，内部复用既有 `ui/dialog` radix）+ `files/page.tsx` + `FileBrowserSidebar.tsx` + `FilesTopbarControls.tsx` | 移动态侧栏抽屉化：<md 时侧栏改由 `ResponsivePaneDrawer` 承载（遮罩、ESC 关闭、焦点圈定均由 ui/dialog 提供）；抽屉触发按钮放进 `FilesTopbarControls`；不手写 overlay | 移动端可用性；统一抽屉原语与触发位 | `ui/dialog`（已有）；后续 P12/P27 共用同一件 |
| 4 | `files/page.tsx` + `FilesTopbarControls.tsx` | 沉浸模式 ESC 退出 + 按钮 `aria-pressed` + 固定放入 `FilesTopbarControls`（不与 TabBar 重叠） | 可退出性/一致性 | 无 |
| 5 | `src/components/file-browser/file-tree.tsx` + `file-tree-item.tsx` | 树语义与键盘导航落地：容器 `role="tree"`，行改 `role="treeitem"` + `aria-expanded`（目录）/`aria-selected`/`aria-level`，roving tabindex（ArrowUp/Down 移动、ArrowRight 展开、ArrowLeft 收起、Enter 选中），整树单 Tab 位；虚拟化（react-virtuoso）下补 `aria-setsize`/`aria-posinset`；状态栏 `role="status"` | 当前为裸 button 列表、视口外行被卸载，键盘与读屏均不可用 | react-virtuoso 的 `increaseViewportBy`/`rangeChanged` 配合，避免焦点行被卸载 |
| 6 | `src/app/(dashboard)/codesets/[id]/files/_components/use-file-browser-page.ts` + `src/components/file-browser/codemirror-viewer.tsx` | 标签现场保持：已确认 EditorView 单例、文档整量替换导致滚动/选区丢失——在 hook 内维护 `Map<tabId, {scrollTop, anchor}>`，切换前读取 `view.scrollDOM.scrollTop` 与选区、切回 dispatch 后恢复；顺手移除 readOnly 查看器里无意义的 `history()` 扩展；另加快捷键帮助浮层（`?` 键） | 切回不回顶；减少一个无谓扩展；快捷键可发现 | 无 |
| 7 | `FileBrowserViewport.tsx` | `--fb-*` 变量与 shadcn token 映射层（`FILE_BROWSER_THEME_VARS` 内对齐 `background/border/muted`），不再硬编色值 | 主题单点可控 | 跨页 token 决策 |
| 8 | `FileBrowserViewport.tsx` | 空态快捷键提示加 `aria-hidden` 图标处理 + 命令面板入口按钮（鼠标用户可达） | 发现性平等 | 无 |

### 可量测验收标准

1. 树/内容加载显示骨架而非纯文本；加载失败出现带重试的错误块且重试成功。
2. 侧栏可在 200—420px 间拖拽调宽，刷新后保持（localStorage）。
3. 移动 375：侧栏以抽屉打开（遮罩+ESC/返回关闭），代码区全宽可读，无横向双栏挤压。
4. 沉浸模式 ESC 可退出；`aria-pressed` 同步；按钮不与 TabBar 重叠。
5. 键盘-only：树方向键导航、Ctrl+P/Ctrl+B/Ctrl+Shift+P 全部可用，`?` 打开快捷键帮助；Tab 可从编辑器逃逸。
6. 切换标签后滚动位置与光标恢复，无内容重闪（对比前后截图/DevTools 不重挂 CodeMirror）。
7. axe：树语义、状态栏、命令面板 0 违规。

### 优先级、工作量、风险与顺序

- 优先级：P1（核心生产工具；#3 移动缺失、#1 状态语言）。
- 工作量：M—L（1.5—2.5 天；#2/#3 是新交互，#6 涉及编辑器状态）。
- 风险：`use-file-browser-page` 是 540 行状态中枢，改动需小步；`FILE_BROWSER_THEME_VARS` 被 Profile 阅读器（P07）复用，token 映射不能破坏 P07 视觉；回归面：文件浏览手工矩阵 + codesets 相关 vitest。
- 顺序：#1→#4→#5→#2→#3→#6→#7→#8。

## P10 — /codesets/[id]/graph

### 页面使命、用户任务与源码证据

项目图谱主视图，一个 route 下三种重大视图变体（同一章节评审）：

- `view=graph`（默认）：`ExplorerView`（970 行，`graph/explorer/`）——G6 图探索器。社区总览开局 → 种子/钻取扩展 → 过滤/叠加/布局/寻路/异常检测/快照/导出/控制台。左轨 260px（搜索+目录+实体列表）、画布、右栏 320px（xl 起，详情）。
- `view=map`：`MapLibreView`（1557 行，`graph/map/_map/`）——后端固化 GeoJSON 投影的"代码地图"（区=包、楼=文件、glyph=符号），MapLibre 引擎免费拿缩放/LOD/碰撞。
- `view=cards`：`CardsGraphPage`（219 行壳 + `graph/cards/` 整树 40+ 组件）——"Understand Anything"风格卡片图谱（结构/知识/领域三源；**独立主题体系**，但 locale 已经 `buildCardsLocale(messages.cards)` 桥接进全局 next-intl 六语种，详见下方 UI/UX 问题与实施表 #6）。

dispatcher 证据：`graph/page.tsx`（75 行）——`useSearchParams` 读 `view`，三视图均 `next/dynamic ssr:false`，各自 `ErrorBoundary` 包裹；父壳 `codesets/[id]/layout.tsx` 提供 Graph/Map/Card 切换（`graphViewTabs`，带 `data-testid`）。数据：`api.graph.communities/statistics/communityMembers/…`（explorer）、`fetchMapGeoJSON`（map/cards 共用，cards 有 UA 原生源优先 + GeoJSON 回退）。

### 值得保留的设计语言与交互资产

- dispatcher 模式干净：view 参数 → ErrorBoundary → 动态视图，切换不整页刷新；URL 可深链（`?view=map`）。
- Explorer：URL 状态写入（`writeExplorerURL`）、undo/redo、快照存取（localStorage 级 `lib/snapshots`）、左轨 `RailSkeleton`、amber notice 自动消隐（413—416 行）。
- Map：hover tooltip 即读、视口面包屑（`updateCrumb`）、ESC 清空选择、边类型动态图例（计数驱动）、两点寻路面板。
- Cards：三源状态显式建模（`loaded/missing/…` + issues 汇总）、空/错/载三态壳、独立命令面板（`CardsCommandPalette`）。

### UI 问题（按视图）

**view=graph（Explorer）**

- **顶部浮动工具条 15 个 icon-only 按钮**（overview/fit/layout/undo/redo/completeEdges/filter/overlay/path/anomaly/snapshot/export/console/clear + 模式徽章），仅靠 `title` 提示；在 1024px 下与左轨 260px + 右栏 320px 挤压，工具条换行无策略。
- **hardcoded 中文混入**：布局面板（`预设（固化坐标）`/`力导向 Force`…）、过滤面板（`类型过滤`/`置灰`/`隐藏`）、`title="布局切换"`——绕过 `useTranslations('graph')`，中英界面撕裂。
- 面板（layout/filter/overlay/snapshot/export）全是 `absolute left-3 top-14` 浮层，无统一 Popover 原语，层叠/遮罩/ESC 行为各自实现。
- 左轨 260px 固定；右栏仅 `xl:` 出现，1024—1280 用户无详情栏。

**view=map（MapLibre）**

- **全文件无 i18n**：`地图尚未生成…`、`调用链导航`、`右键符号设起点`、错误文本全为硬编码中文（或英文）字符串——本批最严重的 i18n 违规面。
- 状态覆盖层 `Overlay` 是 `pointer-events-none` + `bg-slate-50/60`：empty/error 时用户看不到可操作的恢复入口（无重试/无跳转指引），只是一行字。
- `slate-*` 色系（`bg-slate-50`、`border-slate-200`）与全站 `gray` 系混用（P08 的暗块 `<pre>` 同样落在 slate 系，属同一灰色阶不统一问题）。
- 控件散落：TopControls（右上）、EdgeLegend、MapSearch、Breadcrumb、pathNav 面板（顶中）、tooltip、info 面板——六个浮层无统一 z-index/定位 token。

**view=cards**

- **状态壳硬编码暗色**：`CardsShellMessage` 固定 `getCardsThemePreset('dark-gold')`——loading/empty/error 三态在亮色应用内渲染全屏暗金页面，亮模式护栏明确违规；且从亮色 graph/map 切到 cards 的加载期用户看到"黑一下"。
- cards 的 i18n 现状（已读 `cards/lib/locales.ts` 源码确认）：该文件**已是桥接层**——`buildCardsLocale(messages.cards)` 直接消费全局 next-intl messages 的 `cards` 命名空间（`messages/*.json` 六个语言文件均含 `cards` 节，已逐一确认），`CardsGraphPage` 经 `useMessages()` 取数、语言切换走 `useI18n().setLocale`。CLAUDE.md 所谓"cards 独立 locale 体系"已过时。剩余真实问题只有两个：每次 messages 引用变化都 `structuredClone` 全量 cards 文案（小型浪费）；语言切换触发整树 `router.refresh()`（见下条 UX）。
- `serif` 标题字体预设（`data-heading-font="serif"`）与全站 sans 体系不连续（若为 cards 品牌有意为之，需声明例外）。

### UX 问题（按视图）

**view=graph**

- 冷启动依赖 `communitiesQuery`——社区为空/失败时画布空白无引导（只有左轨可搜），首局体验空。
- 15 按钮无分组/无溢出菜单：低频（snapshot/export/console）与高频（fit/filter）平权。
- notice（amber）是唯一操作结果反馈，无成功 toast 体系；`expanding` spinner 在工具条内 3.5px 图标，不可见。
- 键盘：画布（G6）本身无键盘导航；左轨实体列表是唯一非鼠标路径——需显式声明"列表即键盘等价"并保证其完整（当前分页 PAGE_SIZE=20，无键盘分页说明）。

**view=map**

- empty 态指引用户"先在图谱页重建布局（layout rebuild）"——但**图谱页没有重建布局的显式入口**暴露给用户（属管理操作），指引是死路；error 态只有文本。
- 两点寻路（右键设起/终点）完全依赖右键菜单发现，无工具栏入口、无快捷键。
- 选中符号→FocusSubgraph/InfoPanel 联动好，但浮层叠加顺序（menu/tooltip/panel）偶发遮挡（z-index 无 token）。

**view=cards**

- 数据源 missing 时（knowledge/domain `status='missing'`）仅 issues 汇总提示，用户不知"为什么没有知识视图"。
- 语言切换与刷新一致性（已读源码确认）：cards 的 `changeLocale` 调全局 `setLocale`（`src/lib/i18n.tsx:81—85`）——写 `cs_lang` cookie + `router.refresh()`；`i18n/request.ts` 按 cookie 加载 `messages/{locale}.json`，且全局 `LOCALES`（`src/lib/preferences.ts`）就是 6 语言（en/zh/ja/ko/ru/zh-TW，与 cards 完全一致），`isLocale` 全部接受——**刷新后语言保持一致，无回退风险**。真实代价是每次切换触发整树 `router.refresh()`（整页 RSC 重取），对 cards 这种重客户端页偏重；属可接受的现状，优化列为低优先。
- 深链只到 `?view=cards`，cards 内部状态（选中节点/面板）不进 URL，刷新丢现场。

### 桌面与移动端升级蓝图

三视图在 <md 均无可用的移动方案（Explorer 左轨 260 + 画布、Map 浮层、Cards 桌面壳）。统一策略：<md 显示"桌面优先"说明条 + 核心只读能力（Explorer 实体列表搜索、Map 只读缩放）可用，复杂浮层禁用。

```
view=graph ≥xl:                      view=map:
┌────┬──────────────────┬────┐      ┌────────────────────────┐
│左轨│ [工具条: 高频组▾低频▾]│右栏│      │ MapSearch      TopCtl  │
│260 │ ┌──────────────┐ │320 │      │ ┌────────────────────┐ │
│    │ │ G6 canvas    │ │    │      │ │ MapLibre canvas    │ │
│    │ │  +notice     │ │    │      │ │  crumb/legend/…    │ │
│    │ └──────────────┘ │    │      │ └────────────────────┘ │
└────┴──────────────────┴────┘      └────────────────────────┘
```

### a11y

- Explorer 15 按钮全部补 `aria-label`（当前依赖 `title`，不等价）；工具条 `role="toolbar" aria-orientation="horizontal"`。
- 三视图 canvas 均为鼠标域：在各自帮助/空态中声明键盘等价路径（Explorer=左轨列表+回车上图；Map=MapSearch 选择即飞行；Cards=命令面板）。
- reduced-motion：Map 的 `easeTo` 飞行动画需时长归零；Cards 主题切换过渡关闭。
- tooltip（Map）`role="tooltip"` + 触发元素 `aria-describedby`；右键菜单需键盘可触发（`ContextMenu` 支持 Shift+F10 或菜单键）。
- 对比度：Explorer 模式徽章 `text-[11px] text-gray-500`、Map legend 小字需 ≥4.5:1。

### 可感知性能

- 三视图 `ssr:false` + 各自 chunk 已是正确姿势；切换 view 时上一视图 unmount 的状态损失（Explorer store 保留在 zustand，Map 重建）。GeoJSON 缓存策略（已读 `map/_map/lib/geojsonApi.ts` 源码确认）：`fetchMapGeoJSON` 是**裸 `fetchCsResponse`（fetch 包装），不走 React Query、无客户端缓存**——每次 MapLibreView 挂载都重新下载整份 GeoJSON（graph→map→graph 往返即重复下载），唯一可能的缓存只剩浏览器 HTTP 层（取决于后端响应头，前端不可控）。v1 方案：封一个 `useMapGeoJSON(projectId)`（React Query，`queryKey ['map-geojson', projectId]`，`staleTime` **10 分钟**，`queryFn` 透传 `signal` 保持 AbortController 语义），map 与 cards 回退路径共用。
- dispatcher 的 `GraphPageLoading` 是居中小 spinner——换各视图同构骨架（D5 已有 graph loading 骨架，map/cards 各自补）。
- Explorer 社区总览大图（数千节点）渲染策略（`normalizePositions` 已做）不动；长左轨列表分页 20 合理。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `explorer/ExplorerView.tsx` | 工具条重组：`role="toolbar"`，高频（overview/fit/undo/redo/filter）保留，低频收 `⋯` 溢出菜单（layout/overlay/path/anomaly/snapshot/export/console/clear）；全部 `aria-label` | 发现性 + 窄宽可用 | 溢出菜单采用既有 `src/components/ui/dropdown-menu.tsx`（radix；已确认 `ui/` 下无 `popover.tsx`，工具条场景 DropdownMenu 即够用） |
| 2 | `explorer/ExplorerView.tsx` 及 panels | hardcoded 中文全部入 `messages/*.json` `graph.*` 命名空间 | i18n 统一 | 无 |
| 3 | `map/_map/MapLibreView.tsx` + 子组件 | 全文件 i18n 化（新建 `map.*` 命名空间：empty/error/pathNav/contextMenu/legend）；empty 态改带动作的 EmptyState 语言——已确认 `api.graph.rebuildLayout(projectId)`（POST `/projects/{id}/graph/layout/rebuild`，`src/lib/api/domains/graph.ts:10`）**存在但全站无 UI 入口**，empty 态直接放"重建布局"按钮调它、完成后自动重取 GeoJSON；error 态带重试 | 本批最大 i18n 缺口；死路指引用既有 API 闭环，**不构成后端请求** | 无（API 已存在） |
| 4 | `cards/CardsGraphPage.tsx`（`CardsShellMessage`） | 状态壳跟随全局主题：亮模式白底/灰字/accent，暗模式用全局暗 token（`buildCardsThemeVariables` 按 `cs_theme` 选 preset）；仅 cards 主画布保留其主题体系 | 亮模式护栏硬违规；不再黑闪 | cards 主题引擎已参数化（改 preset 选择即可） |
| 5 | `map/_map/MapLibreView.tsx` | 浮层 z-index/定位 token 化（`--map-z-tooltip` 等）；`slate-*`→`gray` 统一；寻路入口加工具栏按钮（不只右键） | 浮层秩序；色系统一；发现性 | #3 同批 |
| 6 | `src/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage.tsx` + `cards/lib/locales.ts` | cards i18n 已确认走全局桥（`buildCardsLocale(messages.cards)` + `setLocale` 写 cookie），本行只留两处低成本优化：`useMemo` 依赖从 `messages` 整体收窄到 `messages.cards` 引用，避免每次 messages 变化都 `structuredClone` 全量文案；`document.documentElement.lang` 已由全局 provider 维护，cards 侧不重复写 | 消除无谓克隆；职责边界清晰 | 无（桥已存在，纯优化；6 个 `messages/*.json` 均确认含 `cards` 命名空间） |
| 7 | `graph/page.tsx` | 切换 view 的 loading 换视图同构骨架（D5 graph 已有；map 补地图轮廓、cards 补亮色卡片阵） | 切换稳定性 | #4 协同 |
| 8 | `explorer/ExplorerView.tsx` | 冷启动空社区/查询失败引导卡（搜索入口提示 + 重试）；notice 体系补成功反馈 | 首局体验 | #2 |
| 9 | 三视图各自 | reduced-motion：Map `easeTo duration:0`、Explorer/Cards 过渡关闭；canvas 键盘等价路径写入帮助文案 | a11y | #1/#3 |
| 10 | `src/app/(dashboard)/codesets/[id]/graph/cards/components/hooks/useCardsNavigation.ts`（`selectedNodeId` 所在，`:19`）+ `CardsGraphView.tsx`（组合点，`:126`） | URL 深链 v1（最小字段 = `node`）：在 `CardsGraphView` 加一个同步 effect——`selectedNodeId` 变化时 `router.replace` 写入 `?view=cards&node=<id>`（保留其他 search 参数、`scroll:false`）；model 加载完成后读 `node` 参数、经 `model.nodeToSelection` 校验存在再 `setSelectedNodeId` 恢复现场。`focusedNodeId`（`useCardsWorkspaceState.ts`）与面板开合不入 v1 | 刷新/分享保现场；范围显式收敛为单字段，避免把整棵导航上下文（layer/package/mode）一次性塞进 URL | 无（两 hook 均已读源码定位，node id 即模型 element id，稳定可用） |

### 可量测验收标准

1. 三视图切换：URL `?view=` 正确反映、各自 ErrorBoundary 生效、切换 loading 为同构骨架（无白屏/无黑闪）。
2. Explorer 工具条在 1024px 不溢出（低频入溢出菜单）；全部按钮有 `aria-label`；面板 ESC 可关、焦点返回触发按钮。
3. Map 全界面无 hardcoded 中文（切英文 locale 全英）；empty 态有可执行动作；error 态重试可恢复。
4. Cards 的 loading/empty/error 为亮色（与全站一致），主画布主题不变；语言切换与全局 locale 一致且刷新保持。
5. reduced-motion 下 Map 飞行瞬时完成；tooltip 可键盘触发。
6. Explorer 冷启动无社区数据时显示引导卡而非纯空白；notice 反馈可被读屏捕获（`aria-live`）。
7. e2e：`graph-view-switch` 三 tab data-testid 路径回归通过；console 无 G6/MapLibre 未捕获异常。

### 优先级、工作量、风险与顺序

- 优先级：P1（#3 map i18n、#4 cards 暗壳是护栏级违规；#1 工具条）；#10 降为 P3。
- 工作量：L（3—4 天：map i18n 全文件 + cards 壳/桥接 + explorer 重组都是实质改动）。
- 风险：三视图各自为生态（cards 40+ 组件、map 1557 行），改动必须小步并逐视图验证；studio ST 门禁涉及 `src/components/studio` 时才触发，graph 不在其列，但 `nav-alignment.spec.ts`/`golden-path.spec.ts` 可能触及 `graph-view-switch` testid——保持 testid 不变。`fetchMapGeoJSON` 数据契约不动。Cards 主题引擎只改 preset 选择点，不动引擎。
- 顺序：#4（护栏违规最小改动）→#3→#1→#2→#5→#7→#6→#8/#9→#10。

## P11 — /codesets/[id]/runs/[runId]

### 页面使命、用户任务与源码证据

单次生成运行（Generation Run）的详情与操作页：查看运行状态/工作流步骤/请求配置/关联产物；执行重试或取消；跳转到最新产物。

证据链：入口 `src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx`（228 行，client）——`api.generation.get(runId)`（`pending/planning/running/validating` 时 3s 轮询，与 P08 同档）、`api.artifacts.list(projectId, {page:1,page_size:20})` 客户端过滤 `generation_run_id === run.id`；mutation `api.generation.retry/cancel`（`canRetryRun/canCancelRun` 门控，isLoading 防重）；子组件全部来自 `codesets/[id]/_components.tsx`（与 P08 共享：`StudioTopNav`/`RunSummaryBanner`/`WorkflowStepTimeline`/`ArtifactListCard`/`ResolvedReferencesIndicator`）。

### 值得保留的设计语言与交互资产

- 与 P08 同宗的卡片解剖（`ui/Card` + `border-black/[0.07] shadow-sm`）——Studio 子页族视觉一致。
- 状态徽章三件套（mode/status/target）+ RunSummaryBanner 的信息分层清楚。
- 重试/取消按状态机门控（不可用时 disabled）而非隐藏，状态语义诚实。
- 缺 run 时 `EmptyState` + 返回 codeset CTA，恢复路径明确。

### UI 问题

- `request_config` 的 `<pre>` 又是 `bg-slate-950` 暗块（与 P08 同族，待 `CodeBlock` token 统一）；JSON 无语法高亮、无折叠，长 config 可读性差。
- 三张 meta 卡（source_job_id/fingerprint/updated_at）值全部 `break-all`——fingerprint 折行后几乎不可读；且三卡全等宽等高，把"更新时间"这种短值与 64 位指纹同等对待。
- 操作按钮区（retry/cancel）位置在 Banner 与主栅格之间，cancel 用 `variant="destructive"` 近红——但它经常处于 disabled 态，红灰混杂的语义不清。
- 布局 `xl:grid-cols-[1.05fr_380px]`：右栏 380px 放产物列表与 meta，1280px 以下单列堆叠时产物列表沉到工作流时间线之下，优先级倒挂（用户最关心的"产出了什么"排第三）。

### UX 问题

- **关联产物静默截断**：`api.artifacts.list` 只拉第一页 20 条再客户端过滤——该 run 的产物若排在 20 条之外（老 run、多产物项目），右栏显示"暂无产物"且无任何提示。这是数据完整性问题，不是筛选问题。
- **取消运行无确认**：`cancelRunMutation.mutate` 一键即发（虽 disabled 门控，可用态下误触即终止运行）；retry 同理但代价低。
- 轮询进行中无可见的"实时刷新中"指示（数据静默更新，步骤状态跳动）。
- `ArtifactListCard` 点击进 P08——返回时浏览器回到 runs 页但轮询已重建，无状态保持问题（可接受）。
- run 处于终态（success/failed/cancelled）后页面无"下一步"引导（如"查看产物"/"基于此 run 再生成"）。

### 桌面与移动端升级蓝图

桌面：主栅格保持，但把"关联产物"卡提升到左列时间线之上（产物优先于过程）；meta 三卡合并为一行三格的定义列表。移动（<xl）：顺序应为 状态 Banner → 操作 → 产物 → 时间线 → 请求配置（可折叠）；`pre` 横向滚动。

### a11y

- retry/cancel 按钮 disabled 原因用可见说明节点（按钮旁 `text-xs` 说明）+ `aria-describedby` 关联——不用原生 `title`（键盘/触屏不可达）。
- 轮询更新的区域（WorkflowStepTimeline）加 `aria-live="polite"` 节制播报（步骤状态变化），避免静默。
- `pre` JSON 块的 a11y 处理与 P08 实施表 #4 的 `CodeBlock` 共享件对齐：`tabIndex={0} role="region" aria-label`。

### 可感知性能

- 骨架与成品同构（头部条+banner+双栏），好；轮询 invalidate 精确（run + runs + artifacts）。
- 关联产物完整性方案已按 `artifacts.ts` 真实签名定稿（见实施表 #1）：前端翻页拉全后过滤，不再依赖"放大 page_size 赌总量"；后端过滤参数属**后端请求**，与前端 v1 并行不悖。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx` | 关联产物查询修复（已读 `src/lib/api/domains/artifacts.ts:5—13` 确认签名仅 `page/page_size`、响应含 `total`，**无 run 过滤参数**）：v1 前端翻页拉全——首页响应得 `total` 后并行拉取剩余页，再按 `generation_run_id` 客户端过滤（产物量级为项目级，页数有限；复用 P05 `listAllProjectPages` 同款循环模式）；产物卡下注明数据完整性口径。**后端请求**：`GET /projects/{id}/artifacts` 增加 `generation_run_id` 过滤参数，落地后前端改回单页查询 | 消除静默截断造成的数据假象 | 无（v1 纯前端）；后端请求已登记 |
| 2 | `src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx` | 取消运行加确认（复用 P04 #2 `ConfirmDialog`：说明"将终止当前运行，已产生的中间结果保留/丢弃"按实际语义写）；retry 免确认 | 不可逆操作防误触 | P04 #2 |
| 3 | `src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx` | 右栏产物卡移到左列顶部（产物优先）；meta 三卡改单行定义列表；fingerprint 改 `font-mono text-xs` + `truncate` + `title` 全文 + 点击复制 | 信息优先级修正；指纹可读 | 无 |
| 4 | `src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx` | `request_config` 暗块走 P08 #4 `CodeBlock` 共享件，JSON 语法高亮用仓库已有 `prism-react-renderer`（`language="json"`，`package.json:104`）；`tabIndex/role/aria-label` 齐备 | 暗面 token 统一；键盘可读 | P08 #4；prism-react-renderer（已在依赖） |
| 5 | `codesets/[id]/_components.tsx`（`RunSummaryBanner`） | "轮询中"微指示固定放进 `RunSummaryBanner`（小圆点脉冲 + `aria-live` 区域说明），不放页头；`WorkflowStepTimeline` 状态变化区 `aria-live="polite"` | 实时性可感知；指示归属信息本体 | 注意与 P08 共用组件的外溢 |
| 6 | `src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx` | 终态 run 页面底部加"下一步"区（查看最新产物主按钮已有——失败态补"查看日志/重试"引导） | 任务流闭环 | 无 |
| 7 | `src/app/(dashboard)/codesets/[id]/runs/[runId]/page.tsx` | retry/cancel 的 disabled 态在按钮旁渲染可见原因节点（`text-xs`，i18n）并以 `aria-describedby` 关联按钮 | 状态可理解；全通道可达 | `messages/*.json` |

### 可量测验收标准

1. 构造关联产物 >20 条（或落在首页之外）的 run：产物卡必须显示**全部**关联产物——断言渲染条数等于翻页拉全后按 `generation_run_id` 过滤的总数（以 `total` 为准逐页拉取），不得再出现"暂无产物"假象；后端 `generation_run_id` filter 落地（后端请求）后，同一断言在单页查询下复验。
2. 取消运行必须先经确认 dialog；确认后才发请求；运行中按钮 `isLoading`。
3. 运行态页面有可见的刷新中指示；步骤状态变化时读屏按 `aria-live` 节制播报。
4. fingerprint/job id 一行截断显示、悬浮见全文、点击复制成功。
5. 移动 375：产物卡排在时间线之前；`pre` 块横向可滚不撑破布局。
6. 轮询在 run 进入终态后停止（Network 面板确认无持续 3s 请求）。

### 优先级、工作量、风险与顺序

- 优先级：P1（#1 数据完整性、#2 确认模式）；其余 P2。
- 工作量：M（0.5—1 天）。
- 风险：`_components.tsx` 与 P08 共享，#5 的外溢需同步验证 P08；轮询条件不可改坏；`canRetryRun/canCancelRun` 状态机不动。回归面：Studio 生成流 e2e/ST（`studio-st` 目录有生成相关用例，改动后跑 `test:st:smoke`）。
- 顺序：#1→#2→#3→#4→#5→#6/#7。

## P12 — /codesets/[id]/space

### 页面使命、用户任务与源码证据

项目空间（Space）的只读预览：浏览 codeset 空间内全类型文件（md/csv/图/图片）；上传、删除；查 Lexicon 词表；经"编辑"深链跳到 `/studio` 做真正的修改。

证据链：入口 `src/app/(dashboard)/codesets/[id]/space/page.tsx`（17 行）→ `_components/SpaceStudioView.tsx`（87 行）——与 `/studio`（P27）**共用同一个 `StudioShell`**，钉死参数：`initialScope={kind:'codeset', projectId}` + `lockScope` + `readOnly` + `allowDelete` + `allowUpload` + `hideAi`，`onRequestEdit` 跳 `/studio?space=<projectId>&path=<path>`；页首有一条 12px 的"项目空间 · 只读预览"说明栏 + Lexicon 开关；`SpaceLexiconPanel` 侧栏；向 `useCodyPageContextStore` 注入 codeset + 当前 `space_file` 上下文。旧自建 `SpaceShell.tsx`（575 行）已退役但仍在仓库。父壳为 `codesets/[id]/layout.tsx`（与 P07 共用同一壳，`isFullContentPage` 隔离滚动）。

### 值得保留的设计语言与交互资产

- "同一个 StudioShell 钉参数复用"是教科书级的壳复用——Space 与 Studio 不可能产生视觉分叉，维护单点。
- 只读语义有显式入口横幅（虽然弱），编辑路径明确（单跳 `/studio` 深链，`enableDeepLink` 在 P27 已验证）。
- Cody 页面上下文随选中文件实时注入（`PageResource[]`），AI 对话能拿到"我在看哪个文件"。
- `hideAi` + `readOnly` + `allowUpload/allowDelete` 的细粒度能力开关组合合理：只读指"不改内容"，但允许管理文件。

### UI 问题

- **只读横幅过弱**：`text-[12px] text-gray-500` 一行小字，是整个页面唯一的"这里不能改"声明——用户进来看不出与 `/studio` 的区别，点编辑前都可能以为能改。应升级为有图标、有对比度的 info bar。
- Lexicon 开关按钮选中态（`border-blue-200 bg-blue-50 text-blue-700`）与未选态对比合适，但"Lexicon"裸词无 i18n（`Lexicon` 硬编码英文，无 `t()`）。
- `SpaceLexiconPanel` 与 StudioShell 右侧面板叠加时层级关系依赖各自实现，无统一 z-index 约定。
- 页首栏与父壳顶栏（P07 工作区壳）形成双行 chrome（壳 tab 行 + 只读说明行 + StudioShell 自身工具行可能三行）——垂直空间被 chrome 吃掉。

### UX 问题

- **"只读"与"可上传/可删除"的语义张力**：横幅写"只读预览"，但允许上传和删除文件——对"只读"的直觉理解是"什么都不能动"。文案应精确化为"内容编辑在 Studio 进行；文件管理（上传/删除）可直接用"。
- `onRequestEdit` 跳转是整页路由切换（`/studio?space=...`），用户失去 Space 浏览位置；返回时 StudioShell 状态（选中文件/滚动）依赖深链恢复（`enableDeepLink` 支持 path，可接受，但滚动位置不保证）。
- 旧 `SpaceShell.tsx`（575 行）仍留在仓库——死代码，增加后续维护者的误改风险（本评审不删代码，但登记清理）。
- 删除操作的确认现状（已读源码确认）：`StudioShell` 的 `onDelete` 本身直发 `store.remove`（`StudioShell.tsx:458—466`），但 Space 实际消费的 `src/components/studio/FileTree.tsx` 在删除前要求**行内二次确认**（`confirmDeleteId` 态 + 行内"确认删除"按钮）——删除不是一键即发。需改进的是确认语言与全站 `ConfirmDialog` 不一致（行内小字 vs dialog），而非"没有确认"。
- 上传路径（已读源码确认）：`onUpload` 仅在 `store instanceof SpaceStudioStore` 时生效（`StudioShell.tsx:476—484`）——Space 页（codeset scope）正是该实现，上传真实可用；其他 scope 下 `allowUpload` 即使为 true 也会静默无效，这是壳层的一个隐式约束。
- 移动端：StudioShell 是桌面工作台布局（左树右预览），Space 继承同样的移动态问题（树挤压视口，与 P09 同族）。

### 桌面与移动端升级蓝图

桌面：只读横幅升级为 info bar（图标 + "只读预览 · 编辑在 Studio" + 说明文）；`StudioShell` 新增 `toolbarActions?: ReactNode` 扩展槽，`SpaceStudioView` 经该槽把 Lexicon 触发器放进工具行（消除双行 chrome）。移动（<md）：与 P27 Studio 的移动策略绑定——Space 只读态至少保证树抽屉化 + 预览全宽（复用 P09 #3 的 `hf/ResponsivePaneDrawer`）；Lexicon 改底部抽屉（同一件）。

### a11y

- Lexicon 开关补 `aria-pressed` 与 `aria-controls`（指向 panel id）；按钮文本 i18n。
- 只读 info bar `role="note"` 或 `aria-label` 明确语义。
- 树/预览的键盘行为继承 StudioShell（P27 深评时统一处理；Space 评审只登记继承关系）。

### 可感知性能

- Space 与 Studio 共享 chunk（同一个 StudioShell dynamic import），从 Space 跳 Studio 无二次下载——"编辑"跳转的实际成本接近零，这是深链方案的最大性能红利，应在验收中量化确认。
- Lexicon 面板按需渲染（`lexiconOpen &&`），好。
- readOnly 的写入面与预加载（已读源码确认）：`commit` 在 `readOnly` 时直接短路（`StudioShell.tsx:236`），`saveNow`/`flushSave` 同样早退（`:343`、`:352`）——只读态下任何内容写入路径都是关闭的，语义可靠。预加载方面：编辑器与查看器是同一批组件（CanvasPane 按类型挂载，无独立"编辑包"可省）；唯一的浪费是 `fetchStudioVisionCapability()` 在挂载时无条件发请求（`:162—174`），Space 页 `hideAi` 时这次 AI 能力探测是多余的。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/codesets/[id]/space/_components/SpaceStudioView.tsx` | 只读横幅升级：图标 + 主文案"只读预览"+ 次文案"内容编辑请点文件「编辑」跳 Studio；上传/删除文件可直接进行"（i18n key 化），视觉升到 info bar 级（`bg-blue-50/60 border-blue-100 text-blue-900` 浅蓝信息条） | "只读但可上传/删除"的语义精确化；发现性 | `messages/*.json` |
| 2 | `src/app/(dashboard)/codesets/[id]/space/_components/SpaceStudioView.tsx` + `src/components/studio/StudioShell.tsx` | `StudioShell` 新增 `toolbarActions?: ReactNode` 扩展槽；`SpaceStudioView` 经该槽把 Lexicon 触发器放进工具行；Lexicon 按钮补 `aria-pressed`/`aria-controls` + 文案入 i18n | 消除双行 chrome；a11y 与 i18n 基线 | StudioShell 改动随 P27 批次（ST 门禁） |
| 3 | `src/app/(dashboard)/codesets/[id]/space/_components/lexicon/SpaceLexiconPanel.tsx` | 面板容器化：与壳右栏统一的宽度/层级/ESC 关闭/焦点返回 | 浮层秩序（与 P10 #5 同族） | 无 |
| 4 | `src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx` | 死代码清理（已验证：`grep "import.*SpaceShell"` 全仓零引用，仅注释提及）：直接删除该 575 行旧壳；删除后顺带检查其私有依赖（`editors/`、`workspace/`、`_hooks/use-stored-padding`）的剩余使用方并一并清理；相关注释同步更新 | 防误改、减认知负担 | 无（零引用已验证）；单独小 PR |
| 5 | `src/components/hf/ConfirmDialog.tsx`（P04 #2 新建共享件）+ `src/components/studio/FileTree.tsx` | 删除确认语言统一：已确认 FileTree 行内二次确认（`confirmDeleteId`）存在——统一改用 `ConfirmDialog`（dialog 档），不新增第四种确认模式；同时 `fetchStudioVisionCapability()` 在 `hideAi` 时跳过 | 危险操作确认语言统一；消除 hideAi 下的多余请求 | P04 #2；P27 批次执行壳侧改动 |
| 6 | `src/app/(dashboard)/codesets/[id]/space/_components/SpaceStudioView.tsx` | 移动态：树抽屉化（复用 P09 #3 的 `hf/ResponsivePaneDrawer`）；Lexicon 底部抽屉（同一件） | 移动可用性 | P09 #3（`ResponsivePaneDrawer`） |

### 可量测验收标准

1. 只读横幅在任何主题下对比度 ≥4.5:1，文案准确区分"内容只读"与"文件可管理"；Lexicon 按钮文案随 locale 切换。
2. 从 Space 点"编辑"跳 `/studio?space=<id>&path=<path>`，Studio 打开后自动选中同一文件（深链生效）；Network 无重复下载 StudioShell chunk。
3. 删除文件操作经 `ConfirmDialog` 确认（P04 #2 共享件）：dialog 出现、取消不发请求、确认才执行删除。
4. 移动 375：树以抽屉开合，预览全宽可读；Lexicon 面板不遮挡主内容、可 ESC/下滑关闭。
5. Lexicon 开关 `aria-pressed` 状态正确，键盘可达；面板关闭后焦点回到开关按钮。
6. 全仓 `grep SpaceShell` 仅剩本页引用（旧 575 行壳删除后验证）。

### 优先级、工作量、风险与顺序

- 优先级：P2（页面薄、风险低；#1 语义精确化与 #4 死代码最有价值）。
- 工作量：S—M（0.5—1 天；#6 视移动抽屉复用度）。
- 风险：StudioShell 是共享重组件，本页只做调用侧改动（#1/#2/#6），壳本体改动留给 P27 批次，避免外溢；死代码删除单独 PR。回归面：Space 浏览/上传/删除/编辑跳转手工矩阵。
- 顺序：#1→#2→#3→#5（随 P27）→#6→#4。

## P13 — /diagram-sets

### 页面使命、用户任务与源码证据

"我的图"列表（scope=mine，不混公共内置样例）：浏览/搜索/筛选/排序图集；卡片预览（抽屉）；圈选提取范式；聚合展示 codeset Space 里的图文件。

证据链：入口 `(dashboard)/diagram-sets/page.tsx` 一行 re-export → `src/modules/diagram-sets/pages/list-page.tsx`（163 行）——`useDiagramSets`（`@/components/draw/hooks`，scope:'mine'，pageSize:200）；`useDiagramSetsQuery`/`useDiagramSetsFacets`（`_components/`）；渲染 `FilterRail` + `DiagramSetsToolbar` + `DiagramSetsFilterChips` + `DiagramMasonry`/`DiagramSkeletonMasonry`（瀑布流）；详情走 `DiagramDetailDrawer`（抽屉，非跳 P14）；`SpaceDiagramSection` 聚合 `api.space.listMyFiles({kinds:'graphviz,drawio,excalidraw,d2,svg', page_size:50})`；圈选浮动条 → `/paradigms/draft?assets=…`（与 P05/P15 第三处同构）；错误态带重试按钮。

### 值得保留的设计语言与交互资产

- scope=mine 的清晰定位（不混内置），空态 `EmptyMine` 区分"无图"与"Space 有图文件"两种引导。
- 错误态有重试按钮（`refetch`）——比 P05 的错误处理完整。
- 瀑布流骨架（`DiagramSkeletonMasonry`）与成品同构；筛选 rail/chips/工具栏与 codesets 页族同语言。
- 圈选→范式提取的跨模块动线与 codesets/doc-collections 对齐（同一套 `?assets=` 协议）。

### UI 问题

- **瀑布流（Masonry）的阅读顺序**：多列瀑布流 DOM 顺序与视觉顺序不一致（按列填充），键盘/读屏用户得到的顺序错乱；缩略图高度不一导致行间不对齐是风格的一部分，但需声明合理的 a11y 替代（列表视图切换或 `role="feed"` + 明确顺序）。
- 页面高度 `h-[calc(100vh-3.5rem)]` 与 FilterRail `max-h-[calc(100vh-7rem)]` 双魔数（3.5rem/7rem），与 P05 同族的顶栏高度耦合。
- 错误块按钮手写（`rounded-lg bg-blue-600 px-3 py-1.5 text-white`）不走 `ui/Button`——手写按钮串问题族又一实例。
- 圈选浮动条与 P05/P15 是第三处复制（inline class 完全一致）——`SelectionActionBar` 共享件证据再加一条。
- `SpaceDiagramSection` 与主列表是两套卡片语言（图集卡 vs 文件行），同页出现需要明确的视觉分组标题与从属说明。

### UX 问题

- **两个详情面并存**：卡片点击开 `DiagramDetailDrawer`（快速预览），完整页是 P14——已读抽屉实现确认：进入 P14 的入口是抽屉底部常显 Link"打开完整编辑器"（只读态文案"查看详情"），入口存在性成立；但它是弱化的文本小链（`text-xs text-primary`），与旁边管理按钮权重倒挂。
- `pageSize: 200` 上限（已读 `src/components/draw/hooks/useDiagramSets.ts:56—96` 确认）：hook 把 `page/page_size` 透传给服务端、响应含 `total`——是分页 API，但列表页固定 `pageSize:200` 且没有翻页 UI，第 200 条之后的图集拿不到；仅计数文案会显示 `200 / 350` 这类 `N / total` 暴露差异。这是真实截断，需加"加载更多"累积分页（实施表 #4）。
- `SpaceDiagramSection` 固定 `page_size:50`，超出无提示。
- 圈选模式与 P05 相同问题：无模式横幅说明"点卡片=选择"。
- reindex 操作（`onReindex`）触发后 `setTimeout(refetch,1500)`——定时猜测而非状态驱动，可能拿到未完成的旧状态。

### 桌面与移动端升级蓝图

桌面：FilterRail（3）+ 瀑布流（9）骨架保持；提供瀑布流/列表视图切换（列表视图同时解决 a11y 顺序）。移动（<lg）：筛选入折叠面板（已有），瀑布流单列，圈选浮动条全宽（与 P05 蓝图一致）。

### a11y

- 瀑布流容器补 `role` 语义与顺序说明；卡片可聚焦且 Enter 打开抽屉。
- 视图切换（瀑布流/列表）`aria-pressed`。
- 抽屉（已读 `DiagramDetailDrawer.tsx` 源码确认）：基于 `ui/dialog`（radix）构建——焦点圈定、ESC 关闭、`aria-modal`、关闭后焦点返回触发卡全部由 radix 提供，语义完整；删除操作用的是原生 `window.confirm`（`doDelete`，`:88—100`），功能在但与全站 `ConfirmDialog` 方向不一致，且原生 confirm 会阻塞 JS 主线程。

### 可感知性能

- 瀑布流缩略图渲染引擎（GraphRenderer 级）成本高——卡片缩略图应静态化（后端缩略图或缓存 SVG，属性能方向建议，不虚构数据）。
- `api.space.listMyFiles` 与主查询并行，好；骨架同构。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/modules/diagram-sets/pages/list-page.tsx` | 圈选浮动条替换为 `SelectionActionBar` 共享件（P05 #4 新建），加模式横幅 | 三处复制的收编点 | P05 #4 |
| 2 | `src/modules/diagram-sets/pages/list-page.tsx` | 错误块按钮改 `ui/Button`；错误文案结构化（标题+详情+重试） | 手写按钮串收编 | 无 |
| 3 | `src/modules/diagram-sets/pages/_components/DiagramMasonryGrid.tsx` | 增加"瀑布流/列表"视图切换；列表视图保证 DOM 顺序=视觉顺序，容器固定 `role="list"`、条目 `role="listitem"` | 瀑布流 a11y 根治；语义定案 | 无 |
| 4 | `src/modules/diagram-sets/pages/list-page.tsx` | 分页补齐（服务端分页已确认透传 `page/page_size` 且响应含 `total`）：`useDiagramSetsQuery` 增加 `page`，列表底部固定"加载更多"按钮累积后续页（`page × 200` 递增拉取并累加渲染），不使用分页器 | 超长数据可达；累积浏览语义 | 无（API 已支持分页） |
| 5 | `src/modules/diagram-sets/pages/list-page.tsx` | reindex 后 `setTimeout(refetch,1500)` 改 React Query `refetchInterval` 轮询至状态就绪后停止并 invalidate 一次 | 状态驱动取代定时猜测 | `reindexDiagramSet` 返回语义 |
| 6 | `src/modules/diagram-sets/pages/_components/SpaceDiagramSection.tsx` | 超 50 条显示"+N 更多"提示与跳转（→ 各 codeset Space） | 聚合完整性 | 无 |
| 7 | `src/modules/diagram-sets/pages/list-page.tsx` | 高度魔数 token 化（`--topbar-h`），与 P05 #6 同一变量 | 去 3.5rem/7rem 双魔数 | `--topbar-h` 跨页 token（§6.2 已定案） |

### 可量测验收标准

1. 列表视图下键盘 Tab 顺序与视觉顺序一致；卡片 Enter 打开抽屉、ESC 关闭、焦点返回卡片。
2. 错误态按钮为 `ui/Button` 且重试成功恢复列表。
3. 图集数 >200 时：分页/加载更多可实际打开第 201 条及以后的图集卡；加载完成后计数与 `total` 完全一致（如 `350 / 350`），不存在"计数暴露了差异但数据不可达"的状态。
4. 圈选模式有横幅说明，浮动条为共享件（三页样式一致）。
5. reindex 后列表在状态就绪前显示卡片级 pending，不依赖 1500ms 猜测。
6. 移动 375：筛选面板可开合、瀑布流单列、圈选条不遮挡内容。

### 优先级、工作量、风险与顺序

- 优先级：P2（#1/#3 a11y 与共享件是重点；#4 需先确认）。
- 工作量：M（1 天）。
- 风险：瀑布流组件是图库门面，视图切换不能移除瀑布流（用户资产）；`useDiagramSets` 共享于 draw 模块多处，改分页语义需全仓查引用。回归面：图列表/抽屉/圈选/Space 聚合手工矩阵。
- 顺序：#2→#1→#4（确认后定）→#3→#5→#6→#7。

## P14 — /diagram-sets/[id]

### 页面使命、用户任务与源码证据

图集全屏详情：参数化预览（引擎源码 + 参数面板 + 实时渲染）；版本时间线（存档/恢复）；添加到 codeset；按 `can_edit` 区分读写。

证据链：入口 `(dashboard)/diagram-sets/[id]/page.tsx` re-export → `src/modules/diagram-sets/pages/detail-page.tsx`（375 行）——`api.diagramSets.get/versions`、`api.diagramSets.createVersion`（存档）、`api.workspace.bindDiagramSet`（添加到 codeset）；`GraphRenderer` + `ParamPanel`（`@/components/graph-renderer`）；`canEdit = diagram.can_edit ?? !isBuiltin`（公共图库非 owner 隐藏写操作，注释在案）；骨架三卡同构 + `EmptyState` 未找到态；`ParadigmSoulStrip variant="compact"`。

### 值得保留的设计语言与交互资产

- Source（编辑器）/Preview（渲染）双栏 + 参数面板 + 存档时间线的信息架构完整，是图集工作台的正确骨架。
- `canEdit` 门控 + 内置只读横幅 + 只读 Tag——权限语义显式化，非 owner 不会看到 403 按钮（注释里写明设计意图）。
- 存档时间线（当前点高亮 + 历史点可恢复）是清晰的版本心智模型。
- 加载骨架（头 + 双栏 + 底卡）与成品同构。

### UI 问题

- **源码编辑器是裸 `<textarea>`**（`bg-[#1e1e2e]` Catppuccin 暗底 + mono 字体）：无行号、无语法高亮、无缩进辅助——与 P09 的 CodeMirror、P16 的 Monaco 形成第三种编辑器体验；暗底 `#1e1e2e` 是全站第三种暗面色（另有 slate-950、gray-950）。
- "保存存档"的输入区是头部内联展开（input + 确认/取消），非 dialog——出现时挤压头部按钮行，移动端换行混乱。
- "添加到 Codeset"是 select 即时触发（`onChange` 即 `bindMutation.mutate`）——误选即绑定，无确认、无撤销入口（toast 只有成功/失败）。
- 恢复存档（`handleRestore`）直接覆盖 `userSource` 与全部参数——未保存的当前编辑瞬间丢失，无确认。
- 头部按钮行（返回 / 添加 / 保存）+ 引擎 Tag + 内置 Tag + 只读 Tag 在 1280px 下折行两次，垂直占用大。
- `minHeight: 420` 内联魔数。

### UX 问题

- **未保存编辑无保护**：改了一半的源码，点"恢复存档"或离开页面都没有 dirty 检查（beforeunload/确认）——编辑损失风险真实存在。
- 恢复存档清掉全部参数值（`setParamValues({})`）——恢复旧版本却丢当前参数调试结果，应保留或提示。
- 参数面板（ParamPanel）与源码是"前言注入"关系（`serializeParams` 拼接在源码前）——参数改了源码不体现，用户看不到生成的前言，调试困惑。
- bind 成功后 `setTargetCodeset('')` 复位 select——用户可以重复添加同一 codeset，无"已添加"状态。
- 只读态（非 owner/内置）下 textarea `readOnly` 但光标仍可进入选中——可接受（便于复制），但编辑区与预览区无"只读"水印区分。

### 桌面与移动端升级蓝图

桌面：双栏 Source/Preview（各 1fr），参数面板与存档上下排列；保存改 dialog（复用 `ui/dialog`，与全站一致）。移动（<lg）：固定用 `ui/Tabs` 在 Source/Preview 两个单面板间切换（与实施表 #7 一致）；头部按钮收成一行横滚。

```
桌面 ≥lg:                          移动 <md:
┌───────────────────────────┐     ┌────────────────────┐
│ header (名/Tag/按钮行)     │     │ header 折行/横滚    │
├──────────────┬────────────┤     ├────────────────────┤
│ Source       │ Preview    │     │ [源码|预览] tab     │
│ (暗色编辑区)  │ (渲染)      │     │ (单面板全宽)        │
├──────────────┴────────────┤     ├────────────────────┤
│ 参数面板                   │     │ 参数面板            │
├───────────────────────────┤     ├────────────────────┤
│ 存档时间线                 │     │ 存档时间线          │
└───────────────────────────┘     └────────────────────┘
```

### a11y

- `<textarea>` 需关联 `label`（当前只有面板标题"Source"，无 `htmlFor`/`aria-label`）。
- 存档恢复按钮须经确认 dialog（dirty 时强制）；"添加到 Codeset"select `aria-label` 已有但即时触发模式本身需改（先选后按确认）。
- 只读态向读屏宣告（`aria-readonly` 已由原生 readOnly 提供，好；加可视 Tag 已有）。
- 参数面板（已读 `src/components/graph-renderer/param-panel.tsx` 源码确认）：组折叠按钮缺 `aria-expanded`/`aria-controls`；每个参数有 `<label>` 文本但**未与控件关联**（无 `htmlFor`/`id`）；boolean 开关是 `<button>` 但无 `aria-pressed`；color 类型的文本输入无任何格式校验（非法 hex 会被直接写进源码前言）。键盘层面原生 select/input/range 可用，问题集中在 ARIA 与校验。落点：`ParamGroupPanel` 折叠按钮补 `aria-expanded`/`aria-controls`；`ParamInput` 的 label 与控件用 `htmlFor`/`id` 关联（`id={`param-${group.id}-${param.key}`}`）；boolean 按钮补 `aria-pressed`；color 文本输入加 hex 校验与错误提示（`aria-invalid` + 错误文本）。

### 可感知性能

- GraphRenderer 随 `renderedSource` 每次击键重渲染——大图源码输入会卡，定为 350ms 防抖（实施表 #1）。
- 双查询并行 + 骨架同构，好；版本列表通常短，无虚拟化需求。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/modules/diagram-sets/pages/detail-page.tsx` | 预览防抖固定 **350ms**：`renderedSource` 经 350ms 防抖再喂 GraphRenderer | 击键级重渲染卡顿；阈值定案不再浮动 | 无 |
| 2 | `src/modules/diagram-sets/pages/detail-page.tsx` | "添加到 Codeset"改两段式：select 选择 + **显式确认按钮**（`ui/Button`）才发起 bind；成功后目标 codeset 显示"已添加 ✓"而非复位 | 防误触；结果可见 | 无 |
| 3 | `src/modules/diagram-sets/pages/detail-page.tsx` | dirty 保护：`userSource`/`paramValues` 与最近存档有差异时，恢复存档/离开页面前确认（恢复用 `ConfirmDialog`；离开用 beforeunload） | 编辑损失防护 | P04 #2 |
| 4 | `src/modules/diagram-sets/pages/detail-page.tsx` | 恢复存档同时恢复 `template_body` 与 `theme_config.params`（版本记录里两者本是一体）；恢复后 toast 明示"已恢复到 vN（含参数）" | 存档语义完整；不发生"源码旧、参数新"的错配 | 无 |
| 5 | `src/modules/diagram-sets/pages/detail-page.tsx` | 保存存档改 `ui/dialog` 弹窗（命名输入 + 确认/取消），头部只留一个触发按钮 | 头部不挤压；dialog 语言统一 | `ui/dialog`（已有） |
| 6 | `src/modules/diagram-sets/pages/detail-page.tsx` | `<textarea>` 补 `aria-label`（v1 保留 textarea）；暗底色 `#1e1e2e` 纳入 `--code-bg` 暗面 token 决策（P08 #4 `CodeBlock`） | a11y 基线；token 收敛 | 无 |
| 7 | `src/modules/diagram-sets/pages/detail-page.tsx` | 移动态 Source/Preview tab 切换（`ui/Tabs`）；`minHeight:420` 去内联魔数 | 小屏可用 | P08 已验证 ui/Tabs 语义 |

### 可量测验收标准

1. 连续输入源码时预览每 350ms 最多刷新一次，输入无卡顿感知。
2. "添加到 Codeset"必须经确认动作才发起 bind；成功后可看到目标 codeset 已添加状态；重复添加被阻止或提示。
3. 有未保存修改时点"恢复存档"弹确认；确认后源码与参数（`theme_config.params`）一体恢复到该存档版本，并 toast 明示"已恢复到 vN（含参数）"。
4. 保存存档经 dialog 完成；dialog 焦点圈定、ESC 关闭；成功后版本列表出现新"当前"。
5. 移动 375：源码/预览 tab 切换正常，无横向双栏挤压；头部按钮不溢出。
6. textarea 有 `aria-label`；只读态下修改控件全部 disabled 且有只读 Tag。

### 优先级、工作量、风险与顺序

- 优先级：P1（#2/#3 防误触与编辑损失）；#1/#5/#7 P2；#6 编辑器统一 P3（独立任务）。
- 工作量：M（1—1.5 天，不含 #6 编辑器替换）。
- 风险：`canEdit` 兜底语义（`?? !isBuiltin`）不动；`serializeParams` 前言注入逻辑不动；GraphRenderer 引擎族不动。回归面：图集详情/存档/bind 手工矩阵 + draw 模块相关 vitest。
- 顺序：#2→#3→#4→#1→#5→#7→#6。

## P15 — /doc-collections

### 页面使命、用户任务与源码证据

文档资料库（默认 collection 的平铺视图）：搜索/标签/来源/可见性筛选与排序；行式列表浏览 + 预览轨；圈选提取范式。

证据链：入口 `(dashboard)/doc-collections/page.tsx`（179 行）——三查询（`api.docCollections.list` 解析默认 collection → `listDocuments` + `listTags`）；状态中枢 `_components/use-doc-library.tsx`（过滤掉 space 画像卡文档 `isProfileCardName`、TAG_NOISE 降噪、facet 计算、PAGE_SIZE 分批 `loadMore`）；子组件 `DocFilterRail/DocToolbar/DocFilterChips/DocLibraryRow/DocPreviewRail`；行内两动作：`onPreview`（预览轨）与 `onOpen`（跳 P16）；圈选浮动条 → `/paradigms/draft`；错误态带重试。

### 值得保留的设计语言与交互资产

- 资料库语义完整：搜索 + 标签 facet + 来源/可见性过滤 + 排序 + 分批加载，且画像卡文档被显式过滤（避免系统产物污染人的资料库）。
- 空态细分（搜索无结果/标签无结果/库为空）+ "清除筛选"出口；加载骨架行（`DocRowSkeleton`）与成品行同构。
- 预览轨（DocPreviewRail）让"快速看一眼"不必进详情——浏览与沉浸两级阅读分离正确。
- 错误态带重试（与 P13 同级的好实践）。

### UI 问题

- **自定义全局类回潮**：`paper-list`/`pwc-empty`/`chip-clear`/`load-more`/`doc-collection-index-grid` 全是 globals.css 级自定义类（与 `.form-input` 同族），行列表的视觉不在 Tailwind/token 体系内，改主题要追两处。
- 预览轨 + 筛选轨 + 列表三列（lg 起）在 1280px 下主列表被挤到 <500px，行内标签换行严重；预览轨无宽度调节。
- `load-more` 按钮居中单列，与列表的行式语言不融合（像外挂按钮）。
- 圈选浮动条是第三处复制（与 P05/P13 完全相同的 inline 实现）。
- 筛选 rail 顶部"筛选/Clear N"行是手写小字按钮，与 FilterRail 组件（P05 用的共享件）不同源——两套筛选轨并存（hf/FilterRail vs DocFilterRail）。

### UX 问题

- **行的两个动作（预览/打开）语义需要学习成本**（已读 `doc-library-row.tsx` 源码确认）：预览 = 整行 `onMouseEnter`/`onFocus` 即触发（悬停/聚焦即预览，非点击）——鼠标扫过列表就刷新预览轨，非用户主动选择；打开 P16 = 缩略卡（`role="button"` + Enter 可达）或标题 `onClick`——**标题本身无 `role`/`tabIndex`，键盘用户无法从标题打开**。
- 预览轨与列表选择无 URL 同步——刷新后选中文档丢失（预览状态不入 URL/search）。
- 分批 `loadMore` 与筛选重置（已读 `use-doc-library.tsx:131—143` 源码确认）：`activeTags/activeVis/search/sort/source` 任一变化都会把 `visible` 重置回 `PAGE_SIZE`——"筛选后只看到第 2 批"的问题不存在；预览选中还会自动回落（feed 变化后自动选中首条）。
- 圈选模式与 P05 存在相同问题：无模式横幅告知"现在点卡片是选择"。
- 文档卡显示字数/更新时间等 meta（DocLibraryRow），行密度与信息优先级需在实施时逐字段定夺（本页保持现状评价：meta 合理）。

### 桌面与移动端升级蓝图

桌面：筛选轨（sticky）+ 列表 + 预览轨三列；预览轨可加宽/收起（`react-resizable-panels` 已在依赖）。移动（<lg）：筛选入折叠面板（已有）；预览改整页抽屉（底部升起，占屏 85%）而非右轨。

### a11y

- 预览轨 `role="complementary"` + `aria-label`；关闭按钮焦点返回触发行。
- 行动作（预览/打开）键盘可达且语义区分（`aria-label="预览 X"/"打开 X"`）。
- `load-more` 按钮 `aria-live` 区域更新公告新加载条数。
- 筛选 chips（已读 `doc-filter-chips.tsx` 源码确认）：chips 是"点击移除该筛选"的删除按钮（`chipX` 图标 `aria-hidden`），可访问名只有筛选值文本——读屏用户不知道点击会移除，需补 `aria-label="移除筛选：X"`；行内标签 chip（`doc-library-row.tsx`）有选中 class `sel` 但无 `aria-pressed`。

### 可感知性能

- 三查询有依赖链（collection id → documents/tags）——首屏两次串行等待；可缓存默认 collection id（React Query staleTime 拉长）减少串行。
- 分批渲染已控 DOM 规模；标签 facet 全量计算（client）在文档量大时成本可接受（几百级）。
- 预览轨内容渲染按需（选中才渲染），好。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/doc-collections/page.tsx` | 圈选浮动条替换为 `SelectionActionBar` 共享件 + 模式横幅 | 三处复制收编 | P05 #4 |
| 2 | `src/app/(dashboard)/doc-collections/_components/*.tsx` + `src/app/globals.css` | `paper-list`/`pwc-empty`/`chip-clear`/`load-more` 等自定义类迁移为组件内 Tailwind utilities；`globals.css` 中的兼容别名仅保留至全部调用方迁完后删除 | 主题单点可控（`.form-input` 同族根治）；迁移路径单一 | 无 |
| 3 | `src/app/(dashboard)/doc-collections/page.tsx` | 预览选中入 URL（`?doc=<id>`，`router.replace` scroll:false），刷新/分享可恢复 | 浏览现场保持 | 无 |
| 4 | `src/app/(dashboard)/doc-collections/_components/doc-preview-rail.tsx` | 预览轨：移动端改底部抽屉（占屏 85%、ESC/下滑关闭）；桌面端宽度可调（`react-resizable-panels`） | 移动可用；桌面不挤列表 | `react-resizable-panels`（已在依赖） |
| 5 | `src/app/(dashboard)/doc-collections/_components/doc-library-row.tsx` | 行动作语义化（已确认现状：预览是 hover/focus 触发、标题 `onClick` 无键盘可达）：预览改"点击行/缩略卡"主动触发（hover 不再刷新预览轨）；标题加 `role="button" tabIndex={0}` + Enter 打开；标签 chip 补 `aria-pressed` | 预览成为主动行为；两级阅读键盘可达 | 无 |
| 6 | `src/app/(dashboard)/doc-collections/_components/doc-filter-chips.tsx` | 筛选 chips 补 `aria-label="移除筛选：<值>"`（已确认现状为可访问名只有值文本、移除语义不传达）；`visible` 重置已确认存在（`use-doc-library.tsx:131—133`），无需改动 | 移除语义读屏可达 | 无 |
| 7 | `src/app/(dashboard)/doc-collections/page.tsx` | 默认 collection 解析缓存：该查询固定 `staleTime: 10 分钟`（默认 collection 几乎不变），消除每次进页的串行等待；不用 sessionStorage | 首屏感知；实现最简 | 无 |

### 可量测验收标准

1. 预览选中文档后 URL 出现 `?doc=`，刷新后预览轨自动恢复同一文档。
2. 移动 375：预览以底部抽屉呈现，可 ESC/下滑关闭；筛选面板可开合。
3. 圈选模式横幅可见，浮动条与 P05/P13 样式一致（共享件）。
4. 筛选条件变化后列表从第一批重新开始展示（无"筛完只剩第 2 批"）。
5. 键盘：行 Enter=预览、`o` 或明确按钮=打开；load-more 触发后有新条数公告。
6. `globals.css` 中 `paper-list` 等类仅剩兼容别名，组件内不再直接引用。

### 优先级、工作量、风险与顺序

- 优先级：P2（#1/#2/#4 是主体）。
- 工作量：M（1—1.5 天）。
- 风险：画像卡过滤逻辑（`isProfileCardName`）不可误伤；三查询依赖链不可改环；`paper-list` 视觉回归需截图对比。回归面：资料库浏览/筛选/预览/圈选手工矩阵。
- 顺序：#1→#2→#6→#5→#3→#4→#7。

## P16 — /doc-collections/[documentId]

### 页面使命、用户任务与源码证据

单文档沉浸阅读 +（owner）编辑：三栏阅读器（大纲/正文/右轨）；owner 可改标题、编辑源码（Monaco）、自动标签、跑 agent 提取；非 owner 只读。

证据链：入口 `(dashboard)/doc-collections/[documentId]/page.tsx`（240 行）——`api.documents.get/update`、`api.documents.runExtraction`；渲染 `_components/document-reader-workspace.tsx`（与 P07 Profile 阅读器同族：大纲滚动同步、阅读偏好持久化、双栏可折叠）+ `document-rails.tsx`（Owner/ReadOnly 双轨）+ `MarkdownSourceEditor`（Monaco，`dynamic ssr:false`）；保存状态机（`idle/saving/saved/error` + `SaveStatusPill`）；`isOwner = currentUserId === doc.owner_id` 决定 `viewMode` 能否切 edit、右轨内容与标题可编辑性。

### 值得保留的设计语言与交互资产

- 阅读器与 P07 Profile 共用一套滚动同步/偏好体系（`markdown-headings`/`markdown-scroll-sync` 同族库）——阅读体验跨页一致。
- owner/非 owner 双轨（编辑工具 vs 信息轨）权限边界清晰；`viewMode` 对非 owner 强制 'read'。
- 保存状态机外露为 Pill（idle/saving/saved/error）——保存透明度好。
- 加载骨架三栏同构；not-found EmptyState 带返回资料库 CTA。

### UI 问题

- **标题输入框不可见**：`border-none bg-transparent p-0 outline-none`——owner 面对一个没有输入框外观的标题，无从得知可点可改（无 hover 态、无铅笔图标暗示）。
- 右轨宽度 360px + 大纲 260px 固定栅格（`grid-cols-[260px_1fr_360px]`），1280px 下正文 <660px，长行代码/表格挤；且无 P07 那样的文章最大宽约束（正文铺满）。
- `SaveStatusPill` 尺寸小，saved→idle 2s 自动回落——"已保存"证据转瞬即逝，用户可能反复确认。
- Monaco 编辑区 `height="calc(100vh - 11rem)"` 魔数；编辑器与阅读区切换（viewMode）无过渡。
- 骨架三栏 `grid-cols-[260px_1fr_360px]` 固定像素——小屏骨架溢出（`overflow-hidden` 兜住但仍错）。

### UX 问题

- **标题 blur 即保存**：`handleTitleBlur` 直接 mutate——误触输入框后点别处也会触发写请求（若改了内容）；无 dirty 比对之外的撤销路径（改错标题只能手动改回）。
- 阅读/编辑切换（ViewModeSwitch）无未保存提醒——Monaco 的 `onChange` 是即存还是手动保存取决于 `handleEditorChange/handleEditorSave`（page 内 `liveMarkdown` 本地态 + 显式 save）；若用户编辑中切走，提示链依赖 saveStatus——需要 dirty 保护。
- 非 owner 右轨（ReadOnlyDocumentRail）信息深度如何由实现决定（tags/元信息）；owner 右轨（自动标签、agent 提取）功能密度高，`countModules(doc)` 计数徽章。
- `runExtraction` 是异步 agent 运行，但实现是 `await` 完才算 saved——长任务下页面无进度，只有 saving 状态。
- 空文档（markdown 为空）：owner 显示 `emptyAction`（"开始撰写"）；非 owner 固定显示"此文档暂无内容"（只读空态，无编辑动作）。

### 桌面与移动端升级蓝图

桌面：三栏不变，正文加 `max-w-[820px]` 居中以利长读（与 P07 阅读器同语言）；右轨可折叠（`ReaderCollapsedRail` 已有机制）。移动（<lg）：大纲/右轨改复用 P09 #3 的 `hf/ResponsivePaneDrawer`，正文单栏；`viewMode` 切换置底栏。

### a11y

- 标题输入框 `aria-label="文档标题"` + 可见 focus 环（当前 `outline-none` 无替代）。
- 折叠轨（已读 `document-reader-panes.tsx` 源码确认）：`ReaderPaneHeader`/`ReaderCollapsedRail` 与 P07 `ProfilePaneChrome` 是近乎复制的同构组件——同样只有 `aria-label`+`title`、**同样缺 `aria-expanded`/`aria-controls`**、label 同样硬编码英文（`'Collapse outline'/'Collapse side panel'`/`Open ${title}`），且折叠轨 `hidden lg:flex`——移动端同样无入口。两页必须在共享层一次修（见实施表 #3）。
- ViewModeSwitch（已读 `document-header-controls.tsx` 源码确认）：读/编辑切换是两个裸 `<button>`，选中态仅靠 `bg-gray-900 text-white` 样式表达——**无 `role="tablist"/"tab"`、无 `aria-pressed`/`aria-selected`**，读屏无法识别这是二选一开关。**定案**：容器 `role="group" aria-label="视图模式"` + 各按钮 `aria-pressed`（P16 为读写双态，group+pressed 最贴合；不引入 tab 角色族）。
- Monaco 编辑区键盘逃逸（Esc 后 Tab）文档化。

### 可感知性能

- Monaco `dynamic ssr:false` + 按需，好；`liveMarkdown` 本地态避免每击键发请求，好。
- 大纲滚动同步 rAF 节流（与 P07 同源），好。
- 骨架三栏同构；`runExtraction` 的长时间 saving 固定显示"Agent 正在处理，耗时取决于文档长度"（不承诺具体秒数）。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/doc-collections/[documentId]/page.tsx` | 标题输入框可发现化：hover 显示底框 + focus 环 + 尾部铅笔图标；`aria-label="文档标题"` | 不可见输入框是功能隐身 | 无 |
| 2 | `src/app/(dashboard)/doc-collections/[documentId]/page.tsx` | 标题保存改显式提交（Enter 保存 / Esc 还原），blur 仅在有 dirty 时保存并 toast；防止误触写请求 | 写操作意图化 | 无 |
| 3 | `src/components/hf/PaneRailChrome.tsx`（新建固定共享件）+ `document-reader-panes.tsx` + P07 `ProfilePaneChrome.tsx` | 折叠轨收敛到共享件：`aria-expanded`/`aria-controls` 齐备、label 走 i18n——P16 与 P07 两处同构折叠轨统一迁移（不再各修） | 同源问题一次修 | `src/__tests__/hf/pane-rail-chrome.test.tsx`（新建） |
| 4 | `src/app/(dashboard)/doc-collections/[documentId]/_components/document-reader-workspace.tsx` | 正文 `max-w-[820px]` 居中（偏好 fullWidth 时放宽）；骨架栅格改响应式（<lg 单栏骨架） | 长读体验；小屏骨架正确 | 无 |
| 5 | `src/app/(dashboard)/doc-collections/[documentId]/page.tsx` | Monaco 编辑 dirty 保护：未保存修改时切换 viewMode/离开页面弹确认（`ConfirmDialog`）；`liveMarkdown` 与已存内容比对 | 编辑损失防护 | P04 #2 |
| 6 | `src/app/(dashboard)/doc-collections/[documentId]/_components/document-header-controls.tsx` | `SaveStatusPill`：saved 态显示绝对时间（"已保存 · HH:mm"），不随时间漂移、不用相对时间；error 态可点击看详情 | 保存证据可见且时间确定 | 无 |
| 7 | `src/app/(dashboard)/doc-collections/[documentId]/page.tsx` | `runExtraction` 运行中显示"Agent 正在处理，耗时取决于文档长度"且按钮 disabled 不可重复触发；失败时 Pill error + toast + 行内重试按钮 | 长任务反馈；防重复 | 无 |

### 可量测验收标准

1. 标题输入框 hover/focus 有可见边界与焦点环；读屏播报"文档标题"标签。
2. 误触标题框（未修改）blur 不发请求；修改后 Enter 才保存、Esc 还原原文。
3. 未保存的 Monaco 编辑在切 viewMode/离开时有确认；确认保存后显示"已保存 · HH:mm"绝对时间（不随时间漂移）。
4. 移动 375：大纲/右轨抽屉化，正文单栏可读；骨架在小屏不溢出。
5. 非 owner 访问：无编辑入口、标题为 `<h1>` 非输入框、右轨为信息轨、`viewMode` 锁定 read；空文档显示"此文档暂无内容"。
6. 折叠轨按钮 `aria-expanded` 正确；大纲/右轨开合键盘可操作。
7. `runExtraction` 运行中按钮 disabled 不可重复触发且显示处理中文案；失败后行内重试按钮可用。

### 优先级、工作量、风险与顺序

- 优先级：P1（#1/#2/#5 写路径防护）；#3/#4/#6 P2。
- 工作量：M（1—1.5 天）。
- 风险：保存状态机（idle/saving/saved/error）时序不可改坏；`runExtraction` 的 await 语义不动；阅读偏好持久化 schema 不动。回归面：文档阅读/编辑/权限矩阵（owner/非 owner）+ Monaco 相关 vitest。
- 顺序：#1→#2→#5→#3→#4→#6→#7。

## P17 — /market

### 页面使命、用户任务与源码证据

资产市场：发现/筛选/搜索公开资产（图、文档、技能等多类型）；QuickLook 预览；fork 到自己名下。

证据链：入口 `(dashboard)/market/page.tsx`（220 行，Suspense 包裹因 `useSearchParams` 深链 `?type=`）——状态中枢 `_components/use-market-assets.ts`（类型/引擎/标签/排序/搜索/分页 + browseMode 分节浏览 + fork mutation）；子组件 `MarketToolbar/MarketAssetCard/market-pagination/MarketQuickLook`；共享 `hf/AssetGrid/CardSkeleton/EmptyState`；类型选项 `TYPE_OPTIONS`（`market-model.ts`）；`getMarketAssetRuntime`（模块运行时注册表）。

### 值得保留的设计语言与交互资产

- **双模式信息架构**：无筛选时按类型分节浏览（每节 8 个 + "查看全部"），有筛选时平铺 + 分页——发现与检索两种心智都照顾到，这是本批最成熟的列表页设计。
- 深链 `?type=` 支持（VALID_TYPE_FILTERS 校验）；错误 EmptyState 带重试；空态分"无资产/筛选无结果"。
- `TypePill` 有 `aria-pressed`；fork 有 `forkingId` 防重。
- 分节浏览的"两行正好"设计（SECTION_SIZE=8 配合 3/4 列）有注释说明意图。

### UI 问题

- **页头偏营销风**：`text-3xl` 大标题 + 居中 `max-w-xl` 大搜索框（`h-11 rounded-full`）+ 居中 pills——占据了首屏约 260px，资产列表被推到第二屏；对高频工具用户是负担（与应用内其他列表页的工具栏语言也不一致，更像 P01 营销页的手段）。
- 搜索框 focus 样式 `focus:shadow-lg focus:ring-2` 叠加，与 P05 工具栏搜索的 `focus:shadow-xl` 又是两种 focus 语言。
- `TypePill` 选中态近黑（`bg-gray-950`）与主 CTA 语言一致，好；但 pills 居中布局在类型 >6 时换行居中不齐。
- 错误胶囊（`border-destructive/20` 小红条）夹在"showing N/total"行内，与 EmptyState 大错误块是两套错误语言（部分失败 vs 全失败的处理分裂）。
- Pagination（已读 `market-pagination.tsx` 源码确认）：仅"上一页/下一页 + 页码文本"，`<nav aria-label>` 与按钮 `aria-label` 齐备——语义合格但极简（无页码跳转、无总数显示）；移动端长列表惯例应是"加载更多"。

### UX 问题

- **browseMode 与筛选模式的切换无显式告知**：用户从分节浏览点"查看全部"= 设置类型筛选，界面跳到平铺模式——但无"正在按 X 筛选"之外的说明（有 chips/toolbar 可推断，可接受但可更显式）。
- 搜索行为（已读 `use-market-assets.ts:111—114` 源码确认）：`search` 经 **300ms 防抖**后才进入查询（`debouncedSearch`），行为合格；但搜索词、排序、`page` 都**不写 URL**（只有 `?type=` 在挂载时读取一次）——刷新/分享丢检索现场。
- QuickLook 预览与 P16 详情页的关系：QuickLook 内"打开"跳哪里（asset 对应模块页）——动线合理但 QuickLook 与 P15 预览轨又是两种预览语言（drawer vs rail）。
- fork 后去向（已读 `use-market-assets.ts:210—229` 源码确认）：成功仅 toast + 关闭 QuickLook——用户 fork 完不知道资产去了哪（自己的图库/文档库），无"查看"动作；`forkingId` 防重与 `hasMarketAssetAction` 能力门控是完整的。
- 分页状态（page）不入 URL——刷新回第 1 页（深链只支持 type）。

### 桌面与移动端升级蓝图

桌面：压缩页头（标题+搜索+类型并成一行工具带，高 ~64px），列表首屏上移；分节浏览保留。移动：搜索全宽、类型 pills 横滚、分页改"加载更多"（移动端长列表惯例）。

### a11y

- TypePill `aria-pressed` 已有；类型行改 `role="group" aria-label="资产类型"`。
- QuickLook（已读 `MarketQuickLook.tsx` 源码确认）：基于 `ui/dialog`（radix）——焦点圈定/ESC/焦点返回触发卡完整；预览内"打开完整页"链接（`fullPageHref` 经模块 runtime 解析）在 footer 左侧，权重偏低。
- 分页（与实施表 #4 对齐的确定方案）：prev/next 按钮保留 `aria-label`（已有）；页码文本区改 `aria-live="polite"` 宣告页变化；因无页码列表，不需要 `aria-current`。
- 分节浏览的 section 标题层级（h2）正确，好。

### 可感知性能

- 骨架（8 卡 AssetGrid）与成品同构；分节浏览的数据来源（已读 `use-market-assets.ts:125—163` 源码确认）：browseMode 下按类型**并行发 N 个独立查询**（每类型 `page_size=8`），非本地派生——空类型自动隐藏，但资产类型增多时首屏请求数线性增长。
- 图片懒加载（已读源码确认）：卡片缩略图与 QuickLook 预览图均已带 `loading="lazy" decoding="async"`（`market-asset-card.tsx:59—60`、`MarketQuickLook.tsx:125—126`），且缩略图 URL 经 `resolveCsApiUrl` 走 BFF 带凭证——图片策略健康，无需改动。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/market/page.tsx` | 页头压缩：标题/计数/搜索/类型 pills 合并为一条工具带（左标题右搜索），`text-3xl`→`text-xl`，搜索框并入工具带（复用 P05 #1 `SearchInput`） | 列表首屏上移一屏；工具页语言统一 | P05 #1 |
| 2 | `src/app/(dashboard)/market/_components/use-market-assets.ts` | URL 深链补全：已确认搜索 300ms 防抖存在、仅 `?type=` 入 URL——补 `?q=`/`?page=`/`?sort=` 同步（`router.replace` scroll:false，挂载时同 `?type=` 一并恢复） | 刷新/分享保检索现场 | 无（防抖已存在，纯增量） |
| 3 | `src/app/(dashboard)/market/page.tsx` | 部分失败（有 items 但 error）的错误胶囊移到列表顶部独立行并带重试按钮；与空态 EmptyState 统一错误语言 | 错误语言统一 | 无 |
| 4 | `src/app/(dashboard)/market/_components/market-pagination.tsx` | 移动端改"加载更多"（桌面保留 prev/next）；页码文本区加 `aria-live="polite"` 宣告页变化（已确认 aria-label 齐备、无页码列表故无需 `aria-current`） | 移动惯例；页变化可感知 | 无 |
| 5 | `src/platform/modules/runtime-types.ts`（`:52` 契约）+ `src/modules/diagram-sets/runtime.ts`（`:51`）+ `src/modules/doc-collections/runtime.ts`（`:39`）+ `use-market-assets.ts`（`handleFork`） | fork 闭环（已读源码确认现状）：`fork` 契约声明 `Promise<void>`，但底层 `api.diagramSets.fork` 返回 `DiagramSetDetail`、`api.documents.fork` 返回 `DocumentItem`——新资产对象被 wrapper 丢弃。改动：契约放宽为 `Promise<{ id: string } | void>`；两个 wrapper 改为 `return api.*.fork(asset.id)`；`handleFork` 拿到 `id` 后用 `fullPageHref({kind, id})`（`runtime-types.ts:51` 签名仅需 kind+id）拼出落点，成功 toast 附"查看"动作按钮；wrapper 未返回 id 时（旧契约）退化为现 toast | 用户知道资产去了哪；链接由真实返回值驱动而非猜测 | 契约放宽向后兼容（void 子集）；无后端改动 |
| 6 | `src/components/market/MarketQuickLook.tsx` | "打开完整页"链接从 footer 弱链升级为右上主按钮（`Button variant="outline"`）；已确认 radix dialog 焦点/ESC/返回完整，无需补语义 | 预览到完整详情的动线权重 | 无 |
| 7 | `src/app/(dashboard)/market/page.tsx` | "查看全部"跳转筛选后，在 toolbar 区显示当前模式提示（"按类型：图 × N · 清除回浏览模式"） | 模式切换可理解 | 无 |

### 可量测验收标准

1. 桌面 1440：页头（含标题/搜索/类型）总高 ≤120px，首屏可见 ≥1 行资产卡。
2. 搜索输入 300ms 防抖；`?q=`/`?type=`/`?page=` 均可深链恢复；刷新保持页码。
3. 部分失败时错误行可重试且重试后恢复；全失败走 EmptyState。
4. 类型 pills 键盘可达、`aria-pressed` 正确；QuickLook ESC 关闭且焦点返回触发卡。
5. 移动 375：类型 pills 横滚不折行、分页为"加载更多"、QuickLook 全屏可读。
6. fork 完成后有明确去向提示（toast + 查看动作），重复点击被 `forkingId` 防住。

### 优先级、工作量、风险与顺序

- 优先级：P2（#1 页头是最大视觉收益；#2 深链完整性）。
- 工作量：M（1 天）。
- 风险：browseMode 分节逻辑（SECTION_SIZE=8 与列数耦合）改动需同时看 3/4 列断点；`getMarketAssetRuntime` 注册表不动；fork 语义不动。回归面：市场浏览/筛选/fork/深链手工矩阵。
- 顺序：#1→#2→#3→#4→#5/#6→#7。

## P18 — /module-disabled

### 页面使命、用户任务与源码证据

模块被功能开关禁用时的落点页（middleware 模块门 rewrite 的终点）：告知"哪个模块被关了"，给出路。

证据链：入口 `(dashboard)/module-disabled/page.tsx`（14 行，server）——按 `?module=` 查 `getModuleById` 得 `labelKey`，渲染 `src/platform/modules/disabled-module-notice.tsx`（33 行，client）；rewrite 来源 `src/middleware.ts:64—72`（`rewriteToModuleDisabled`：URL 不变、写 `?module=<id>&from=<原路径>`）。

### 值得保留的设计语言与交互资产

- 语义正确：rewrite 而非 redirect——用户地址栏仍是原路径（刷新/分享可复原场景），页面只是告知。
- 卡片简洁（amber 图标 + 标题 + 说明 + CTA），`<Button asChild>` 语义正确。

### UI 问题

- `bg-neutral-50` 整页底色与 dashboard 白底不连续（进了禁用页像离开应用）。
- 卡片 `max-w-md` 居中但页内无返回路径面包屑，孤立感强。

### UX 问题

- **"返回首页"跳 `/`**：登录用户被带到营销首页——错误的目的地。middleware 已把原路径写进 `?from=`，但 notice 完全没用它：用户失去了"我本来想去的页面"的信息与返回路径（浏览器后退可解，但页面没利用已有信息）。
- 无"如何开启"的指引：模块开关由 `NEXT_PUBLIC_ENABLED_MODULES`/`DISABLED_MODULES` 环境变量控制（CLAUDE.md），终端用户无法自助——文案应说明"联系管理员/部署方开启"，而不是让用户以为是自己账号问题。
- `?module=` 非法值时 `manifest` 为 undefined，文案退化"该模块"——可接受，但应同时记录（console.warn）便于发现脏链接。

### 桌面与移动端升级蓝图

无结构改动需求（单卡页）。移动端卡片 `px-4` 已合理。

### a11y

- 页面是 server 组件 + client notice——`h1` 唯一，语义正确；amber 图标 `aria-hidden` 即可。
- CTA 按钮文本应说清目的地（"返回应用首页（代码集）"而非笼统"返回首页"）。

### 可感知性能

静态页无请求（`getModuleById` 本地查表），瞬时渲染——保持。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/platform/modules/disabled-module-notice.tsx` | CTA 改"返回代码集"→ `/codesets`（登录用户的家），并增次要链接"返回营销首页"→ `/` | 登录用户的正确目的地 | 无 |
| 2 | `src/platform/modules/disabled-module-notice.tsx` + `module-disabled/page.tsx` | 消费 `?from=`（安全归一化）：`searchParams.from` 经 `safeRedirect()`（`src/lib/safeRedirect.ts`，R3 安全件——仅放行单 `/` 开头站内路径，拒绝 `//` 协议相对、`/\` 反斜线变体、伪协议与控制字符，非法值回落 `/codesets`）后再透传；显示文本与"重试访问"链接都用归一化后的值——用户直接构造 `?from=https://evil` 时页面显示 `/codesets` 而非原文 | 利用 middleware 已写入的信息；防开放跳转/钓鱼（`from` 可被用户直接构造，不能盲信 middleware） | 无（`safeRedirect` 现成，login 页已在用） |
| 3 | `src/platform/modules/disabled-module-notice.tsx` | 文案补"模块由部署方功能开关控制，请联系管理员开启" | 消除"是我账号问题？"的误判 | 无 |
| 4 | `src/platform/modules/disabled-module-notice.tsx` + `messages/*.json` | i18n 收编：当前组件全部用 `zh ? '模块未启用' : 'Module disabled'` 内联三元硬编码双语——迁到 `messages/en.json`/`zh.json` 的 `moduleDisabled.*` 命名空间走 `t()` | 与全站 i18n 纪律一致；其余 4 语言（ja/ko/ru/zh-TW）目前只能落英文 | 无 |
| 5 | `src/platform/modules/disabled-module-notice.tsx` | 非法 `?module=` 值 `console.warn`（开发期可发现脏链接）；底色 `bg-neutral-50`→`bg-background` 与 dashboard 一致 | 视觉连续性；脏链接可发现 | 无 |
| 6 | `e2e/module-disabled.spec.ts`（新建） | 双态回归用例，进程级端口隔离执行（实施方案，本批次未实际运行）。已确认 `playwright.config.ts` 无 `webServer` 块——测试只连接由测试作业自己启动并持有的隔离前端进程，**严禁复用、停止或改动正式前端的 `:3000`**；spec 内两条用例分别命名 `模块门：禁用态 @module-disabled` 与 `模块门：启用态 @module-enabled`（`@playwright/test ^1.61` 支持 `{ tag }` 语法，也可用 `--grep` 按名过滤）。禁用态：`NEXT_PUBLIC_DISABLED_MODULES=market npm run dev -- -p 3108`（`dev` 脚本即 `next dev`，`-- -p` 为 Next 原生端口透传；`flags.ts:5—6` 在服务端启动时读 env）→ `E2E_BASE_URL=http://localhost:3108 npx playwright test e2e/module-disabled.spec.ts --grep @module-disabled`（断言地址栏不变、显示模块名、CTA 指向 `/codesets`、`?from=` 恶意值被归一化为 `/codesets`）。启用态：`npm run dev -- -p 3109`（不注入该 env）→ `E2E_BASE_URL=http://localhost:3109 npx playwright test e2e/module-disabled.spec.ts --grep @module-enabled`（断言 `/market` 正常渲染）。进程清理：启动时记录 `PID=$!`，测试结束 `kill $PID`——按持有 PID 清理，禁止 `pkill -f`/`pgrep -f` | 防模块门回归（middleware 是关键路径）；端口隔离不碰正式前端 | 无（配置已支持，仅需新建 spec） |
| 7 | `messages/ja.json` / `ko.json` / `ru.json` / `zh-TW.json` | 补齐 `paradigms.moduleLabel` 翻译（已逐一验证：9 个模块 labelKey 在 zh/en 均存在，但 `paradigms.moduleLabel` 在其余 4 语言缺失——ja/ko/ru/zh-TW 用户禁用 paradigms 模块时会看到原始 key 串；其余 8 个模块 key 六语言齐全） | 模块名显示不裸奔 | 无（翻译语义可照 zh/en 补译） |

### 可量测验收标准

1. 直接访问被禁用模块路径（如 `NEXT_PUBLIC_DISABLED_MODULES=market` 时访问 `/market`）：地址栏保持 `/market`，页面显示"market 模块未启用 + 原路径 /market"。
2. CTA 主按钮跳 `/codesets`；次链接跳 `/`；"重试访问"链接指向归一化后的 `?from=` 原路径。
3. 构造 `?from=https://evil.example`、`?from=//evil.example`、`?from=/\evil.example`、`?from=javascript:alert(1)` 访问：页面一律显示 `/codesets`，链接 href 不出现任何外部/伪协议值（安全归一化生效）。
4. 非法 `?module=xyz` 不报错、文案退化为"该模块"且 console 有 warn。
5. 组件内不再出现 `zh ? … : …` 内联文案三元（grep 验证），en/zh 文案全部来自 `moduleDisabled.*` key。
6. 移动 375 与桌面 1280 下卡片居中不溢出；axe 扫描 0 违规（h1 唯一、按钮有可访问名）。
7. 模块重新开启后同一 URL 正常渲染（rewrite 不再命中）——验证 rewrite 语义未被本页改动破坏。
8. e2e 双态用例在隔离端口通过：禁用态断言在 `localhost:3108`（注入 `NEXT_PUBLIC_DISABLED_MODULES=market` 的独立进程）全绿，启用态断言在 `localhost:3109`（未注入的独立进程）全绿；执行期间 `:3000` 进程未被连接、停止或改动，隔离进程按其 PID 被清理。

### 优先级、工作量、风险与顺序

- 优先级：P3（低频页；#1/#2 是真实的恢复路径修复，价值高于频率）。
- 工作量：XS—S（0.5 天内）。
- 风险：middleware matcher/rewrite 逻辑不动；本页改动无副作用面。e2e 实施（#6）为端口隔离方案：禁用态 `3108`、启用态 `3109`，与正式前端 `:3000` 零接触；隔离进程由测试作业按持有 PID 清理，禁止 `pkill -f`/`pgrep -f`。
- 顺序：#1→#2→#3→#4。

## P19 — /paradigms

### 页面使命、用户任务与源码证据

范式架（Paradigm Shelf）：浏览"我的范式"资产（codeset/document/diagram 等 target_kind、auto/manual 等 origin）；按类型/来源筛选；圈选 ≥2 个去融合（`/paradigms/fuse`）。

证据链：入口 `(dashboard)/paradigms/page.tsx` re-export → `src/modules/paradigms/pages/list-page.tsx`（234 行）——`api.paradigms.list(filters)`（服务端过滤 target_kind/origin），随后 `Promise.all(items.map(hydrateShelfItem))` 逐项水合；排序客户端按 updated_at 倒序；`ParadigmShelfCard`/`ParadigmOriginFilter`/`ParadigmGlyph`（`@/components/paradigms`）；顶部 CategoryLink 横排（doc-collections/diagram-sets/paradigms/tack/skills）跨模块资产导航；空态用 `Tooltip` 解释"为什么现在不能建"（disabled action + 说明——好模式）。

### 值得保留的设计语言与交互资产

- 跨模块资产类别导航（文档/图/范式/技能四分类横排）——把"资产"作为统一概念的信息架构，是整个 paradigms 模块的骨架，保留。
- 空态 disabled action + Tooltip 解释（`s5Tooltip`）——比直接隐藏或裸禁用高明，值得推广到同类"暂不可用"场景。
- 服务端过滤（queryKey 含 filter 值）而非全量拉取客户端筛——大数据量语义正确。
- 错误 EmptyState 带重试；骨架同构；`aria-current="page"` 于 CategoryLink。

### UI 问题

- 页头 hero 化（breadcrumb + 26px 标题 + 副文案 + 统计行 + radial 顶光）+ CategoryLink 导航 + 筛选行——首屏三层 chrome，列表起点偏低；与 P17 页头同族问题但较轻。
- CategoryLink 与全局顶部导航（layout 顶栏）功能重叠——两个"去哪"的入口体系并存，心智成本。
- 统计行（总数 + 三 kind 计数）只在非加载非错误且有数据时出现——状态闪烁（加载完突然多一行）。
- 筛选行 Select 宽 40（`w-40`）+ Origin filter + 右侧融合按钮组，1280px 下折行。

### UX 问题

- **`hydrateShelfItem` 逐项水合**：`Promise.all` 对 N 个范式各发补充请求（`../model` 的 hydrate 实现）——N 大时是 N+1 请求风暴；加载骨架消失时间由最慢一项决定。
- 圈选融合要求 ≥2（按钮 `disabled={selectedIds.size < 2}`），但无模式说明（与 P05/P13/P15 同族，第四处圈选模式——共享 `SelectionActionBar` 证据闭环）。
- 排序固定 updated_at 倒序，无排序选项。
- 无搜索（标题/摘要）——范式多了以后只能靠筛选。
- 融合入口跳转 `/paradigms/fuse?ids=…`——ids 经 `encodeURIComponent` 逐个编码拼接，选中态不持久（返回后丢失，可接受）。

### 桌面与移动端升级蓝图

桌面：页头压缩为一行（标题 + 统计 + 筛选同行）；CategoryLink 保留但降权重（小字号、去 active 粗框）。移动：CategoryLink 横滚；筛选行竖排；卡片单列。

### a11y

- CategoryLink `aria-current` 已有；横排容器 `role="navigation"` 已有 `aria-label`。
- 圈选卡 `ParadigmShelfCard` 的 `selectAriaLabel` 已传入（好）；融合按钮组键盘可达。
- Tooltip（空态）`TooltipTrigger asChild` + `tabIndex={0}` 包裹 disabled 按钮——模式正确。

### 可感知性能

- N+1 水合是主要感知问题：列表 50 项时 51 个请求。应改批量端点或服务端嵌入（**后端请求**：`GET /paradigms` 直接返回水合字段）；前端 v1：并发限速 + 逐项渐进渲染（先渲染未水合卡、水合完成就地更新）。
- 服务端过滤与分页（已读 `src/lib/api/domains/paradigms.ts:41—47` 确认）：`api.paradigms.list` 仅接受 `target_kind`/`origin` 两个过滤参数，**无分页参数、无搜索参数**——响应 `{paradigms, total}` 即当前过滤条件下的全量。数据量增长后全量拉取是隐患，属**后端请求**（分页 + q 参数）；前端 v1 的搜索/排序均在已返回的全量上做。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/modules/paradigms/pages/list-page.tsx` + `../model`（hydrateShelfItem） | 消除 N+1：v1 改"先渲染 + 逐项就地水合"（每项独立 query 状态，卡片骨架→内容渐进）；同时登记**后端请求**：list 端点直接返回水合字段 | 首屏不被最慢请求拖住 | 后端排期（v2） |
| 2 | `src/modules/paradigms/pages/list-page.tsx` | 页头压缩：标题/统计/筛选同行；CategoryLink 降权（小字号、active 态仅 accent 下划线） | 列表首屏上移 | 无 |
| 3 | `src/modules/paradigms/pages/list-page.tsx` | 圈选模式横幅 + 浮动条换 `SelectionActionBar`（P05 #4）——第四处复用 | 圈选语言统一 | P05 #4 |
| 4 | `src/modules/paradigms/pages/list-page.tsx` | 加标题/摘要搜索框（已确认 `api.paradigms.list` 无 q 参数）：v1 纯前端——在已返回全量上按 title/summary 客户端过滤（300ms 防抖）；**后端请求**：`GET /paradigms` 增加 `q` 与分页参数，数据量增长后切换 | 多资产可检索；v1 零后端依赖 | 后端请求已登记 |
| 5 | `src/modules/paradigms/pages/list-page.tsx` | 排序选项（updated/created/title）补 Select；筛选/排序入 URL search | 与 P05/P17 列表语言对齐 | 无 |
| 6 | `src/modules/paradigms/pages/list-page.tsx` | 统计行容器恒定高度（加载中也占位，内容渐进填入） | 消除状态闪烁 | 无 |

### 可量测验收标准

1. 列表 50 项时首屏渲染完成时间不再受最慢水合项阻塞（逐项渐进可见）；Network 面板水合请求并发受控。
2. 圈选模式有横幅说明，浮动条为共享件样式；≥2 选中时融合按钮可用并正确拼出 `?ids=`。
3. 筛选/排序/搜索条件反映在 URL，刷新后恢复。
4. 移动 375：CategoryLink 横滚、卡片单列、筛选行不溢出。
5. 空态 Tooltip 键盘可触发（focus 即显），disabled 按钮有解释。
6. 统计行在加载/错误/空态间切换无布局跳动。

### 优先级、工作量、风险与顺序

- 优先级：P2（#1 感知性能、#3 圈选统一）。
- 工作量：M（1 天；#1 的后端项另计）。
- 风险：`hydrateShelfItem` 的字段语义不可改（卡片依赖）；服务端过滤 queryKey 结构不动。回归面：范式列表/圈选融合/空态手工矩阵。
- 顺序：#1（v1 渐进渲染）→#3→#2→#6→#4/#5。

## P20 — /paradigms/[id]

### 页面使命、用户任务与源码证据

单范式详情：阅读范式正文（markdown，可按冻结版本回看）；查看元数据与**双向关联**（backlinks：哪些 codeset/document/diagram 资产关联此范式）；owner 可编辑/冻结版本/导出。

证据链：入口 `(dashboard)/paradigms/[id]/page.tsx` re-export → `src/modules/paradigms/pages/detail-page.tsx`（367 行）——三查询并行（`api.paradigms.get` / `listVersions` / `fetchLinkedAssets`）；`isOwner = currentUserId === paradigm.owner_id` 门控操作区；编辑走 `ParadigmEditForm`（`../components`），编辑入口由 `ParadigmEditGate` 按 origin 决定；冻结 `api.paradigms.freezeVersion`；版本回看 `selectedVersionId`（`current` 或某冻结版，`useEffect` 兜底：版本消失自动回落 current）；导出为 Blob 下载 markdown；骨架 `ParadigmDetailSkeleton` 双栏同构。

### 值得保留的设计语言与交互资产

- **双向关联面板（BacklinksPanel）是范式资产化的核心证据**：按 asset_kind 分组、计数徽章、带 hover 态的链接行——"范式被哪些资产引用"一目了然，这是本页最不能动的功能。
- 版本回看设计完整：Select 切换、当前版本标注、查看中徽章（`viewingVersion`）、版本消失自动回落。
- `isOwner` 门控整个操作区（非 owner 只见阅读 + 关联）——权限边界干净。
- 头卡（`ring-1 ring-gray-200/80` + hairline 顶部 accent）与 aside 双卡解剖一致；骨架双栏同构。

### UI 问题

- 正文区与 aside（320px）的 `lg:grid-cols-[1fr_320px]` 合理，但正文 `ParadigmMarkdown` 无最大宽约束（`max-w-none` 显式传入）——超宽屏行长失控（与 P07/P16 阅读器 `max-w-[820px]` 语言不一致）。
- aside 三张卡（元数据/关联/操作）等距堆叠无优先级——操作区（owner）位置最低，高频动作（编辑）沉底。
- 版本 Select 在元数据卡中部，回看状态靠一个 10px 徽章表达，"正在看旧版"的警示不足（用户可能误以为旧版是当前）。
- MetaRow 全部 `text-[12px]`，密度合适但 applicability 长文本在 `stacked` 布局下与标签间距松。

### UX 问题

- **冻结版本（freeze）无确认**：把当前状态固化为新版本，一键即发（isLoading 防重已有）；虽可再冻回，但会产生版本噪音。
- 编辑入口门控（已读 `ParadigmEditGate.tsx` 源码确认）：`requiresParadigmEditConfirmation(origin)` 只对 `origin === 'system'` 返回 true——仅系统范式编辑前弹确认 dialog（radix，`data-testid="paradigm-system-edit-confirmation"`）；其余 origin（含 AI 生成）点编辑直接进入表单，无"认领"步骤。
- BacklinksPanel 错误态只有一行红字（`backlinksError`），无重试——与全页其他查询的重试语言不一致。
- 编辑态（`editing`）时版本 Select disabled，好；但编辑中离开（路由跳走）无 dirty 保护——`ParadigmEditForm` 的未保存状态本页不可见。
- 导出 markdown 即下即走，无 toast 确认（下载行为本身即反馈，可接受）。
- 非 owner 无任何"想用自己的副本"路径（fork 范式？）——当前 API 未提供则属**后端请求**，本页先不放假按钮。

### 桌面与移动端升级蓝图

桌面：正文 `max-w-[820px]`；aside 操作区（owner）上移到元数据卡之上。移动（<lg）：aside 堆叠在正文后——操作区应前移为头部按钮行（编辑/冻结/导出图标按钮），关联面板收尾。

### a11y

- 版本 Select `aria-label` 已有；回看徽章 `role="status"` 宣告"正在查看 v3（非当前）"。
- Backlinks 链接行 `truncate` + `title` 全文；分组标题层级 h3 正确。
- 编辑态切换焦点管理：进入编辑焦点到表单首字段，保存/取消后焦点回正文顶部。
- `ParadigmMarkdown` 标题锚点 `headingIdPrefix` 用 `useId` 实例化——多实例安全，好。

### 可感知性能

- 三查询并行 + 骨架同构；backlinks 数据成本（已读 `src/components/paradigms/linked-assets.ts` 源码确认）：`fetchLinkedAssets` = 1 次 `listLinks` + 每条链接 1 次标题水合（`projects.get`/`documents.get`/`diagramSets.get` 按 kind 分发）——关联 N 条即 N+1 请求；单条水合失败诚实退化为短 ID，区加载有独立双条骨架。前端 v1：水合 `Promise.all` 改并发上限（如 4 路）+ 渐进渲染（每条标题就绪即更新该行，不阻塞整面板）；接受的风险阈值写明：N > 50 时面板顶部显示"仅前 50 条已解析标题"。批量水合端点继续列**后端请求**。
- 冻结/编辑后 invalidate 精确（versions/shelf/detail），好。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/modules/paradigms/pages/detail-page.tsx` | 冻结加确认（`ConfirmDialog`：说明"将以当前内容创建冻结版本 vN+1"）；owner 操作区上移为 aside 首卡 | 版本写操作防误触；高频动作可达性 | P04 #2 |
| 2 | `src/modules/paradigms/pages/detail-page.tsx` | 回看旧版时的显性提示条（accent 边框 banner："正在查看 v{N}（当前 v{current}）· 回到当前"），替代仅 10px 徽章 | 防"旧版误当当前" | 无 |
| 3 | `src/modules/paradigms/pages/detail-page.tsx`（BacklinksPanel） | 关联加载失败改带重试的错误块（`linkedAssetsQuery.refetch`） | 与全页重试语言一致 | 无 |
| 4 | `src/modules/paradigms/pages/detail-page.tsx` | 正文 `max-w-[820px]`（移除 `max-w-none` 的失控宽）；编辑态进入/退出焦点管理 | 长读体验；焦点连续 | `ParadigmMarkdown` 支持 className（已支持） |
| 5 | `src/modules/paradigms/pages/detail-page.tsx` + `src/modules/paradigms/components/ParadigmEditForm.tsx` | 编辑 dirty 保护（已读表单源码确认其字段为本地 `useState`、未向外暴露 dirty）：给 `ParadigmEditForm` 加 `onDirtyChange?: (dirty: boolean) => void` prop——表单内以 `(title/summary/applicability/bodyMarkdown)` 与 `paradigm` 初值逐字段比对计算 dirty 并上报；detail-page 持有 dirty 后在路由离开/切换版本时弹 `ConfirmDialog`；保存/取消后焦点回正文 | 编辑损失防护；dirty 计算落在唯一知道初值与现值的组件内 | P04 #2；表单加 prop 向后兼容（可选参数） |
| 6 | `src/modules/paradigms/pages/detail-page.tsx` | 移动态操作区前移头部（图标按钮行 + `aria-label`） | 移动可用 | 无 |
| 7 | （后端请求登记）`api.paradigms` | 非 owner 的 fork/引用副本能力——当前无 API，本页不放假按钮 | 范式协作完整度 | 后端排期 |

### 可量测验收标准

1. 冻结版本必经确认；确认后版本列表新增且 Select 回落 current；toast 成功。
2. 选择旧版本后出现显性回看 banner，点击"回到当前"恢复；读屏可感知状态变化。
3. backlinks 查询失败后显示带重试的错误块，重试成功恢复分组列表。
4. 编辑中尝试离开（浏览器后退/侧栏导航）弹确认；保存后焦点回正文顶部。
5. owner 见操作区（aside 首卡），非 owner 不见任何写操作入口（DOM 中也不存在）。
6. 移动 375：编辑/冻结/导出在头部可达；关联面板链接不截断布局。
7. 桌面 1536 宽屏：正文行长 ≤820px，aside  sticky 正常。

### 优先级、工作量、风险与顺序

- 优先级：P1（#1/#2/#5 写路径与版本心智）；#3/#4/#6 P2；#7 仅登记。
- 工作量：M（1 天）。
- 风险：`ParadigmEditGate` 的 origin 门控语义不动；版本回落逻辑（`useEffect` 兜底）不动；双向关联的数据语义（`fetchLinkedAssets`）不动。回归面：范式详情读/编/冻/导出 + owner/非 owner 权限矩阵。
- 顺序：#1→#2→#3→#4→#5→#6。

## P21 — /paradigms/codeset

### 页面使命、用户任务与源码证据

codeset 类范式的镜像空间：这里的主体是"作用于代码集资产的范式"（项目结构约定、画像规则、分析实践），每个范式卡展开挂着它绑定的 codeset 实例——与 `/codesets`（实例为主体）互为翻转。用户任务：按来源/可见性/绑定状态/策展/版本筛选 codeset 范式；搜索；圈选 ≥2 个去融合；从空态跳到 codeset 实例列表（`/codesets`）。

证据链：入口 `(dashboard)/paradigms/codeset/page.tsx`（5 行）→ `ParadigmSpacePage kind="codeset"`（`src/modules/paradigms/pages/space-page.tsx`，201 行）——`api.paradigms.list({target_kind:'codeset'})` + `hydrateShelfItem`（N+1，与 P19 同族）；筛选中枢 `_components/use-paradigm-space-filters.ts`（facet：来源 origin/可见性/绑定状态/策展/版本——codeset kind 不产出 engine 段）；卡片 `ParadigmSpaceCard`（展开显示绑定实例）；缓存 key `['paradigms','shelf','codeset','all']` 与 P19 货架的 kind 过滤同形（跨页缓存互通）；空态 CTA 经 `instanceListHref('codeset')` → `/codesets`（`paradigm-ui.ts:68`）。

### 值得保留的设计语言与交互资产

- "实例空间 ⇄ 范式空间"的镜像信息架构——codeset 资产的两种看法（列表 / 按范式聚合）有明确翻转开关（`ParadigmViewTitle`）。
- 空态有明确的"去 codeset 列表提取第一个范式"动线（`emptyAction` Link），不是死胡同。
- 筛选 facet 覆盖策展/版本/绑定状态——范式治理语义完整；搜索 + 排序（updated/links/title）齐备。

### UI 问题

- 搜索框与排序 select 复用 `.cs-select`/手写 input（`focus:shadow-xl`）——与 P05 工具栏同族的三轨控件问题。
- 顶部行（标题+搜索+筛选钮+排序+融合钮）在中等宽度折行两次，融合按钮被挤到最右下。
- `FilterRail` 粘性高度 `calc(100vh-7rem)` 魔数（与 P05/P13 共同的 `--topbar-h` 议题）。
- 卡片展开绑定实例（codeset 项目名/描述）与范式本体的视觉层级需要逐卡核对——嵌套卡片的信息密度高。

### UX 问题

- codeset 范式的典型来源是"从 codeset 圈选提取"（P05 的 SelectionActionBar → `/paradigms/draft`）——本页是提取结果的落脚点，但页内没有"再提取一个"的快捷入口（空态之外）。
- `hydrateShelfItem` N+1（与 P19 同族，本页每种 kind 都独立触发一次）。
- 绑定实例深链（卡内实例 → `/codesets/[id]`）存在性由 `ParadigmSpaceCard` 实现保证（与 P20 反链同源语义）。
- 圈选融合下限 ≥2 已有；范式量大后无分页（同 P19 全量语义）。

### 桌面与移动端升级蓝图

桌面：FilterRail(3)+卡网格(9)；顶部行压缩为一条（标题+搜索+排序+融合）。移动：筛选入折叠面板（已有）；卡片单列；融合浮动条底部全宽（共享 `SelectionActionBar`）。

### a11y

- 圈选卡 `selectAriaLabel` 已传入；标题区的"实例 ⇄ 范式"翻转语义（已读 `ParadigmViewTitle.tsx` 确认）：当前页一侧渲染为 `<h1>`、另一侧为 `<Link>`——不是 tab 组，现有 h1/link 语义正确，无需也不应加 tab 角色或 `aria-current`；仅需保持两侧的 h1 唯一性。
- 卡片展开绑定实例的 a11y（已读 `ParadigmSpaceCard.tsx` 确认）：展开按钮**已有** `aria-expanded`，懒加载实例链接（`enabled: expanded` 规避展开前 N+1）；缺 `aria-controls` 与失败重试（见实施表 #3）。

### 可感知性能

- N+1 水合与全量列表（同 P19 结论：v1 渐进渲染 + 后端请求批量端点）。
- 与 P19 同 queryKey 形状——从货架切到本页（同 kind 过滤）命中缓存，零等待（保持）。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/modules/paradigms/pages/space-page.tsx` | 顶部行压缩重组：搜索改共享 `SearchInput`、排序 select token 化、融合按钮固定右端；`?kind=codeset` 语义下隐藏不适用控件 | 三轨控件收编；codeset 页的工具带密度 | P05 #1 |
| 2 | `src/modules/paradigms/pages/space-page.tsx` | 圈选浮动条换 `SelectionActionBar` + 模式横幅 | 第五处复用收编 | P05 #4 |
| 3 | `src/components/paradigms/ParadigmSpaceCard.tsx` + `src/components/paradigms/linked-assets.ts` | 展开区 a11y 与错误态（已读源码确认：展开按钮**已有** `aria-expanded`，实例链接由该卡经 `fetchLinkedAssets` 懒加载生成）：补 `aria-controls` 指向展开区稳定 region id（`links-${paradigm.id}`）；链接加载失败的纯红字改带重试的错误块（`linkedAssetsQuery.refetch`） | 当前仅 `aria-expanded` 无 controls；失败不可恢复 | 无 |
| 4 | `src/modules/paradigms/pages/space-page.tsx` | 非空态页头加"提取范式"次按钮（→ `/codesets` 并提示圈选） | 提取动线闭环（不只空态有） | 无 |
| 5 | `src/modules/paradigms/pages/space-page.tsx` + `use-paradigm-space-filters.ts` | facet 段按 kind 声明化：codeset 显式注册 origin/visibility/binding/curation/version 五段；engine 段维持现状条件 `kind==='diagram' && engineValues.length>=2`（已读源码确认 `:92`）——把该条件连同五段固化为每 kind 显式清单与注释 | facet 与 kind 语义对齐防回归 | 无 |
| 6 | `src/modules/paradigms/pages/space-page.tsx` | `FilterRail` 高度魔数改 `--topbar-h` 变量（与 P05 #6 同批） | 跨页 token | P05 #6 |

### 可量测验收标准

1. codeset kind 下 FilterRail 只出现五段 facet（origin/visibility/binding/curation/version），无 engine 段。
2. 空态 CTA 跳 `/codesets`；非空态页头存在"提取范式"入口。
3. 圈选 ≥2 后融合按钮可用并跳 `/paradigms/fuse?ids=…`；模式横幅可见。
4. 从 P19 货架（kind=codeset 过滤）切到本页：60 秒 `staleTime` 新鲜窗内（`src/app/providers.tsx:39`）命中缓存无阻塞加载；超过 60s 后允许后台 refetch 但先展示陈旧数据，无白屏。
5. 卡内 codeset 实例链接可跳 `/codesets/[id]`；展开按钮 `aria-expanded` 正确。
6. 移动 375：筛选面板可开合、卡片单列、融合条不遮内容。

### 优先级、工作量、风险与顺序

- 优先级：P2。
- 工作量：S—M（0.5—1 天，多与 P19/P22/P23 共享）。
- 风险：`ParadigmSpacePage` 三 kind 共用——本页改动（顶部行/圈选条）会同时影响 P22/P23，属有意共享；`queryKey` 形状不可改（缓存互通依赖）。回归面：三 kind 空间页 + 货架手工矩阵。
- 顺序：#1→#2→#5→#3→#4→#6。

## P22 — /paradigms/diagram

### 页面使命、用户任务与源码证据

diagram 类范式的镜像空间：主体是"作用于图集资产的范式"（如"mermaid 时序图风格约定""drawio 架构图版式"），范式卡展开挂着绑定的 diagram 实例。用户任务：按 engine（本 kind 独有 facet）、来源、可见性、绑定状态等筛选；搜索/排序；圈选融合；空态跳 `/diagram-sets` 提取。

证据链：入口 `(dashboard)/paradigms/diagram/page.tsx`（5 行）→ `ParadigmSpacePage kind="diagram"`（`space-page.tsx`）——`api.paradigms.list({target_kind:'diagram'})` + `hydrateShelfItem`；`use-paradigm-space-filters.ts` 在 diagram kind 下**额外产出 engine 段**（`:232` 的条件 `sections.push(sectionEngine)` 只对 diagram 生效）；空态 CTA `instanceListHref('diagram')` → `/diagram-sets`；其余骨架（搜索/排序/圈选/FilterRail）与 P21 同源。

### 值得保留的设计语言与交互资产

- engine facet 是本 kind 的差异化资产——图范式天然按引擎分族，筛选语义贴合用户心智（"只看 drawio 范式"）。
- 与 P13 图列表的镜像关系成立：图集页（P13）圈选提取 → draft → 本页落点，跨模块动线一致。
- 卡片 `ParadigmSpaceCard` 的实例绑定展示让"这个范式管哪些图"可见。

### UI 问题

- engine facet 的标签是引擎裸名（mermaid/drawio/…），无图标/无计数之外的上下文——与 P13/P14 的 `ENGINE_META`（icon+label）语言不一致，应复用同一引擎展示组件。
- 顶部行与搜索/排序控件问题同族（手写 input + `.cs-select`），不再重复论证，修复走 P21 #1 的共享改动。
- 卡片中 diagram 实例缩略信息（名称/描述截断）密度高，engine 徽章与范式 kind 徽章并排时色彩体系需统一（`ParadigmKindBadge` vs engine Tag）。

### UX 问题

- 图范式与"发布到 Market"的关系：diagram 实例可发布（P13 抽屉的发布流），但范式本身是否可发布/共享不在本页语义内——当前只读消费，无歧义但需在文案上区分"我的范式"与"市场范式"（来源 facet 已覆盖 builtin 维度）。
- 提取动线：从 P13 圈选图集 → `/paradigms/draft` → 新范式落本页——页内（非空态）无"再提取"入口，与 P21 #4 同方案。
- N+1 水合与全量列表问题同 P19/P21 结论。
- engine facet 只在 diagram kind 出现——用户在 codeset/document 空间看不到（正确），但 facet 定义是条件 push 的隐式逻辑，需显式清单化防回归（P21 #5 覆盖）。

### 桌面与移动端升级蓝图

桌面：FilterRail(3)+卡网格(9)；engine facet 置 facet 列表首位（本 kind 最高频维度）。移动：筛选折叠面板内 engine 段同样置顶；卡片单列。

### a11y

- engine facet 选项需可访问名（引擎裸名即可）+ `aria-pressed` 选中态（FilterRail 既有语义，逐段验收）。
- 卡内 engine 徽章若仅颜色区分需文本同行（`ENGINE_META.label`）。

### 可感知性能

- 同 P21（N+1/缓存互通）；engine facet 计算为本地 useMemo，无额外请求。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/modules/paradigms/pages/_components/use-paradigm-space-filters.ts` | engine facet 图标化：往 facet item 的 `icon` 字段传 `ENGINE_META`（`@/components/graph-renderer`）的引擎图标 + label——已确认 `FilterRailItem.icon?: ReactNode`（`src/components/hf/FilterRail.tsx:15`）原生支持，**不改 FilterRail** | 引擎展示与 P13/P14 同语言 | 无 |
| 2 | `src/modules/paradigms/pages/_components/use-paradigm-space-filters.ts` | engine 段提为 diagram kind 首个 facet 段（仅在 `engineValues.length>=2` 的既有显示条件下生效） | 最高频筛选维度优先；单引擎数据态不空挂标题 | 无 |
| 3 | `src/modules/paradigms/pages/space-page.tsx` | 顶部行/圈选条共享修复（随 P21 #1/#2 一并落地，本页同步受益） | 三 kind 同骨架一次修 | P21 #1/#2 |
| 4 | `src/components/paradigms/ParadigmSpaceCard.tsx` | diagram 实例徽章（engine Tag）与范式 kind 徽章色彩体系统一；实例深链 `/diagram-sets/[id]` | 徽章语义不打架 | P14 引擎 Tag 语言 |
| 5 | `src/modules/paradigms/pages/space-page.tsx` | 非空态页头"提取范式"次按钮（→ `/diagram-sets`） | 提取动线闭环 | 随 P21 #4 同批 |
| 6 | `src/modules/paradigms/pages/space-page.tsx` | 空态文案按 diagram 语义校准（"还没有图范式——从图库圈选提取第一个"），CTA 至 `/diagram-sets` | kind 级文案精度 | `messages/*.json`（`paradigms.space.empty*` 已参数化 kind，仅校对） |

### 可量测验收标准

1. 准备含 ≥2 种不同引擎的 diagram 范式 fixture：FilterRail 出现 engine 段且为首个 facet 段（维持 `engineValues.length>=2` 显示条件），选项带引擎 icon+label（非裸名）。
2. 单一引擎（或零范式）的 diagram 数据态：engine 段不出现；codeset/document kind 任何数据态下均不出现 engine 段。
3. 空态 CTA 跳 `/diagram-sets`；非空态有"提取范式"入口。
4. 卡内 diagram 实例链接跳 `/diagram-sets/[id]`；engine 徽章与 kind 徽章可区分。
5. 圈选融合与模式横幅行为与 P21 一致（共享件）。
6. 移动 375：engine facet 在折叠面板内可用、卡片单列。

### 优先级、工作量、风险与顺序

- 优先级：P2（#1/#2 为本 kind 独有项，其余随 P21 共享批）。
- 工作量：S（0.5 天，P21 批之后增量小）。
- 风险：engine facet 的条件 push 逻辑改显式清单时注意 diagram 唯一性；`ENGINE_META` 依赖仅限展示层。回归面：三 kind 空间页 facet 矩阵。
- 顺序：#2→#1→#4→（P21 批 #3/#5/#6 顺带落地）。

## P23 — /paradigms/document

### 页面使命、用户任务与源码证据

document 类范式的镜像空间：主体是"作用于文档资产的范式"（写作规范、结构模板、风格约定），范式卡展开挂着绑定的 document 实例。用户任务：筛选/搜索文档范式；圈选融合；空态跳 `/doc-collections` 提取；从卡内实例深链进入文档阅读（P16）。

证据链：入口 `(dashboard)/paradigms/document/page.tsx`（5 行）→ `ParadigmSpacePage kind="document"`（`space-page.tsx`）——`api.paradigms.list({target_kind:'document'})` + `hydrateShelfItem`；facet 五段（origin/visibility/binding/curation/version，无 engine 段）；空态 CTA `instanceListHref('document')` → `/doc-collections`；提取动线来自 P15 资料库的圈选浮动条（→ `/paradigms/draft`）。

### 值得保留的设计语言与交互资产

- 文档范式的提取动线（P15 圈选 → draft → 本页）与 codeset/diagram 完全同构——用户学一次就会。
- facet 中的"策展（curation）"维度对文档范式特别有意义（人工确认 vs 自动提取的质量分层）。
- 卡内 document 实例深链（`/doc-collections/[documentId]`）接 P16 沉浸阅读——"范式 ⇄ 实例"双向导航闭环（与 P20 反链同源）。

### UI 问题

- 文档范式卡的内容预览（summary 截断）比图范式更依赖文字——卡片文字密度在三 kind 中最高，`line-clamp` 与字号需要按长文语义校准（与 P15 的 paper-list 文字语言同源，可借鉴其排版）。
- 顶部行/搜索/排序控件问题同族，修复走 P21 #1 共享改动。
- 文档范式常含 markdown 正文摘要，卡片直接渲染纯文本截断——无格式感知（标题/加粗符号裸露），观感糙。

### UX 问题

- 文档范式的"应用"动作语义：用户在 P16 编辑器里是否感知某文档绑定了范式？（`ParadigmSoulStrip` 在 P16 header 已提供入口——本页是反向视角，动线闭环。）
- 非空态无"再提取"入口（与 P21/P22 同方案，P21 #4 同批）。
- N+1 水合与全量列表问题同 P19 结论。
- 文档范式标题多为自然语言短句，搜索（title+summary）已覆盖；无正文全文搜索（draft 态 body 不在列表数据内，属合理边界）。

### 桌面与移动端升级蓝图

桌面：FilterRail(3)+卡网格(9)；卡片文字区行高调优（文档范式偏长文）。移动：单列长卡，预览文字截断行数减少（移动端少即是多）。

### a11y

- 卡片内长摘要截断的信息可达性：以可聚焦 disclosure（展开/收起按钮，`aria-expanded`/`aria-controls`）呈现全文，不用 `title` 悬浮（移动/键盘不可达）——落点 `ParadigmShelfCard.tsx` 的 `ParadigmShelfCardContent`（实施表 #2）。
- 其余同骨架（圈选 `selectAriaLabel`、facet `aria-pressed`），随共享件验收。

### 可感知性能

- 同 P21（N+1/缓存互通）；文档范式卡无图片资产，渲染成本为三 kind 最低。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/components/paradigms/ParadigmShelfCard.tsx`（`ParadigmShelfCardContent`） | 文档范式卡的摘要排版：markdown 符号剥离（标题#/加粗**标记在截断前 strip），`line-clamp` 行数与行高按长文校准 | 文档范式可读性（本 kind 文字密度最高） | strip 工具（`extractFirstParagraph` 已有同类能力，`@/lib/tag-color`） |
| 2 | `src/components/paradigms/ParadigmShelfCard.tsx`（`ParadigmShelfCardContent`，摘要实际渲染处） | 截断摘要改可聚焦 disclosure："展开全文/收起"按钮（`aria-expanded` + `aria-controls` 指向摘要区 id），全文进 DOM 而非靠悬浮——鼠标/触摸/键盘三通道可达 | `title` 悬浮在移动与键盘下不可达，不能作最终 a11y 方案 | 无 |
| 3 | `src/modules/paradigms/pages/space-page.tsx` | 顶部行/圈选条共享修复（随 P21 #1/#2 一并落地） | 三 kind 同骨架一次修 | P21 #1/#2 |
| 4 | `src/modules/paradigms/pages/space-page.tsx` | 非空态页头"提取范式"次按钮（→ `/doc-collections`） | 提取动线闭环 | 随 P21 #4 同批 |
| 5 | `src/modules/paradigms/pages/space-page.tsx` | 卡内 document 实例深链指向 `/doc-collections/[documentId]`（P16），并验证 `ParadigmSoulStrip` 在 P16 的反向入口存在 | 范式 ⇄ 实例双向导航闭环 | P16（已验证 headerStrip 含 SoulStrip） |
| 6 | `src/modules/paradigms/pages/space-page.tsx` | 空态文案按 document 语义校准（"从文档库圈选提取写作范式"） | kind 级文案精度 | `messages/*.json`（已参数化，仅校对） |

### 可量测验收标准

1. 文档范式卡摘要不出现裸露 markdown 标记（`#`、`**` 被剥离）；截断摘要经可聚焦"展开全文"按钮呈现完整文本（键盘与触屏可达）。
2. 空态 CTA 跳 `/doc-collections`；非空态有"提取范式"入口。
3. 卡内 document 实例链接跳 `/doc-collections/[documentId]`；P16 页头 SoulStrip 反向可见（双链闭环抽验）。
4. document kind 下 facet 为五段（无 engine 段）。
5. 圈选融合与模式横幅行为与 P21 一致（共享件）。
6. 移动 375：长文摘要截断行数合理、卡片单列、融合条不遮内容。

### 优先级、工作量、风险与顺序

- 优先级：P2（#1/#2 为本 kind 独有可读性项）。
- 工作量：S（0.5 天，P21 批之后增量小）。
- 风险：摘要 strip 仅影响展示层，不动数据；`ParadigmSpaceCard` 三 kind 共用，排版改动需同时验收 codeset/diagram 卡。回归面：三 kind 空间页卡片视觉。
- 顺序：#1→#2→#5→（P21 批 #3/#4/#6 顺带落地）。

## P24 — /paradigms/draft

### 页面使命、用户任务与源码证据

手工提取范式的画布：从各资产列表（P05 codesets / P13 diagram-sets / P15 doc-collections）圈选后携 `?assets=<JSON>` 进入；AI 起草（`api.paradigms.createDraft`）→ 用户修订四字段（title/summary/body_markdown/applicability）→ 保存并自动绑定资产（`api.paradigms.create` + links）→ 跳 P20 详情。

证据链：入口 `(dashboard)/paradigms/draft/page.tsx`（26 行）——`parseCanvasAssets` 校验 query：JSON.parse 失败或条目缺 `asset_kind∈{codeset,document,diagram}`/string id/name 即**静默丢弃**（返回 []）；画布 `src/components/paradigms/ParadigmDraftCanvas.tsx`（150 行）——`drafting` 初始 `true`，首效 `useEffect` 只在 `assets.length > 0` 时才调 `createDraft('')`；intent 重起草（`createDraft(intent)`）；`targetKindForAssets` 推导目标类型；保存校验 title 非空（toast）；成功 `router.push('/paradigms/{id}')`；取消 `router.back()`。

### 值得保留的设计语言与交互资产

- 双栏画布（300px 源资产列 + 起草区）信息架构清晰；`parseCanvasAssets` 的逐字段校验方向正确（不信任 query）。
- AI 起草与人工修订的边界清楚（起草可改、intent 可重起草、保存显式触发）。
- 保存后跳详情页（P20）动线闭环；`serializeHandmadeCreate` 集中组装 create 载荷。

### UI 问题

- 起草区在 `drafting` 时 `pointer-events-none opacity-60` + 仅一个 12px spinner——没有骨架，用户以为页面卡死。
- intent 输入条的"重新起草"按钮是裸文本按钮（`cs-paradigm-mark` 自定义类），与 `ui/Button` 语言不一致。
- 源资产卡（aside）在小屏堆叠于起草区上方，长列表时起草区被推到第二屏。
- 四字段编辑全是裸 `<input>/<textarea>`（ring 风格手写）——与 `ui/Input/Textarea` 双轨（P20 的 ParadigmEditForm 用的是 ui 件）。

### UX 问题

- **空 assets 时页面死锁（真实缺陷级）**：`drafting` 初始 `true`，而 `useEffect` 只在 `assets.length > 0` 时调 `createDraft`——直接访问 `/paradigms/draft`（无参数）、`?assets=` 非法 JSON、或条目被校验丢弃后 `assets=[]` 时，`drafting` 永远停在 `true`：字段区 `pointer-events-none opacity-60` + spinner 常转、保存按钮 `disabled`，页面无任何出路说明。这是深链健壮性缺口：非法/缺失参数应显示"请从资产列表圈选进入"的引导态。
- `parseCanvasAssets` 静默丢弃非法条目——用户从旧收藏/手改 URL 进入时，参数部分有效也不告知（应给"已忽略 N 个无效条目"提示）。
- 资产数量与 URL 预算：query 里塞几百个资产时 `source_asset_refs` 全量提交且 URL 本身可能超长——但**不能用截断解决**（发送端允许任意圈选，截断即丢用户选择）。方案已定为共享 helper `src/modules/paradigms/selection-handoff.ts`（实施表 #2：版本化 key + TTL 30min + 6000 字符 URL 预算常量），v2 后端 selection/draft token 恢复可分享性（**后端请求**）。
- 取消是 `router.back()`——深链直达（无历史）时 back 无去处（应回落 `/paradigms`）。
- 起草进行中切字段区 disabled 但 intent 条可重复点"重新起草"（`disabled={drafting}` 已有，好）。

### 桌面与移动端升级蓝图

桌面：300px aside + 起草区；移动：aside 折叠为"N 个源资产"可展开条（默认收起，起草区优先）。

### a11y

- intent 输入与 label 关联已有（`htmlFor={intentId}`）；四字段用 `aria-label`（已有）。
- 起草状态需 `aria-live`（"AI 起草中/完成"）而非仅 spinner。
- 空 assets 引导态落地后：主操作按钮键盘可达。

### 可感知性能

- `createDraft` 是 LLM 调用——等待不可承诺时长，反馈改为：阶段状态（连接中/生成中/收尾）+ 已耗时计时 + 可取消（AbortController）与失败可重试，不写任何秒数估计。
- 重复进入（同 assets）无缓存——React Query 化 `createDraft` 无意义（mutation），保持。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/components/paradigms/ParadigmDraftCanvas.tsx` | 空 assets 引导态修复：`assets.length === 0` 时 `drafting` 置 `false` 并渲染引导（"从 codesets/图库/文档库圈选资产后再来"+ 三个入口链接）——修复 `drafting` 初值依赖 `useEffect` 触发的死锁 | 深链健壮性（非法/缺失参数不死页） | 无（纯前端） |
| 2 | 新建 `src/modules/paradigms/selection-handoff.ts` + `src/modules/paradigms/pages/draft-page.tsx` + 三发送端（`codesets/page.tsx`、`diagram-sets/pages/list-page.tsx`、`doc-collections/page.tsx`）+ `src/components/paradigms/ParadigmDraftCanvas.tsx` | 圈选交接 helper（**不做截断**）：helper 导出 `writeSelection(kind, payload): string` / `readSelection(key): payload | null`——key 为版本化前缀 `cs-paradigm-selection/v1/<uuid>`（`crypto.randomUUID()`），payload 含 `kind: 'draft-assets' \| 'fusion-ids'`、数据、`createdAt`；TTL 30 分钟（读时惰性过期清理，**不读后删除**，刷新可恢复）；只按前缀+UUID 格式校验后读，不枚举任意 sessionStorage。发送端逻辑：编码后 URL ≤ 集中常量 `ENCODED_URL_BUDGET`（6000 字符，helper 内定义并带测试）时保持既有 `?assets=`/`?ids=`；超预算时写 sessionStorage、改传 `?selection_key=<uuid>`。接收端（draft-page）：先读 `selection_key`（经 helper），否则走现有 `parseCanvasAssets`；复用既有 parser 校验 kind/shape；key 缺失/过期/跨 tab 时显示可恢复错误态（"圈选现场已失效，请回来源页重新圈选"），`from` 参数决定来源去向（#5） | 超 URL 预算零丢失交接；单点实现可测 | `src/__tests__/paradigms/selection-handoff.test.ts`（新建：写入/读取/TTL 过期/伪造 key 拒绝/刷新保留）；v2 后端 selection token 仍列后端请求 |
| 3 | `src/lib/api/domains/paradigms.ts`（`createDraft`）+ `src/components/paradigms/ParadigmDraftCanvas.tsx` | 起草可取消贯通：`createDraft` 增加可选 `options?: { signal?: AbortSignal }` 并透传 `fetchApi`（`fetchApi` 已接收 `RequestInit`，`src/lib/api/_client.ts:285`——只需新增参数，无底层改动）；Canvas 每次起草建 `AbortController`，提供"取消"按钮（走取消路径），重试/卸载/重起草时 abort 旧 controller；`AbortError` 静默忽略不显示为失败。起草中骨架（四字段骨架条）+ `aria-live` 状态文案 + 已耗时计时；取消只终止网络请求，不丢已编辑字段/已选来源 | 长等待可中断；骨架可感知 | `src/__tests__/paradigms/draft-canvas-cancel.test.tsx`（新建：取消后请求被 abort、字段保留、无失败 toast） |
| 4 | `src/components/paradigms/ParadigmDraftCanvas.tsx` | 四字段编辑件换 `ui/Input/Textarea`；"重新起草"按钮换 `ui/Button variant="outline"` | 控件双轨收编 | 无 |
| 5 | `src/components/paradigms/ParadigmDraftCanvas.tsx` + 发送端（`codesets/page.tsx`、`diagram-sets/pages/list-page.tsx`、`doc-collections/page.tsx` 的圈选浮动条） | 取消目的地确定化：发送端在 `?assets=` 之外附带 `from=<站内路径>`（经 `safeRedirect` 归一化）；画布取消按钮跳 `safeRedirect(from)`，缺失/非法时回落 `/paradigms`——不做浏览历史探测（历史栈无法证明上一页属于本流程） | 深链直达与圈选进入都有确定出路；URL 向后兼容（无 `from` 走回落） | 三个发送端各自加 `from`；`safeRedirect` 现成 |
| 6 | `src/components/paradigms/ParadigmDraftCanvas.tsx` | 移动端 aside 折叠为"N 个源资产"disclosure（`aria-expanded`），默认收起 | 起草区移动优先 | 无 |

### 可量测验收标准

1. 直接访问 `/paradigms/draft`（无参数）：显示引导态与三个圈选入口链接，无常驻 spinner、无死锁字段。
2. `?assets=` 为非法 JSON / 缺字段条目：有效条目正常进入画布，并提示"已忽略 N 个无效条目"。
3. 圈选 30 个资产进入：全部 30 个源资产出现在画布（零丢失）；URL 超预算时发送端写 `cs-paradigm-selection/v1/<uuid>` 并改传 `?selection_key=`，接收端恢复全部选中；**刷新页面后现场仍可恢复**（key 不读后删除）；伪造/过期 key 显示可恢复错误态并指向确定来源页。
4. AI 起草中有骨架、阶段状态与已耗时显示；点"取消"后 Network 面板可见请求被 abort（`AbortError` 不产生失败 toast），已编辑字段与已选来源保留；重试以新 controller 重发；保存空 title 被拦截并 toast。
5. 从 codesets 圈选进入：取消跳回 `/codesets`（`from` 生效）；直接粘贴 URL 进入：取消回落 `/paradigms`。
6. 移动 375：源资产默认收起、起草区首屏可见、保存按钮可达。

### 优先级、工作量、风险与顺序

- 优先级：P1（#1/#2 深链死锁与参数诚实是功能缺陷级）。
- 工作量：S—M（0.5—1 天）。
- 风险：`createDraft/create` API 契约不动；`serializeHandmadeCreate` 载荷形状不动；`targetKindForAssets` 推导逻辑不动。回归面：三个列表页的圈选→draft→保存→详情动线（P05/P13/P15 联动验收）。
- 顺序：#1→#2→#3→#4→#5→#6。

## P25 — /paradigms/fuse

### 页面使命、用户任务与源码证据

范式融合画布：从货架（P19）或三个 kind 空间页（P21—P23）圈选 ≥2 个范式后携 `?ids=` 进入；拉取各范式 → AI 融合起草（`api.paradigms.createFusionDraft`）→ 冲突标注审阅 → 选择继承资产 → 保存为新范式（自动融合绑定）。

证据链：入口 `(dashboard)/paradigms/fuse/page.tsx`（21 行）——`selectedIds` 解析 `?ids=`（按 `,` 切分 + `Set` 去重，无格式/归属校验）；`useQuery(['paradigms','fusion-sources',ids])` 以 `Promise.all(ids.map(api.paradigms.get))` 逐个拉取；画布 `src/components/paradigms/FusionParadigmCanvas.tsx`（122 行）——`<2` 个范式时显示"至少选择两个"引导（含返回货架按钮）；`createFusionDraft({paradigm_ids})`；冲突行（`isConflictLine`）渲染为 amber 注释卡（`ConflictAnnotations`）；继承资产 checkbox（fieldset/legend 语义）；保存 `serializeFusionCreate` → `api.paradigms.create` → 跳详情。

### 值得保留的设计语言与交互资产

- `<2` 引导态存在（有返回货架 CTA）——比 P24 的空参数处理健康（P24 死锁，本页有出路）。
- 冲突标注（amber 卡逐条列出 markdown 中的冲突行）是融合场景的关键可读性设计。
- 继承资产用 `fieldset/legend` + 关联 label 的 checkbox 组——表单语义正确。

### UI 问题

- **加载期状态闪烁**：`fusion-page` 拉取期间 `query.data` 为 `undefined` → 画布收到 `paradigms=[]` → 直接渲染"至少选择两个"引导——用户从货架带 3 个 id 进来，会先看到"你没选够"的错误信息再跳变到画布。需要 loading 骨架门。
- 源范式卡（aside）只显示 origin 徽章 + 标题 + 摘要截断，无版本/更新时间——融合决策所需上下文偏少。
- 冲突注释卡与正文 textarea 分离（注释在上、mono 编辑在下），定位冲突对应正文位置靠肉眼。
- 保存按钮 `disabled={!draft || drafting || saving}`，drafting 中无骨架（仅 spinner）。

### UX 问题

- **单个非法 id 拖垮全部**：`Promise.all` 任一 `api.paradigms.get` 404/403（旧收藏、手改 URL、已删除范式）→ 整个 query 失败 → `query.data ?? []` → 显示"至少选择两个"——真实原因（某 id 失效）被完全掩盖。应 `Promise.allSettled` + 逐项标注失效 id。
- `?ids=` 数量与交接：URL 预算内直传，超预算走 selection handoff（P24 #2 同一 helper）；拉取用 `map-with-concurrency`（4 路、保序、逐项成败），失效 id 逐项可见（上条）——不丢任何选中项。
- 融合是 LLM 长任务，`createFusionDraft` 期间仅 spinner——与 P24 同族的骨架/进度文案缺失。
- 保存成功后跳详情；取消 `router.back()`（深链直达时无历史，与 P24 #5 同方案）。
- `ConflictAnnotations` 只渲染 `isConflictLine` 命中的行——冲突行的判定规则（`canvas-model.ts`）对非英文/变体标记的覆盖需在实施时顺带验证（本页评审标注为回归测试点）。

### 桌面与移动端升级蓝图

桌面：300px 源列 + 起草区；移动：源列折叠（同 P24 #6）；继承资产 checkbox 组在移动端单列保持。

### a11y

- checkbox 组 `fieldset/legend` + `htmlFor` 已正确，好。
- 加载/失败态需 `aria-live`；失效 id 列表用 `role="alert"`。
- 冲突注释卡 `role="note"`。

### 可感知性能

- N 个范式 N+1 请求（与 P19/P20 同族）——v1：并发上限 + 逐项状态（加载中/成功/失效）渲染。
- `createFusionDraft` LLM 等待需骨架。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/modules/paradigms/pages/fusion-page.tsx` | 加载骨架门：`query.isLoading` 时渲染双栏骨架，不把空数组喂给画布（消除"至少选两个"的状态闪烁） | 首屏状态正确 | 无 |
| 2 | 新建 `src/modules/paradigms/map-with-concurrency.ts` + `src/modules/paradigms/pages/fusion-page.tsx` | 有界并发拉取（真实实现落点，原生 `Promise.allSettled` 无并发上限）：helper 为 worker-pool——并发 4、保持输入顺序、每项产出 `{status:'fulfilled' \| 'rejected', value \| reason}`；fusion-page 用它拉全部 id，rejected 项收集并在画布上方 `role="alert"` 列出（"N 个范式无法加载，可能已删除或无权限"），fulfilled 项继续 | 非法 id 不拖垮整体；洪峰受控且零丢失 | `src/__tests__/paradigms/map-with-concurrency.test.ts`（新建：并发上限、顺序保持、mixed 结果） |
| 3 | `src/modules/paradigms/pages/fusion-page.tsx` + 两发送端（`paradigms/pages/list-page.tsx`、`paradigms/pages/space-page.tsx`）+ 共享 `selection-handoff.ts`（P24 #2 同一 helper，`kind: 'fusion-ids'`） | 长 `?ids=` 交接复用同一 selection handoff：编码 URL ≤ `ENCODED_URL_BUDGET` 保持 `?ids=`；超预算发送端写 sessionStorage 改传 `?selection_key=<uuid>`，fusion-page 经 helper 读回 id 列表（`fusion-ids` kind 校验）；key 缺失/过期/跨 tab 显示可恢复错误态；`<2` 个有效 id 不发融合请求直接显示引导态 | 圈选多少带多少，URL 物理上限内零丢失 | P24 #2 helper；`src/__tests__/paradigms/selection-handoff.test.ts` |
| 4 | `src/lib/api/domains/paradigms.ts`（`createFusionDraft`）+ `src/components/paradigms/FusionParadigmCanvas.tsx` + 发送端 `from` | 融合起草可取消与骨架：`createFusionDraft` 增加可选 `{ signal }` 透传 `fetchApi`（与 P24 #3 同一模式）；Canvas 每次起草建 controller，取消/卸载/重起草 abort，`AbortError` 不显示为失败；起草中骨架 + 阶段状态/已耗时；取消目的地确定化：发送端附带 `from`（`safeRedirect` 归一化），画布取消跳 `safeRedirect(from)`，缺失/非法回落 `/paradigms`——不做浏览历史探测 | 长任务可中断；深链出路确定 | P24 #3 的 API 参数模式；`src/__tests__/paradigms/fusion-canvas-cancel.test.tsx` |
| 5 | `src/components/paradigms/FusionParadigmCanvas.tsx` | 源范式卡补版本/更新时间 meta；冲突注释卡 `role="note"` | 融合决策上下文；a11y | 无 |
| 6 | `src/components/paradigms/canvas-model.ts`（`isConflictLine`） | 冲突行判定补回归测试（中英标记/变体），必要时放宽规则 | 冲突标注召回率 | `src/__tests__` 新增 |

### 可量测验收标准

1. 带 3 个有效 id 进入：加载期显示骨架，绝不闪现"至少选择两个"。
2. `?ids=` 含 1 个失效 id + 2 个有效 id：画布正常渲染有效项，顶部 `role="alert"` 列出失效 id；拉取并发峰值 ≤4（DevTools Network 面板断言）。
3. 大集合交接：圈选导致编码 URL 超 `ENCODED_URL_BUDGET` 时，发送端写 `cs-paradigm-selection/v1/<uuid>` 并改传 `?selection_key=`；接收端恢复**全部**选中（零丢失）；刷新后现场仍可恢复（不读后删除）；伪造/过期/跨 tab key 显示可恢复错误态；仅 1 个有效 id 时不发融合请求直接显示引导态。
4. 融合起草中有骨架、阶段状态与已耗时；点取消后请求被 abort（`AbortError` 无失败 toast），已编辑字段与继承选择保留；冲突注释卡可见时 `role="note"`。
5. 深链直达时取消按钮回落 `/paradigms`；从货架进入时取消返回货架（`from` 生效）。
6. 移动 375：源列折叠、继承 checkbox 组单列可操作、保存按钮可达。

### 优先级、工作量、风险与顺序

- 优先级：P1（#1/#2 状态正确性）；#3/#4 P2。
- 工作量：S—M（0.5—1 天）。
- 风险：`createFusionDraft/create` 契约不动；`serializeFusionCreate` 不动；`selectedIds` 解析保持向后兼容（逗号分隔）。回归面：P19/P21—P23 圈选融合动线 + 融合保存手工矩阵。
- 顺序：#1→#2→#3→#4→#5→#6。

## P26 — /skills

### 路由性质与源码证据

`src/app/(dashboard)/skills/page.tsx`（8 行）：服务端组件内直接 `redirect('/tack/skills')`。文件注释自述：/skills 曾是与 /tack/skills 打同一端点（`agent.listSkills`）的重复浏览视图，建仓后零维护、顶部导航自 2026-06-28 起硬过滤；技能的正式家在 Tack 控制台，本路由保留做兼容 alias（Cody 导航 / market 深链 / 旧收藏）。

### 评估

- **redirect 类型**：服务端 `redirect()`（307 临时语义）——与 P06 同级，是正确的选择：`/tack/skills` 是当前家，但 alias 的存续期不应被浏览器永久缓存（一旦未来技能页再迁移，307 不留旧映射）。**不应**改为中间页（增加一次点击与维护面）或 `permanentRedirect`（永久缓存会锁死迁移自由度）。
- **空白闪烁**：服务端渲染期即抛 redirect，无 HTML 主体产出、无 JS 依赖——无白屏窗口（对比 P35 的客户端 `router.replace`，本路由无此问题）。
- **历史栈**：浏览器地址栏直接落在 `/tack/skills`，后退键回到 /skills 之前的页面，不形成循环。
- **目标有效性**：`/tack/skills`（P33）存在且完整（已在本批 P33 冻结清单内，批次四评审）——无死链。
- **别名兼容价值**：`skills` manifest 声明的 routes 为 `/skills`（`src/modules/skills/manifest.ts:15`），middleware 模块门按它判定 skills 模块开关——alias 承担模块门匹配职责，已验证。旧消费方（Cody 导航/market 深链/旧收藏）仅见 redirect 文件内的历史注释，当前 `src` 中除 manifest 外无运行时代码 literal 消费 `/skills`——保留 alias 的理由是兼容存量外部入口（书签/文档/第三方引用），而非已验证的站内调用方。**保留**。
- **a11y**：无渲染 UI，无焦点/公告问题。

### 实现落点

| # | 目标文件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/skills/page.tsx` | 保持现状；注释补一句"307 语义与模块门匹配职责有意保留，勿改 permanentRedirect 或中间页" | 防后续误改缓存语义/误删 alias | 无 |
| 2 | `e2e/nav-alignment.spec.ts`（既有文件，新增断言） | 新增断言：`/skills` → `/tack/skills` 落地且地址栏为目标 | alias 回归 | 随 P33 批次执行 |

### 验收标准

1. 直接 GET `/skills`：返回跳转并落在 `/tack/skills`，地址栏无 `/skills` 残留，无白屏。
2. 后退键不回到 `/skills` 形成跳转循环。
3. `NEXT_PUBLIC_DISABLED_MODULES=skills` 时访问 `/skills`：middleware 按 manifest routes 匹配并 rewrite 到 `/module-disabled`（alias 的模块门职责生效）。
4. 兼容契约测试（不假设站内调用方）：在既有 `e2e/nav-alignment.spec.ts` 中新增断言验证 `/skills` → `/tack/skills` 落地、地址栏为目标、页面渲染技能列表——只要契约保持，任何存量外部入口（书签/文档/第三方引用）即持续可用。

### 优先级与工作量

P3（注释级维护 + e2e 联动）。工作量：XS。风险：无功能改动。顺序：随 P33 批次验收。

## P27 — /studio

### 页面使命、用户任务与源码证据

AI 协同创作工作台（三栏壳）：左资产树（个人空间/任意 codeset 项目空间）│ 类型感知画布（markdown/图类引擎的编辑+预览）│ AI 面板（标注/引用/生成/修改）。任务：管理空间文件（新建/重命名/移动/删除/上传）；编辑内容（autosave）；圈选标注让 AI 精确修改；对话生成新资产；深链分享现场。

证据链：入口 `(dashboard)/studio/page.tsx`（16 行，`force-dynamic`，Suspense）→ `src/components/studio/StudioShell.tsx`（587 行，已全读）——`getStudioStore(scope)` 工厂（个人空间 vs `SpaceStudioStore`）；三栏：`FileTree`（264px，可折至 w-9）/`CanvasPane`（弹性）/`AiPanel`（360px，可折至 w-9，`hideAi` 可关）；autosave 800ms（`commit` origin=user）；**loadFailed 禁写闸门**（D6：内容加载失败时一切写入拒绝）；`ai-stream` 只上画布不落库、`ai-final` 才持久化（D-3 防线）；`saveNow`/`flushSave` 显式落库；⌘K 命令面板、⌘L 选区/整文件引用；`SpaceSwitcher`（lockScope=false 时）；`enableDeepLink` 读写 `?space/?path/?doc`（`pendingSelectRef` 消费一次）；AI 面板能力（annotations/references/applyEdit/spawnDiagram/vision/extractAnnotatedImage）经 `AiPanel`（1008 行）；Composer 为共享 `src/components/composer`（registry 驱动，@ 引用与 / 命令，CLAUDE.md 在案）。**ST 边界**：改动 `src/components/studio|composer`、`src/lib/studio|mermaid`、`e2e/studio-st` 触发门禁 `npm run test:st:smoke`（fail-closed），交付前需全量 `npm run test:st`（CLAUDE.md 强制纪律；本评审不实际执行）。

### 值得保留的设计语言与交互资产

- **写路径安全工程是全站最高水准**：loadFailed 禁写闸门（D6）、切文件同步清空（D-7 防污染）、流式半成品不落库（D-3）、in-flight 流中断（D-1）——全部有 ST 用例钉住，绝不许在 UI 升级中削弱。
- 深链双向同步（scope+选中文件进 URL，刷新/分享恢复），`pendingSelectRef` 消费一次不残留。
- 会话持久化（N 组：切文件/刷新恢复历史）与"画布真源是文件"的语义护栏。
- 统一壳复用（P12 Space 只读复用本壳）已验证可行。

### UI 问题

- **栏宽双固定**：树 264px + AI 360px 钉死，1280px 画布仅剩 ~600px（drawio/excalidraw 画布类编辑器尤其挤）；折叠态 w-9 是纯图标轨，展开/收起按钮只有 `title`。
- **移动态基本不可用**：三栏桌面布局在 <lg 下树即占满屏，画布与 AI 无落脚；无任何响应式降级。
- 空态分层不清：未选文件时画布空态（CanvasPane 内）与"空间为空"（树空）、"新建什么类型"（FileTree 创建菜单）三处信息各自为政，新用户首屏缺"Studio 是什么/从哪开始"的一句话引导。
- 保存状态（`saveState`：idle/saving/saved/error/load-error）已集中在 `CanvasPane` 头部实现（`CanvasPane.tsx:440—457`：状态点 + 文案 + Save/Retry 按钮），全画布统一——好；遗留点是 `load-error` 态的重试入口与错误文案的位置显著性（目前与常规保存态同行同权）。
- 折叠轨（树/AI 各一条 w-9）与 P07/P16 折叠轨是全站第三处同构实现（无 `aria-expanded`/`aria-controls`；`title` 为内联 `zh ? … : …` 双语——不是纯英文，但绕过了 messages 体系，随 i18n 收编一并迁 key）。
- **模式切换缺选中语义**：Studio 是单文件模型（无多文件 tabs——树即"打开的文件"清单，配合深链与按文件会话恢复，已覆盖多任务现场）；`CanvasPane` 按文件类型出现 reading/source/preview 等模式按钮（`CanvasPane.tsx:467—483`），是裸 `<button>` 组，无 `role="tablist"/"tab"`、无 `aria-pressed`——选中态只有样式（`bg-white shadow-sm`），读屏无法识别当前模式。评审结论：**保持单文件模型**（深链 + N 组会话恢复已提供跨文件连续性，引入 open-file tabs 会与"树=文件清单"心智重复），把模式按钮组补齐 tab 语义。

### UX 问题

- **深链失效静默**：`?path=`/`?doc=` 指向不存在的 id 时 `pendingSelectRef` 消费后无任何反馈——分享者以为接收方看到了指定文件，实际落在空画布。
- AI 能力发现性：标注（圈选评论）、⌘L 引用、/ 命令、@ 引用分散在画布/面板/键盘——无统一"能做什么"入口（帮助浮层缺失，ST 用例证明能力存在但用户不知道）。
- `aiBusy` 时的切换语义（已读 `AiPanel.tsx` 源码确认）：node 变化会 abort in-flight 流并清 busy（D-1 既有能力）——切文件能力本身保留，用户缺的是"切换将终止当前生成"的事前明示。
- `SpaceSwitcher`（lockScope=false）是跨空间唯一入口，发现性弱（头部小控件）；codeset 空间与个人空间的语义差异无说明。
- 上传（现状 + 本评审定案）：现状——`/studio` 入口只传 `enableDeepLink`，`allowUpload` 默认 `false`，P27 在任何 scope 都不显示上传；只有 `SpaceStudioView`（P12）显式传 `allowUpload`。**定案：在 `/studio` 的 codeset scope 开放上传**——复用既有 `SpaceStudioStore.uploadFile`，不新增后端能力；personal scope 显示 disabled 态 + 说明"切换到项目空间后可上传"；P12 readOnly 壳的上传行为不变（见实施表 #11 的门控推导）。

### 桌面与移动端升级蓝图

桌面：三栏宽度可调（`react-resizable-panels`，已在依赖），画布优先；折叠轨补 `aria-expanded`。移动（<lg）：单栏 + 底部三段 tab（文件/画布/AI），树与 AI 改全屏抽屉；画布 tab 为默认。

```
桌面 ≥lg:                          移动 <lg:
┌─────┬────────────────┬─────┐    ┌──────────────────────┐
│树264│   画布(弹性)    │AI360│    │ 画布 tab（默认）       │
│ ⇄w9 │  [编辑器/预览]  │ ⇄w9 │    │ (文件/AI 全屏抽屉)    │
│     │                │     │    ├──────────────────────┤
└─────┴────────────────┴─────┘    │ 底栏 [文件|画布|AI]    │
                                  └──────────────────────┘
```

### a11y

- `studio/FileTree` 是独立于 file-browser 的另一棵树（630 行）：同样需 `role="tree"/treeitem`/方向键/roving tabindex（与 P09 #5 同方案，注意两棵树分别修）。
- 折叠轨按钮补 `aria-expanded`/`aria-controls` 并 i18n（当前硬编码英文 title）。
- ⌘K 命令面板（studio/CommandPalette）与 ⌘L 引用需 `aria-keyshortcuts` 文档化 + `?` 帮助浮层。
- 编辑器键盘逃逸（Monaco/CodeMirror/Excalidraw 各自的 Tab 行为）文档化于帮助浮层。

### 可感知性能

- 三栏骨架（树/画布/AI 各自 loading）；`store.tree()` 与内容加载串行链路已有 `loading` 态——骨架与成品同构存在缺口（当前树区仅 spinner 语义），由 T3/T5 波次治理。
- `fetchStudioVisionCapability` 无条件发（P12 #5 已登记：`hideAi` 时跳过）。
- 大文件编辑的 autosave 800ms debounce 合理；`flushSave` 在 AI 计划前强制落库的设计好。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/components/studio/StudioShell.tsx` | 移动策略：<lg 单栏 + 底部 tab（文件/画布/AI），树与 AI 改全屏抽屉（复用 P09 #3 的 `hf/ResponsivePaneDrawer`） | 移动端不可用（当前三栏桌面布局） | P09 #3（`ResponsivePaneDrawer`）；改后跑 `test:st:smoke` |
| 2 | `src/components/studio/StudioShell.tsx` | 树/AI 栏宽可调（`react-resizable-panels`，已在依赖 `package.json:108`），宽度持久化 localStorage | 1280px 画布挤压 | 无新依赖 |
| 3 | `src/components/studio/StudioShell.tsx` + `FileTree.tsx` | 折叠轨按钮 `aria-expanded`/`aria-controls` + 内联双语（`zh ? … : …` 三元）收编进 `messages/*.json` 的 i18n key | 全站第三处折叠轨同构修复 | P07 #5 共享模式 |
| 4 | `src/components/studio/CanvasPane.tsx` | 空态升级：未选文件空态加入口（新建文档/新建图/上传/快捷键卡）+ 一句话定位（"左侧选文件，或让 AI 帮你起草"） | 新用户首屏无引导 | i18n key |
| 5 | `src/components/studio/StudioShell.tsx` | 深链失效反馈：`pendingSelectRef` 消费后若目标不存在，toast 提示"链接指向的文件不存在或已移动" | 深链可诊断（当前静默） | 无 |
| 6 | `src/components/studio/FileTree.tsx` | 树 a11y：`role="tree"/treeitem`、`aria-expanded/aria-selected`、方向键 + roving tabindex（与 P09 #5 同方案，studio 树独立实现） | 键盘/读屏可用 | 无 |
| 7 | `src/components/studio/StudioShell.tsx` + `CommandPalette.tsx` | `?` 键帮助浮层：快捷键（⌘K/⌘L/编辑器逃逸）、AI 能力（标注/引用/命令）一页总览；`aria-keyshortcuts` 标注 | 能力发现性 | 无 |
| 8 | `src/components/studio/AiPanel.tsx` + `src/components/studio/CanvasPane.tsx` | `aiBusy` 期间的状态明示（切换能力保留）：画布角标"生成中…"；切文件前给轻提示"将终止当前生成"（node 变化时 AiPanel 已 abort in-flight 流并清 busy——D-1 既有能力，只补可见性）；Composer 在 busy 时已是 disabled（现状），引用 chips 已存在——本条只补状态反馈，不重做已有能力 | 流式期间用户可感知，且不损失切换能力 | 无 |
| 9 | `src/components/studio/StudioShell.tsx` | `fetchStudioVisionCapability` 在 `hideAi` 时跳过（P12 #5 联动落地） | 消除多余请求 | 无 |
| 10 | `src/components/studio/StudioShell.tsx` + `src/components/studio/FileTree.tsx` | `SpaceSwitcher` 语义说明：用既有 `ui/Tooltip` 解释个人/项目空间（不依赖原生 `title`，不做一次性 coachmark）；当前 scope 在树头部持续显示 | 跨空间心智；说明可键盘/触屏触发 | `ui/tooltip`（已有） |
| 11 | `src/app/(dashboard)/studio/page.tsx` + `src/components/studio/StudioShell.tsx` + `src/components/studio/FileTree.tsx` | 上传定案（codeset scope 开放）：门控推导为 `canUpload = store instanceof SpaceStudioStore && (allowUpload prop || (!readOnly && scope.kind === 'codeset'))`——P12（`readOnly=true, allowUpload=true`）保持原行为不变；`/studio` codeset scope 新开放（`SpaceStudioStore.uploadFile` 既有能力，零后端改动）；personal scope（非 SpaceStudioStore）在 FileTree 上传位显示 disabled + "切换到项目空间后可上传"说明，不伪造可用按钮。`studio/page.tsx` 不需为此改 props（门控在壳内按 scope 推导） | 上传在创作主入口可用；能力边界对 personal scope 诚实 | `SpaceStudioStore.uploadFile`（既有）；P12 行为回归验证 |
| 12 | `src/__tests__/studio/`（既有 5 件 + 新增 `canvas-pane-mode-tabs.test.tsx`、`studio-shell-responsive.test.tsx`、`shell-upload-gating.test.tsx`）+ `e2e/studio-st/` | 前端改动配套：模式 tab 语义（#13）、移动单栏/抽屉（#1）、上传门控（#11）各落确定测试文件；涉及 `src/components/studio` 的改动按门禁跑 `npm run test:st:smoke`（fail-closed），交付前全量 `npm run test:st` 并报告 | CLAUDE.md ST 纪律；用例落点精确到文件名 | 本批不实际执行（实施阶段纪律） |
| 13 | `src/components/studio/CanvasPane.tsx`（`modeOptions` 按钮组，`:467—483`） | 模式切换定为完整 tab 语义（reading/source/preview 互斥视图）：容器 `role="tablist"`、按钮 `role="tab"` + `aria-selected`，各 tab `aria-controls` 指向对应模式面板、面板 `role="tabpanel"` + `aria-labelledby` 回指；键盘 Left/Right 循环切换、Home/End 跳首尾；移动端模式按钮在头部保持可见——维持单文件模型，不引入 open-file tabs | 选中态读屏可识别；键盘完整可操作 | `src/__tests__/studio/canvas-pane-mode-tabs.test.tsx`（新建） |

### 可量测验收标准

1. 深链 `/studio?space=<id>&path=<existing>`：打开后自动选中目标文件且内容加载；`path=<不存在 id>` 时出现"链接目标不存在"toast。
2. 移动 375：底部 tab 三态切换，树/AI 以全屏抽屉开合（ESC/遮罩可关），画布默认可见且可操作。
3. 树/AI 栏宽可拖拽调整（树 200—420px、AI 280—480px），刷新后保持。
4. 键盘-only：树方向键导航选中文件、⌘K 打开命令面板、⌘L 加引用、ESC 关面板；模式切换按钮组可 Tab 到达、左右键切换、`aria-selected` 正确；全程可见 focus。
5. 空态（未选文件）：显示新建/上传/快捷键引导，非空白画布。
6. 保存三态（saving/saved/error）在画布统一位置可见；load-error 态有重试按钮且重试成功恢复（D6 闸门回归）。
7. AI 生成中：画布角标"生成中"；切文件前出现"将终止当前生成"的明示，确认/执行后仍可切换且旧流被 abort（D-1 能力保留）；断流后画布内容不被半成品覆盖（D-3 回归断言）。
8. 折叠轨按钮 `aria-expanded` 正确、文案随 locale 切换。
9. readOnly 模式（P12 Space 壳）回归：上传/删除/编辑跳转行为不变。
10. `?` 帮助浮层可键盘打开/关闭，列出全部快捷键与 AI 能力。
11. 上传门控：`/studio` codeset scope 显示上传入口且可上传 `.md` 等文件（`SpaceStudioStore.uploadFile` 生效）；personal scope 上传位为 disabled 态并显示"切换到项目空间后可上传"；P12（readOnly+allowUpload）行为不变。
12. 门禁（实施阶段）：`npm run test:st:smoke` 通过；交付前 `npm run test:st` 全量通过并记录结果（本评审批次未实际执行）。

### 优先级、工作量、风险与顺序

- 优先级：P1（#1/#4/#5 可用性与深链正确性；#6/#7 a11y）；#2/#3/#8—#11、#13 P2。
- 工作量：L（3—4 天；#1 移动策略与 #2 栏宽是结构改动）。
- 风险：**写路径安全闸门（loadFailed/D-3/D-7/切文件清空）为禁改区**——任何布局/状态重构不得触碰 `commit`/`persistContent`/切文件 effect；`getStudioStore` 工厂与 scope 语义不动；深链读写格式不动（P12 依赖）；上传门控改动必须保持 P12 回归绿（验收 #9/#11）。回归面：全部 ST 用例（A/B/C/D/R/P/V/N 组）+ Space 壳（P12）+ studio 相关 vitest（CLAUDE.md：~59% 测试集中区不在此，但 studio ST 是硬门禁）。
- 顺序：#5（小、先落地）→#3/#9→#4→#13→#6→#2→#1→#7/#8→#10/#11→#12（全程）。

## P28 — /tack

### 页面使命、用户任务与源码证据

Tack 控制台首页（Agent 配置资产台账）：运行时状态（generation/embedding/token 用量）、六类资产 KPI（工具/技能/工作流/记忆/hooks/feature flags）、分布微图、最近变更流。

证据链：入口 `(dashboard)/tack/page.tsx`（231 行）——查询全部真实后端：`api.agent.listTools/listSkills/listAllMemories`（头部已见）、`api.agent.getConfig`（`tack-config`）、token 统计、feature flags（`flags`）；组件 `viz/StatTile/BarRow/Donut/formatNumber/seriesColor`；`PageHeader`；最近变更流按 `updated_at` 合流三类资产（`:110—125`）。

### 值得保留的设计语言与交互资产

- "注册表驱动 KPI"（metrics 数组 → StatTile 渲染，含 tone 警示：hooks 全停用时 warning）——新增指标 = 加一条定义，不堆 JSX。
- 运行时状态条把"现在用的是什么模型/配置来源"放在页首（`config?.config_source` 都显示了）——台账页的正确信息优先级。
- 最近变更流替代旧导航卡（注释明确："导航职责归还侧栏"）——页面只放信息，不放重复导航。

### UI 问题

- 六张 KPI 在 `grid-cols-2 md:grid-cols-3 xl:grid-cols-6` 下：md 三列正好两行，无留白问题；真实问题是 xl 六列每张（label+value+hint+icon）偏挤，2xl 才舒展。
- 状态条三卡（generation/embedding/token）信息层级平——token 用量与模型配置是不同量级的事，同权呈现。
- 最近变更流行内 `toLocaleString()` 直接输出（`:223`），长日期串挤 label；且未走 `formatDate`（项目已有工具）。
- BarRow/Donut 均有文本图例（已确认：BarRow label/value 直接在行内；Donut 右侧 `<ul>` 图例含 label/值/百分比）——唯一 a11y 缺口是 Donut svg 的 `aria-label` 只有 centerLabel（见 a11y 节与实施表 #6）。

### UX 问题

- **KPI"工作流"卡 href=`/tack/workflows`**——那是 P35 的客户端 redirect 页（会白屏一跳再 `router.replace` 到 `/tack/skills?mode=strategy`）；应直链 `/tack/skills?mode=strategy`。
- "Feature flags" KPI 链 `/tack/llm`——flags 编辑在 llm 页内某区，落地后无锚点定位（用户要找）。
- 查询失败与真实零值不可分（已确认现状）：列表查询（tools/skills/memories）loading/error 时数组 fallback 为 `[]`，KPI 显示 `0`——后端挂掉看起来和"真的没有资产"一模一样；运行时配置卡（generation/embedding）缺数据时显示 `—`，与 0 又是两种语言。需要一个统一的"数据不可用"表达。
- 最近变更流的"变更"只是 updated_at 新——无谁改的/改了什么（数据边界，不虚构；文案应精确为"最近更新"）。

### 桌面与移动端升级蓝图

桌面：状态条保持一行三卡；KPI `xl:grid-cols-6`→`xl:grid-cols-3 2xl:grid-cols-6`。移动：状态条单列、KPI 两列、变更流日期改相对时间。

### a11y

- 微图文本等价（已读源码确认）：`BarRow` 的 label/value 文本直接在 DOM（可访问）；`Donut` 右侧图例 `<ul>` 含 label/值/百分比（可访问）且每段 circle 有 `<title>`——真实缺口仅 svg 的 `aria-label` 只有 `centerLabel`（"条"），按实施表 #6 修。
- KPI 卡为 `Link`（StatTile 内），`aria-label` 含数值语义（"技能：12 个，管理"）。

### 可感知性能

- 五个查询并行（React Query），骨架由 StatTile/各卡自持——需核查各卡在 loading 时是否统一骨架（当前多为 `—` 直出，会有内容跳变）。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/tack/page.tsx` | "工作流"KPI 卡与最近变更流中 `execution_mode === 'strategy'` 的条目 href 同步直链 `/tack/skills?mode=strategy`（两处当前都指 `/tack/workflows`——P35 客户端 redirect 跳板） | 消一次客户端 redirect 白跳；两处一起改防回潮 | 无 |
| 2 | `src/app/(dashboard)/tack/page.tsx` + `src/components/viz/StatTile.tsx` | 加载态显式化：已确认列表查询 loading 时数组为 `[]`、KPI 显示 `0`（与真实零值无别）——给 StatTile 加 `loading` prop 渲染骨架值；`tack-config` 未就绪时配置卡同样骨架（替代 `—` 直出） | 加载/真实零值/错误三态可区分 | `viz/StatTile` 加 prop（向后兼容） |
| 3 | `src/app/(dashboard)/tack/page.tsx` | 查询失败区分：任一核心查询 error 时页首信息条（"后端连接异常，数据可能不完整"+重试） | 错误可诊断（`—` 与真实零值不可分） | React Query error 聚合 |
| 4 | `src/app/(dashboard)/tack/page.tsx` | 变更流日期固定用既有 `formatDate`（`src/lib/utils.ts`）；文案"最近变更"→"最近更新" | 精度与一致性 | 无 |
| 5 | `src/app/(dashboard)/tack/page.tsx` | KPI 网格 `xl:grid-cols-3 2xl:grid-cols-6`；"Feature flags"链接加锚点（`/tack/llm#flags`，P30 配合加锚） | 密度合理；落地定位 | P30 锚点 |
| 6 | `src/components/viz/Donut.tsx` | Donut 的 svg `aria-label` 当前只有 `centerLabel`（如"条"——读屏只能听到一个单位词）：固定改为由 data 生成的汇总描述（"记忆画像：conclusion 3 条、insight 2 条…"含各分段名称与数值）；`BarRow` 的 label/value 文本已在 DOM，无需改动 | svg 可访问名无信息量 | 无 |

### 可量测验收标准

1. "工作流"KPI 点击直达 `/tack/skills?mode=strategy`（不经 `/tack/workflows` 跳板）。
2. 查询加载中各卡显示骨架（无 `—` 闪烁）；后端 500 时页首出现错误条且可重试恢复。
3. 变更流日期格式统一（`formatDate`/相对时间），无 `toLocaleString` 直出。
4. xl 断点 KPI 每卡宽度 ≥180px 不挤压；md 断点无孤行。
5. axe：Donut svg `aria-label` 为内容汇总（非单位词）；KPI 链接可访问名含数值；色块旁均有文本标签。
6. "Feature flags"点击落地 `/tack/llm#flags` 并滚动定位（P30 锚点联动）。

### 优先级、工作量、风险与顺序

- 优先级：P2（#1/#3 最实）。
- 工作量：S（0.5 天）。
- 风险：全部为真实后端数据的只读聚合页，改动限展示层；metrics 注册表结构不动。回归面：tack 首页各数据态手工矩阵。
- 顺序：#1→#2→#3→#4→#5→#6。

## P29 — /tack/hooks

### 页面使命、用户任务与源码证据

Hook（事件驱动自动化）管理：列出全部 hook（事件类型→目标 agent/工作流）；搜索；逐条启用/停用。

证据链：入口 `(dashboard)/tack/hooks/page.tsx`（138 行）——`api.hooks.list()`（`tack-hooks`）；启停 `api.hooks.update(hook.id, {enabled: !hook.enabled})` + toast；行组件 `HookRow`（状态点 + event_type mono + target/target_id + 上次触发 + filter 摘要）；搜索为客户端过滤（event_type/target/target_id/filter 四字段）；**无创建/删除 UI**（后端注册后出现在列表——空态文案明示）。

### 值得保留的设计语言与交互资产

- 行解剖紧凑：状态点（emerald/gray）+ mono 事件名 + 目标 + 上次触发时间，一眼可读。
- 空态区分"没有 Hook"（说明 Hook 由后端注册）与"搜索无匹配"——诚实的能力边界文案。
- 启停即写即失效（`tack-hooks` invalidate），反馈链短。

### UI 问题

- **启停按钮是手写 class 串**（`actionButtonClassName`，文件顶部常量）——手写按钮问题族（P04 同类）；pending 时只显示 `...`。
- 状态点 6px 圆点（`h-1.5 w-1.5`）是唯一启停视觉——`enabled` 状态没有文字表达，色盲不可辨。
- `last_triggered_at.slice(0, 19)` 字符串截断格式化日期（`2026-07-19T12:03:38`）——不走 `formatDate`，且时区语义模糊。
- 搜索框与 P05/P21 同款手写 input（`focus:shadow-xl`）。

### UX 问题

- **列表无错误态**：`api.hooks.list` 失败时 `data` 为 undefined → `hooks=[]` → 显示"还没有 Hook"——加载失败被渲染成"没有数据"（比 P05 的错误无重试更糟，直接假象）。
- 启停反馈两处不足：`toggleMutation.isPending` 全局传递——点一行，所有行的启停按钮同时 pending/disabled（反馈错位）；启停失败只有 toast 无行级错误标记（React Query 无乐观更新，状态不变——可接受，但行内应有错误落点）。
- 启停是危险度中等的操作（停用中的 hook 不再触发自动化）——单条启停风险低可直接执行，但无"全部停用"类的批量操作（当前也无此需求证据）。
- 无创建入口是产品边界（后端注册）——但空态只说了，非空态下用户也可能想找"新建"（可在页头加说明行）。

### 桌面与移动端升级蓝图

桌面：行列表保持；移动端行内两列（状态点+主信息）堆叠，启停按钮右下。

### a11y

- 启停按钮需 `aria-pressed` + 文字标签（"启用/停用"已有文本，补 pressed 态）。
- 状态点 `aria-hidden`，状态以文字（启用中/已停用）同行。
- 搜索框 `aria-label` 已有。

### 可感知性能

- 骨架（4 条 CardSkeleton h-16）与成品行同构，好。
- 单查询无分页（已确认 `api.hooks.list()` 不接受分页参数，返回全量）——hook 数量增长后全量拉取是隐患，属**后端请求**（分页参数）；前端 v1 定案：≤100 条保持普通 map，>100 条启用已安装的 `react-virtuoso`（DOM 数量受控）。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/tack/hooks/page.tsx` | 列表错误态：`isError` 时显示带重试的错误块（不再落入"还没有 Hook"假象） | 错误与空数据可区分 | 无 |
| 2 | `src/app/(dashboard)/tack/hooks/page.tsx` | `actionButtonClassName` 手写按钮换 `ui/Button`（`size="sm" variant="outline"`）；pending 按行归属——当前 `toggleMutation.isPending` 传给每一行，点一行全部行按钮都 pending/disabled：改 `toggleMutation.variables?.id === hook.id` 判定行级 pending | 手写按钮串收编；行级反馈不错乱 | 无 |
| 3 | `src/app/(dashboard)/tack/hooks/page.tsx` | 状态文字化：状态点旁加"启用中/已停用"文本（状态点 `aria-hidden`）；启停按钮 `aria-pressed` | 色盲/读屏可达 | 无 |
| 4 | `src/app/(dashboard)/tack/hooks/page.tsx` | `last_triggered_at` 改 `formatDate`（含时区语义的相对/绝对混排，与 P04 会话时间同语言） | 日期语言统一 | 无 |
| 5 | `src/app/(dashboard)/tack/hooks/page.tsx` | 搜索框换共享 `SearchInput`（P05 #1）；页头补"Hook 由后端/配置注册，此处管理启停"说明行 | 控件收编；能力边界前置 | P05 #1 |
| 6 | `src/app/(dashboard)/tack/hooks/page.tsx` | 启停失败行级错误标记（行尾 toast 已有，补行内红色错误条 + 重试按钮） | 失败可操作 | 无 |
| 7 | `src/app/(dashboard)/tack/hooks/page.tsx` | 大列表阈值：≤100 条保持普通 map；>100 条启用 `react-virtuoso`（已在依赖），DOM 行数受控 | 数据增长后的渲染性能 | react-virtuoso（已在依赖） |

### 可量测验收标准

1. `api.hooks.list` 500 时：显示带重试的错误块，不出现"还没有 Hook"假象；重试成功恢复列表。
2. 启停按钮为 `ui/Button`，点击后 `isLoading` 且 `aria-pressed` 与状态文字同步切换。
3. 状态列同时有颜色点与文字（启用中/已停用）；读屏可播报状态。
4. 日期显示为 `formatDate` 格式（非 ISO 截断串）。
5. 搜索过滤四字段命中正确；清空搜索恢复全列表。
6. ≤100 条时 DOM 行数等于数据行数；>100 条时 DOM 行数受控于视口（Virtuoso），滚动顺序与视觉顺序一致；移动 375：行内信息不溢出、启停按钮 ≥44px 可达。

### 优先级、工作量、风险与顺序

- 优先级：P2（#1 错误假象最实）。
- 工作量：S（0.5 天）。
- 风险：只读+单 mutation 的小页，改动限展示层；`api.hooks.update` 语义不动。回归面：hooks 列表/搜索/启停手工矩阵。
- 顺序：#1→#2→#3→#4→#5→#6。

## P30 — /tack/llm

### 页面使命、用户任务与源码证据

LLM 运行时配置页：查看状态（四 StatusTile）；编辑生成模型与 Embedding（provider/model/base_url/api_key/参数）；配置 Agent 路由（provider 绑定）、工具级路由（tool routes）、执行参数与功能开关（feature flags）。

证据链：入口 `(dashboard)/tack/llm/page.tsx`（470 行）——**全部真实后端**：`api.agent.getConfig`（`tack-config`）、`api.agent.getToolRoutes`；mutation `updateGenerationConfig/updateEmbeddingConfig/updateFlag/updateProviderBindings/updateToolRoutes`（均带 toast 错误处理）；表单态 `genDraft/embDraft` 由 `useEffect` 跟随服务端数据重置（`:86—92`）；**无 isError 分支**：`data?.generation ?? DEFAULT_GENERATION`（`:76—77`）——查询失败时渲染厂商默认值（deepseek/siliconflow，`configured:false`）；`SecretField` 显示 `api_key_masked` 掩码；`ConfigPanel/ConfigSection/StatusTile` 页内私有组件。

### 值得保留的设计语言与交互资产

- 状态条（四 StatusTile：generation/embedding/默认路由/token）+ 配置双面板 + 路由/执行/开关三区的信息架构完整，配置源（`config_source`）明示。
- API Key 掩码展示（`api_key_masked`）+ 输入覆盖式更新——密钥处理得当（不回显真值）。
- 每区独立 submit + `isPending` + toast 错误反馈；`humanizeGoDuration` 的 timeout 人性化 hint。
- 真实后端无蓝图数据（与 P32 models 页的 localStorage 暂存形成对照——本页是正式配置面）。

### UI 问题

- 470 行单文件：ConfigPanel/ConfigSection/StatusTile/各 Field 全在页内——组件粒度粗，但这些私有组件视觉一致性好。
- 配置双面板字段密集（生成面板 8 字段），`grid xl:grid-cols-2` 内每面板再无分组——api_key 与 max_tokens 视觉同权。
- StatusTile 的 `active` 语义不统一（configured/boolean>0/active 三种判据），徽标颜色同绿不同义。
- Tool Routing 与 Agent Routing 两个"路由"区并排（`xl:grid-cols-2`），命名近似易混（一个是 provider 绑定、一个是工具级路由）。

### UX 问题

- **查询失败渲染默认值（真实风险）**：`getConfig` 失败时无 `isError` 分支，`data?.generation ?? DEFAULT_GENERATION` 让用户面对一个看似真实的 deepseek 默认表单——提交会把默认值写进后端（覆盖真实配置）。查询失败必须显式错误态 + 禁写。
- **草稿静默重置**：`useEffect` 在 `generation/embedding` 引用变化时整体重置 draft——React Query 窗口聚焦 refetch（默认开启）会在用户编辑中途清空未保存修改，无任何 dirty 保护。
- 提交按钮无 dirty 判断（未修改也可提交）；失败后 draft 保留（好）但成功即重置（可接受）。
- 路由/开关的提交粒度与反馈（已读源码确认）：`RouteRow.onChange` **立即** `mutate({ [component]: providerName })` / `mutate({ [toolName]: providerName })`——逐项增量更新（后端 handler 遍历收到的 map 逐项 `SetBinding/SetToolRoute`，单键 map 即单项更新）；但 `bindingMutation.isPending`/`toolRouteMutation.isPending` 是全局值——**改一行，全区所有 select 都 disabled**，且失败 toast 无行级归属；后端注释明确"Only affects new sessions"——页面没有提示"运行中会话不受影响"。
- **权限盲区（最高优先）**：generation/embedding/flags/provider-bindings/tool-routes 六类写入端点后端均 `requireAdmin`（`code-scalpel/pkg/api/agent/handler.go:1226,1290` 等处 R9 注释在案），但前端全仓搜不到 `is_admin/can_manage`——P30 对**所有登录用户**展示可写控件，非管理员提交必吃 403。治理必须是**零功能损失的分阶段 cutover**（见实施表 #8）：第 1 阶段只做 403 处理与诚实提示、**保留现有输入/保存/恢复默认控件**（服务端 `requireAdmin` 始终是安全边界）；第 2 阶段后端下发 `can_manage_runtime_config`；第 3 阶段按能力值渲染（true 可编辑、false 只读），字段未知/加载失败/旧后端未返回时**保留当前由服务端授权的行为**并显示"权限状态未知"提示——不得默认只读。
- `toolRoutesData` 查询失败时整个"工具级路由"区静默消失（`toolRoutesData && …` 条件渲染）——与 `getConfig` 失败是同族问题，需分区错误态。
- feature flags 是自由 key-value（`updateFlag(key, value)`）——非法值类型无前端校验。

### 桌面与移动端升级蓝图

桌面：状态条一行四卡；双面板 `xl:grid-cols-2`；移动：面板单列，字段分两组（连接：provider/model/base_url/key；参数：max_tokens/temperature/timeout/context）。锚点支持 `/tack/llm#flags`（P28 #5 联动）。

### a11y

- 表单字段 a11y（已读页内 Field 源码确认）：`TextField/NumberField/SelectField/SecretField` 均为 `<label>` 包裹输入，关联成立；真实缺口三处——`ToggleField` 把 `<button>` 嵌在 `<label>` 内（嵌套交互无效）、`RouteRow` 的 `<select>` 无关联 label、flags 的 boolean 开关按钮无可访问名（仅 `aria-pressed`）。落点见实施表 #7。
- ToggleField 固定 `role="switch" + aria-checked + aria-labelledby`（实施表 #7）。
- SecretField `aria-label` 明确"输入即覆盖，不回显"。

### 可感知性能

- 骨架（4 卡）与状态条同构；双查询并行。
- 提交后 `invalidateConfig` 精确失效两查询，好。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/tack/llm/page.tsx` | 查询错误态：`isError` 时整页错误块（重试按钮）且**不渲染表单**（杜绝默认值被当真实配置提交） | 防"默认值覆盖真实配置"事故 | 无 |
| 2 | `src/app/(dashboard)/tack/llm/page.tsx` | draft 重置保护：`useEffect` 重置前比对 dirty（draft 与当前服务端值逐字段 diff），dirty 时跳过重置并提示"服务端配置已更新，保留你的未保存修改/点此重载" | 编辑中途不被 refetch 清空 | 无 |
| 3 | `src/app/(dashboard)/tack/llm/page.tsx` | 提交按钮 dirty 激活（无修改时 disabled + "无变更"提示）；提交失败保留 draft（现状已保留，固化） | 防误提交；反馈明确 | 无 |
| 4 | `src/app/(dashboard)/tack/llm/page.tsx` | 字段分组：生成/Embedding 面板内分"连接"（provider/model/base_url/api_key）与"参数"（max_tokens/temperature/timeout/context）两小节 | 8 字段无差别的密度治理 | 无 |
| 5 | `src/app/(dashboard)/tack/llm/page.tsx` | "Agent 路由"与"工具级路由"改名区分（如"模型路由（provider 绑定）"与"工具路由"）+ 各区一句说明；`/tack/llm#flags` 锚点（id="flags"） | 命名消歧；P28 #5 联动 | i18n key |
| 6 | `src/app/(dashboard)/tack/llm/page.tsx` | feature flags 现状固化：非 boolean flag 当前只显示只读 `Tag`（无"非法输入"问题）——v1 保持非 boolean 只读、boolean 走 switch；**后端请求**：flags schema（type/range/options）随 config 返回后，number/string 才开编辑。生成/Embedding 数值字段（max_tokens/temperature/context_window/dimensions）补真实范围校验与错误文案（如 max_tokens ≥1、temperature 0—2、超范围 `aria-invalid` + 行内错误） | 输入防错有真实依据，不从当前值猜约束 | 后端请求（flags schema） |
| 7 | `src/app/(dashboard)/tack/llm/page.tsx` | 表单 a11y 定点（已读页内 Field 源码确认：`TextField/NumberField/SelectField/SecretField` 均为 `<label>` 包裹输入，关联已成立）：`ToggleField` 改为 `role="switch" aria-checked` 的独立按钮 + `aria-labelledby` 指到标签文本（当前 `<button>` 嵌在 `<label>` 内，交互元素嵌套无效）；`RouteRow` 的 `<select>` 补 `aria-label={路由目标名}`；flags 的 boolean 开关按钮补 `aria-label={flag key}`（当前无可访问名，仅 `aria-pressed`） | 嵌套交互无效；裸开关无可访问名 | 无 |
| 8 | `src/app/(dashboard)/tack/llm/page.tsx` + **后端请求** | 管理员能力面的分阶段 cutover（零功能损失）。**阶段 1（立即，纯前端）**：六类写 mutation 统一 403 处理——遇 403 锁定该区写入并显示"仅平台管理员可修改运行时配置"（服务端 `requireAdmin` 本就是安全边界），其余输入/保存/恢复默认控件**保持可用**，不做预先只读。**阶段 2（后端请求 B1）**：`getConfig` 或 `/me` 下发 `can_manage_runtime_config: boolean`。**阶段 3（B1 落地后）**：能力值 `true` 可编辑、`false` 只读；字段未知/加载失败/旧后端未返回时**保留当前由服务端授权的行为**并显示"权限状态未知"提示，不得默认只读。任何阶段都不从 user 对象猜角色 | 403 诚实化先做；能力切换不损失现有管理员写入 | B1 仅阻塞阶段 3；阶段 1 不阻塞 |
| 9 | `src/app/(dashboard)/tack/llm/page.tsx` | 分区错误态：`getConfig` 与 `getToolRoutes` 各自 `isError` 独立呈现（本区错误块 + 重试），不再让"工具级路由"区静默消失（当前 `toolRoutesData && …` 条件渲染） | 查询失败可诊断到区 | 无 |
| 10 | `src/app/(dashboard)/tack/llm/page.tsx`（`RouteRow` 调用点） | 行级 pending 与影响面提示：`pending` 由全局 `bindingMutation.isPending` 改为按行（`mutation.variables` 的 key 比对）；各区加一句"路由变更仅影响新会话，运行中会话保持当前 provider"（后端 handler 注释语义） | 改一行不锁全区；用户知道生效范围 | 无 |
| 11 | `src/app/(dashboard)/tack/llm/page.tsx` + `messages/*.json` | 内联英文收编：`SecretField` 占位符 `'leave blank to keep'`（`:398`）与提交按钮 `'Saving'/'Save'`（`:345`）改走 `t()`；`humanizeGoDuration` 外的裸串一并清点 | i18n 基线（本页混入的内联英文） | 无 |

### 可量测验收标准

1. `getConfig` 500 时：整页错误块 + 重试，表单不渲染；恢复后配置正确显示。
2. 编辑未保存时触发 refetch（窗口聚焦）：draft 不被清空，出现"服务端已更新"提示可手动重载。
3. 无修改时提交按钮 disabled；修改后激活；提交成功后状态条徽标更新。
4. 移动 375：面板单列、字段分组标题可见、所有控件 ≥44px。
5. `/tack/llm#flags` 直达并滚动定位到功能开关区（P28 KPI 联动）。
6. 非 boolean flag 保持只读 `Tag`（无输入控件出现）；boolean flag 为 switch（`role="switch" aria-checked`），mutation 仅对该 flag 单项发送。
7. axe：全部字段有 label 关联、toggle 有 switch 语义、无对比度违规。
8. 权限三阶段行为：阶段 1——普通用户控件可用、提交遇 403 后该区锁定并显示"仅平台管理员可修改"；阶段 3——capability `true` 可编辑、`false` 只读；字段未知/加载失败/旧后端时保留服务端授权行为并显示"权限状态未知"（不默认只读）。
9. `getToolRoutes` 失败时仅"工具级路由"区显示错误块 + 重试，其余各区正常；`getConfig` 失败仍走整页错误块（验收 #1 语义保持）。

### 优先级、工作量、风险与顺序

- 优先级：P1（#8 权限盲区——非管理员面对必 403 的可写表单；#1 默认值覆盖事故；#2 草稿清空）；#3—#7、#9—#11 P2。
- 工作量：M—L（1.5—2 天；#8 含后端请求排期）。
- 风险：mutation 载荷形状不动；`DEFAULT_*` 常量仅作表单初值与缺省展示（现状语义保留，但查询失败路径必须拦掉）；本页全部真实后端数据，禁止引入 localStorage 暂存；权限方案禁止前端从 user 对象猜角色。回归面：配置读写手工矩阵（含错误注入、403 注入）。
- 顺序：#8 阶段 1（403 诚实化）→#1→#2→#3→#10→#9→#4/#5→#6/#7/#11；#8 阶段 3 待 B1 落地后另行接入。

## P31 — /tack/memory

### 页面使命、用户任务与源码证据

跨项目 Agent 记忆台账：按 scope（project/user）、kind（conclusion/insight/correction/preference/note）、source（auto/confirmed）三维过滤 + 搜索；把 auto 记忆升格为 confirmed；删除记忆。

证据链：入口 `(dashboard)/tack/memory/page.tsx`（372 行）——`api.agent.listAllMemories({ limit: 300 })`（`tack-memory-all`）；mutation `api.agent.promoteMemory` / `api.agent.deleteAnyMemory`；过滤/搜索/计数全部客户端（`filtered`/`counts` useMemo）；行组件 `MemoryRow`（行内两段式删除确认 `confirmDelete`、行级 busy）；`Pill`（`@/components/tack/Pill`）作 facet。

### 值得保留的设计语言与交互资产

- **行级两段式删除确认**（点删除 → 行内变 确认/取消）——不弹 dialog 的轻确认，与台账密度匹配，是危险操作确认的正确模式。
- 行级 busy（`busy: '' | 'promote' | 'delete'`）——操作反馈精确到行到动作（P29 的全局 pending 反例在此已被正确避免）。
- 三维 facet + 计数 + 清除，空态分"没有记忆/无匹配"两种。
- `t()` 走全局 i18n（页面标题等），facet label 有 zh/en 映射表。

### UI 问题

- 左栏 220px 三组 Pill 纵向堆叠 + 搜索框，在 lg 下占据整列但右区行列表密度合适；md—lg 之间左栏挤压搜索框。
- 行 meta 行（`proj xxxxxxxx · N 次使用 · 2026-07-19`）信息用 `·` 分隔，日期是 `.slice(0, 10)` 字符串截断——不走 `formatDate`。
- 长内容 `line-clamp-2` 截断：完整文本仍在 DOM（读屏可达），但视觉用户没有查看全文的入口——需"展开全文"交互（行内 disclosure）。
- kind 色点（`kindDot`）+ tag 文本并行，好；但 source=confirmed 的 `tag-green` 与 auto 的 `tag-white` 对比度差异大，auto 状态的可见性偏弱。

### UX 问题

- **`limit: 300` 的口径**：`listAllMemories({ limit: 300 })` 单次读取上限 300——返回恰好 300 条只证明**命中读取上限**，不能证明后端还有更多，也无证据保证是"最近 300 条"；提示文案定为"本次已达到 300 条读取上限，可能仍有更多"，直到后端返回 `total/next_cursor` 才能称为截断（**后端请求**）。
- **查询失败渲染成"还没有记忆"**：`data` undefined 时 `memories=[]`，`isLoading` 结束后落入空态——错误与真空无别（与 P29 同族问题）。
- 升格（promote）即时生效无确认——合理（低风险、可逆语义弱但非破坏）；删除有两段确认，好。
- 搜索覆盖 title/content/project_id/kind，不覆盖 created_at/scope——可接受。
- 无按 project 聚合/跳转：记忆带 `project_id` 但不可点击跳 codeset（关联导航缺失）。

### 桌面与移动端升级蓝图

桌面：左栏 220px sticky + 行列表；返回达到 300 条时列表底部显示"本次已达到 300 条读取上限，可能仍有更多"提示（与 UX/实施 #2 同一口径）+ 后端分页请求。移动：左栏转顶部横滚 facet 区；行内操作按钮保持 ≥44px。

### a11y

- 删除两段确认的行内按钮组键盘可达；确认态焦点应移入确认按钮（当前焦点停留在原删除位）。
- Pill facet 语义缺口（已读 `src/components/tack/Pill.tsx` 确认）：`Pill` 只有 `<button>` + active class，**无 `aria-pressed`**——P31 memory、P32 models、P33 skills、P34 tools 四页所有 facet Pill 共此缺口，根治点在共享 `Pill.tsx`（一处修复，四页回归）。

### 可感知性能

- 单查询 + 客户端过滤，300 条内流畅；骨架 6 条 h-16 与成品行同构。
- promote/delete 的 invalidate 精确（单 queryKey）。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/tack/memory/page.tsx` | 查询错误态：`isError` 时显示带重试的错误块（不再落入"还没有记忆"假象） | 错误与空数据可区分 | 无 |
| 2 | `src/app/(dashboard)/tack/memory/page.tsx` + **后端请求** | 读取上限透明：返回恰 300 条时列表底部显示"本次已达到 300 条读取上限，可能仍有更多——请用筛选缩小范围"（不声称是"最近 300"）；**后端请求**：返回 `total`/`next_cursor` 后改为真实截断语义 | 命中上限≠截断，口径诚实 | 后端分页（v2） |
| 3 | `src/app/(dashboard)/tack/memory/page.tsx` | 行 meta 日期改 `formatDate(memory.created_at, locale)`（`src/lib/utils.ts`），替代 `.slice(0,10)` | 日期语言统一 | 无 |
| 4 | `src/app/(dashboard)/tack/memory/page.tsx` | 长内容可展开：content `line-clamp-2` 处加"展开/收起"（行内状态 + `aria-expanded`） | 截断信息可达 | 无 |
| 5 | `src/app/(dashboard)/tack/memory/page.tsx` | `project_id` 链接化（→ `/codesets/[id]`）：`AgentMemoryEntry.project_id` 为可选字段，仅在非空时渲染链接，user memory 不渲染（不造空链接） | 记忆与项目的关联导航，类型安全 | 无 |
| 6 | `src/app/(dashboard)/tack/memory/page.tsx` | 删除确认态焦点管理：进入 confirm 时焦点移到"确认删除"按钮，取消/完成后回到原行 | 键盘连续 | 无 |
| 7 | `src/app/(dashboard)/tack/memory/page.tsx` | 搜索框换共享 `SearchInput`（P05 #1）；facet 区移动端横滚 | 控件收编；移动密度 | P05 #1 |
| 8 | `src/components/tack/Pill.tsx` | `Pill` 补 `aria-pressed={active}`（共享根治点：P31 memory、P32 models、P33 skills、P34 tools 四页 facet 同时受益） | facet 选中态读屏可识别 | `src/__tests__/tack/pill.test.tsx`（新建：active/inactive 的 aria-pressed 断言；四页 facet 回归清单） |
| 9 | `src/__tests__/tack/memory-page.test.tsx`（新建） | 页面测试：错误≠空态（500 → 错误块非"还没有记忆"）；300 条上限措辞；project_id 非空才渲染链接；长内容展开与焦点恢复 | 本页关键断言固化 | vitest（既有体系） |

### 可量测验收标准

1. `listAllMemories` 500 时显示带重试的错误块，不出现"还没有记忆"假象。
2. 记忆返回恰好 300 条时底部出现"已达 300 条读取上限，可能仍有更多"提示；少于 300 条时不出现；提示不声称"最近/截断"（后端返回 total 前）。
3. 行 meta 日期为 `formatDate` 格式（非 ISO 截断串）。
4. 长 content 可展开全文并收起，`aria-expanded` 正确；读屏可达完整内容。
5. 删除两段确认：进入确认焦点在确认按钮上，取消后回原删除按钮；行级 busy 只影响本行。
6. `project_id` 非空时渲染跳 `/codesets/[id]` 的链接；`project_id` 为空（user memory）时不渲染链接（无空 href）。
7. 移动 375：facet 横滚可用、行内按钮 ≥44px、长文截断不溢出。

### 优先级、工作量、风险与顺序

- 优先级：P2（#1/#2 数据诚实最实）。
- 工作量：S—M（0.5—1 天）。
- 风险：promote/delete mutation 契约不动；`limit:300` 不改（后端分页到位前维持）；客户端过滤语义不动。回归面：记忆列表/升格/删除/搜索手工矩阵。
- 顺序：#1→#2→#8→#3→#4→#5→#6→#7→#9。

## P32 — /tack/models

### 页面使命、用户任务与源码证据

模型池与功能点绑定的**设计蓝图页**：A 区模型池（后端真实 generation/embedding 两条 + 本地暂存条目，按能力打标签、按能力设默认）；B 区 19 个真实 LLM 功能点的绑定（模型 + 附属参数）。

证据链：入口 `(dashboard)/tack/models/page.tsx`（355 行 + `lib/registry.ts`）——`api.agent.getConfig`（`tack-config`，真实后端，同 P30 数据源）；本地暂存三件套 `loadLocalPool/saveLocalPool`、`loadCapDefaults/saveCapDefaults`、`loadBindings/saveBindings`（`lib/registry.ts`，localStorage）；`FUNCTION_POINTS`（19 个功能点，注册表注释声明来自后端真实调用点扫描）；`PARAM_DEFS`；蓝图声明条（`data-testid="models-blueprint-note"`：明示"本地浏览器暂存，云端同步上线后自动迁移"）；条目徽标区分 `后端已存`（emerald）与 `本地暂存 · 待后端`（amber）。

### 值得保留的设计语言与交互资产

- **蓝图暂存标记是诚实的**：每条目的 backend/local 双色徽标（`后端已存` vs `本地暂存 · 待后端`）——"暂存未生效"没有被伪装成已持久化。声明条的"自动迁移"表述是无契约承诺，已列入实施表 #1 修正。
- 能力标签（8 种 capability）+ 按能力设默认 + 功能点 caps 匹配候选过滤——模型绑定的领域模型设计完整（多模态一条多标签，不搞硬隔间，注释在案）。
- provider 可用性圆点（对照 `config.providers` 的 available）——真实后端健康信号。
- `高级配置` 链接到 `/tack/llm`（P30 真实编辑面）——蓝图与现实的边界有出口。

### UI 问题

- 蓝图声明条（`bg-blue-50/60 text-blue-800`）与本页琥珀/翡翠徽标色彩系统混杂；声明条文本 `text-[11px]` 偏小。
- 功能点绑定卡字段密集（图标+标题+caps chips+select+参数 inputs），移动端必然折行溢出（`max-w-[260px]` select 与 `w-20` 参数输入无响应式策略）。
- "设为默认"的星标按钮选中态仅靠 `font-semibold + inset shadow + Star`——选中/未选中差异对色弱用户不够。
- 添加条目表单的 placeholder 混合中英（`provider（如 openai / deepseek）` 无 i18n key）。

### UX 问题

- **`tack-config` 查询的 loading/error 静默**：`configQuery` 只取 `data`——初始加载期只显示 local 条目（后端两条后到）；查询失败时页面静默只剩 local 条目，用户会误以为"后端没有配置"。需要分区 loading/error：后端区显示骨架/错误块（"后端配置暂不可用"），local 蓝图区始终可看可备份（见实施表 #8）。
- **localStorage 暂存的三类风险未告知**：清浏览器数据/换设备/隐身模式下暂存全丢——声明条只说"暂存本机"，未说"清除浏览器数据会丢失"。
- 无导入/导出：暂存的池/默认/绑定无法备份或迁移——丢失即不可恢复（导出 JSON 是低成本前端方案）。
- 默认逻辑有隐式 fallback（`cap === 'chat' && entry.id === 'backend:generation'` 时视为默认，`:257`）——未在 UI 解释"为什么这条是默认"。
- 后端接入后的**迁移路径**只在注释里（"自动迁移"）——用户无任何"现在有 N 条待迁移暂存"的计数或预演入口。
- 删除本地条目（Trash2）无确认——暂存虽轻，误删后无恢复（无 undo）。

### 桌面与移动端升级蓝图

桌面：左栏 facet（能力/模块）+ 双区；绑定卡 select 与参数行改 grid 自适应。移动：绑定卡单列堆叠，参数输入两列网格。

### a11y

- 设默认按钮 `aria-pressed`；星标图标 `aria-hidden`，默认状态需文本（如"默认"小字）而非仅图标。
- 删除按钮 `aria-label="删除 <provider/model>"`。
- 能力 chip 在添加表单中 `aria-pressed`。

### 可感知性能

- 与 P30 共用 `tack-config` queryKey——从 P30 来本页命中缓存（staleTime 60s）。
- 19 个功能点 × candidates 过滤为本地 useMemo，无性能问题。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/tack/models/page.tsx` | 蓝图声明条修正：现有文案"云端同步上线后自动迁移"是无实现契约的承诺——改为"云端同步尚未上线，上线前将提供迁移工具"；同时补"暂存仅存于本浏览器，清除数据/换设备将丢失"+ 当前暂存计数（N 条目 / M 绑定） | 不承诺未实现能力；暂存风险透明 | 无 |
| 2 | `src/app/(dashboard)/tack/models/page.tsx` + `lib/registry.ts` | 导出/导入暂存 JSON（版本化 schema）：导出 `{version:1, pool, defaults, bindings}`；导入先校验（version 必须为 1、条目 id 前缀 `local:`、capability 在 `CAPABILITIES` 内、功能点 key 在 `FUNCTION_POINTS` 内、param 在 `PARAM_DEFS` 内），展示差异预览并要求确认后原子覆盖三个 key；未知版本/畸形字段整体拒绝并提示 | 暂存可备份/迁移且不被脏数据污染 | 无 |
| 3 | `src/app/(dashboard)/tack/models/page.tsx` | 隐式默认规则显式化：默认徽标旁加 title/说明（"未手动设置时，generation 条目默认为对话生成默认"） | 默认逻辑可理解 | 无 |
| 4 | `src/app/(dashboard)/tack/models/page.tsx` + `lib/registry.ts` | 删除本地条目定案为 **8 秒 undo toast**：删除时快照该 entry 及受其影响的 `capDefaults`/`bindings` 引用，原子清理三处（pool/defaults/bindings 一次性写回）；toast（sonner action，8s）内 undo 则原子恢复全部快照；超时后快照丢弃 | 误删可恢复且三处引用一致 | `sonner` action（既有） |
| 5 | `src/app/(dashboard)/tack/models/page.tsx` | 绑定卡响应式：select `max-w-[260px]`→`w-full sm:max-w-[260px]`，参数输入 `w-20`→`min-w-[5rem] flex-1 sm:flex-none`；设默认按钮与能力/模块 facet Pill 的 `aria-pressed`（Pill 由 P31 #8 共享修复，本页为四页回归之一）+ 文本化默认态 | 移动可用；a11y | P31 #8 |
| 6 | `src/app/(dashboard)/tack/models/page.tsx` + `messages/*.json` | 添加表单 placeholder 与裸串 i18n 化 | i18n 基线 | 无 |
| 7 | （后端请求登记）`docs/backend-requests.md` | 模型池/默认/绑定的云端持久化 API（含批量迁移端点与幂等策略）；落地后前端把三处 localStorage 换成 API + 迁移向导 | 蓝图转正 | 后端排期；过渡期界面语义已由 #1 文案承载 |
| 8 | `src/app/(dashboard)/tack/models/page.tsx` | `tack-config` 分区 loading/error：后端区（池内两条 backend 条目位）在加载中显示骨架、失败时显示"后端配置暂不可用"错误块 + 重试；local 蓝图区始终正常显示与可备份 | 查询失败不被误读为"后端没有配置" | 无 |
| 9 | `src/__tests__/tack/models-page.test.tsx`（新建） | 页面测试：config loading（骨架）/error（错误块且 local 仍可见）；版本化导入（v1 成功、未知版本/畸形 id 拒绝）；backend 条目无删除按钮；local 条目删除出现 8 秒 undo toast——toast 期间 undo 原子恢复 entry/defaults/bindings，超时后三处保持清理 | 蓝图语义防回归 | vitest（既有体系） |

### 可量测验收标准

1. 蓝图声明条显示暂存计数与丢失风险文案（不承诺自动迁移）；localStorage 三项 key 变化后计数同步。
2. 导出得到 `{version:1,pool,defaults,bindings}`；清空 localStorage 后导入同 JSON 完整恢复；未知版本/畸形字段整体拒绝。
3. 清缓存/新无痕窗口打开：暂存为空且页面明确显示"暂存为空"（而非误以为生效）。
4. config loading 时 backend 条目位显示骨架；config error 时显示"后端配置暂不可用"且 local 蓝图区继续可见可备份。
5. 删除本地条目出现 8 秒 undo toast；期间 undo 后条目与受影响 defaults/bindings 全部恢复；超时后三处引用保持清理。
6. 移动 375：绑定卡无横向溢出、select 全宽、参数输入不挤压。
7. 设默认按钮与本页 facet Pill 均有 `aria-pressed`（P31 #8 共享修复回归）；默认态有非图标文本。
8. `backend:` 条目无删除按钮；`local:` 条目徽标文案含"本地暂存"。

### 优先级、工作量、风险与顺序

- 优先级：P2（#1/#2 暂存风险与备份；#7 是产品级后端排期）。
- 工作量：M（1 天，不含后端）。
- 风险：**不得把暂存说成生效**（本页生命线）；`FUNCTION_POINTS` 注册表结构不动；`tack-config` 共享 queryKey 不动。回归面：蓝图三件套 localStorage 读写、后端两条显示、P30 联动。
- 顺序：#8→#1→#2→#4→#3→#5→#6→#9；#7（云端持久化 API）为后端独立排期，落地后另行接入。

## P33 — /tack/skills

### 页面使命、用户任务与源码证据

技能台账（P26 alias 与 P35 redirect 的共同落点）：按执行模式（freeform/strategy，即旧 Workflows）、分类、namespace 过滤 + 搜索；卡片查看限定工具集/步骤序列/角色定义。

证据链：入口 `(dashboard)/tack/skills/page.tsx`（378 行）——`api.agent.listSkills()`（`tack-skills`）；**`?mode=` 真实消费**：`useState` 初始化时读 `window.location.search` 的 `mode`（`strategy`/`freeform` 有效，其余回落 `all`，`:86—90`）——P35 redirect 目标语义成立；`SkillCard`（`AssetCard` + 展开详情：allowed_tools JSON 解析、strategy 的 steps、prompt）；facet 用 `Pill`；搜索覆盖 name/slug/description/category/namespace。

### 值得保留的设计语言与交互资产

- 执行模式合并架构（Skills 与 Workflows 合一、mode 为纵向筛选维度 + `?mode=` 深链）——P35 redirect 的存在意义由此成立，是已完成的良好收编。
- `AssetCard` 台账卡（typeLabel 区分自主式/策略工作流、tags、footer 工具数+状态）+ 展开详情（工具集/步骤/角色 prompt 三段）——配置资产台账的密度正确，不是消费型商城卡。
- 空态区分"尚无技能"与"筛选无匹配"；facet 计数实时。

### UI 问题

- 展开详情面板（工具集/步骤/prompt）插在卡片下方但不属于 `AssetCard` 容器——视觉上是卡的外挂浮层，层级关系模糊。
- prompt 用 `bg-neutral-50` 浅底 `<pre>`（`max-h-[300px]`）——长 prompt 截断在固定高度内无全高展开。
- `详情`按钮（`ChevronRight/Down + 文本`）无 `aria-expanded`（P33 真实缺口）。
- 搜索框/筛选区与 P31/P34 同款手写 input（`focus:shadow-xl`）。

### UX 问题

- **查询失败无错误态**：`isLoading` 之后 `data?.skills ?? []` 为空 → "尚无自主式技能"假象（P29/P31 同族第三例）。
- **`?mode=` 的双向断裂**：initializer 在全页 reload 或从 P35 落地重新 mount 时能正确读到 mode（这部分健康）；真实缺口有两个——(a) 在页内切换 mode 不写 URL（刷新/分享丢状态）；(b) 组件保持挂载时，in-place query 变化（back/forward 或同页内导航到另一个 `?mode=`）不会同步到 state（`useState` 初始值固化）。修复走 useSearchParams + 写回（实施表 #2）。
- 系统内置技能（`!owner_id`）与用户技能混排，只有 `内置` tag 区分——无"内置不可编辑/用户可管理"的操作边界说明（本页也确实无编辑入口，属只读台账，边界诚实）。
- strategy 的 steps 从 JSON 字符串解析（`parseList`）——解析失败静默为空数组，用户看不到"steps 数据损坏"。

### 桌面与移动端升级蓝图

桌面：左栏 230px facet + `AssetGrid` 卡阵；展开详情改卡片内嵌（同容器）。移动：facet 横滚；卡片单列。

### a11y

- `详情`按钮补 `aria-expanded` 与 `aria-controls`（指向详情区 id）；详情区 `role="region"` + `aria-label`。
- 执行模式 Pill（all/freeform/strategy）：`Pill` 无 `aria-pressed`（共享缺口，P31 #8 在 `src/components/tack/Pill.tsx` 根治，本页随回归）。
- prompt `<pre>` `tabIndex={0}` + `role="region" aria-label`（键盘可滚）。

### 可感知性能

- 单查询 + 客户端过滤；骨架 6 卡同构；`parseList` 每渲染调用（卡片级，轻）。
- 与 P28 的 `tack-skills-overview` 不同 queryKey（`tack-skills` vs overview）——两个 key 指向同一端点但**本轮明确保持分离**：overview 与管理页的 view model 与缓存失效责任不同（overview 只读聚合、本页为管理视图），统一会造成失效粒度误伤。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/tack/skills/page.tsx` | 查询错误态：`isError` 时错误块 + 重试（消除"尚无技能"假象） | 错误与空数据可区分 | 无 |
| 2 | `src/app/(dashboard)/tack/skills/page.tsx` | `?mode=` 单一真源（结构定案）：`page.tsx` 拆为外层 `<Suspense>` 壳 + 内层 `TackSkillsContent`——内层**不再保留独立 mode state**：`mode` 直接从 `useSearchParams()` 白名单派生（`strategy`/`freeform` 有效，其余回落 `all`），无同步 effect、无双真源循环；模式 Pill 点击只做 `router.replace('?mode=…')` 写 query，back/forward 与 in-place 变化经 searchParams 重渲染自然生效 | URL 是唯一 mode 真源；构建门禁不破 | 无（P35 落地语义不变） |
| 3 | `src/app/(dashboard)/tack/skills/page.tsx`（`SkillCard`） | `详情`按钮补 `aria-expanded`/`aria-controls`；详情区 `role="region"`；prompt `<pre>` `tabIndex={0}` + 全高展开切换 | 展开语义与键盘可读 | 无 |
| 4 | `src/app/(dashboard)/tack/skills/page.tsx`（`SkillCard` + `parseList`） | 详情面板并入 `AssetCard` 容器（同 border 容器内分区，非外挂）；`parseList` 改返回 `{ items, error }`（合法空数组 `error: null`，JSON 损坏 `error: true`）——steps 区只在 `error` 时显示"步骤数据异常"，不再静默为空 | 卡片解剖完整；合法空与损坏可区分 | 无 |
| 5 | `src/app/(dashboard)/tack/skills/page.tsx` | 搜索框换共享 `SearchInput`（P05 #1） | 控件收编 | P05 #1 |
| 6 | `src/app/(dashboard)/tack/skills/page.tsx` | 内置/用户技能固定为 facet：用共享 `Pill` 三项（全部/内置/用户），按真实 `owner_id` 是否为空派生（空=内置），可与其余 facet 组合筛选 | 资产归属可见；与 facet 体系一致 | 无 |
| 7 | `src/__tests__/tack/skills-page.test.tsx`（新建） | 页面测试：P35 初始落地（`?mode=strategy` 生效）；切换写 URL；back/forward/in-place query 同步；非法 mode 回落 all；query 错误块；损坏 steps 显示"步骤数据异常"；详情 disclosure `aria-expanded` | 本页关键断言固化 | vitest（既有体系） |

### 可量测验收标准

1. `listSkills` 500 时显示错误块 + 重试，不出现"尚无技能"假象。
2. 直接访问 `/tack/skills?mode=strategy`：页面以 strategy 模式渲染（P35 落地语义保持）；切换模式后 URL 同步、刷新保持；back/forward 时 mode 跟随 URL 变化；`next build` 无 CSR bailout 报错（Suspense 边界生效）。
3. `详情`展开/收起时 `aria-expanded` 正确；详情区键盘可进入；长 prompt 可全高查看。
4. steps JSON 损坏的技能显示"步骤数据异常"提示（注入异常 fixture 验证）。
5. 移动 375：facet 横滚、卡片单列、详情面板不溢出。
6. 内置/用户 facet 三项（全部/内置/用户）可筛选且与分类/namespace facet 组合生效。

### 优先级、工作量、风险与顺序

- 优先级：P2（#1 错误假象、#2 深链完整）。
- 工作量：S—M（0.5—1 天）。
- 风险：`?mode=strategy` 消费语义必须保持（P35 redirect 依赖）；`AssetCard` 共享件改动后回归 P28/P33 两处使用；`parseList` 改造保持合法数组行为兼容（合法空数组与合法数组照常），损坏 JSON 从静默空数组升级为可见错误。回归面：P26 alias 落地、P35 redirect 落地、技能卡片矩阵。
- 顺序：#1→#2→#3→#4→#5→#6。

## P34 — /tack/tools

### 页面使命、用户任务与源码证据

Agent 可调用工具的目录台账：按分类过滤 + 搜索 + read-only 属性筛选；行内查看调用统计（次数/均耗时/错误率）与参数契约（参数表 + 原文）。

证据链：入口 `(dashboard)/tack/tools/page.tsx`（256 行）——`api.agent.listTools()`（`tack-tools`）；`toolStats`（来自 `AgentToolMeta` 内嵌统计）；`toolI18n`（`lib/toolI18n`：`toolDesc`/`paramDesc` 本地化，fallback 到原文）；表格式行（6 列 grid：工具/分类/调用/均耗时/错误率/参数数），整行 `<button>` 展开参数表 + `<details>` 契约原文；错误率分档着色（>20% 红、>0 琥珀）。

### 值得保留的设计语言与交互资产

- 表格行即展开按钮的解剖（mono 名 + RO/∥ 徽章 + 描述 + 四列统计）——台账密度正确，工程工具型语言。
- 错误率分档着色有 `text-red-600`/`text-amber-600` 之外的文本值（百分比数字本身在）——不是纯颜色编码。
- `toolI18n` 的 fallback 链（本地化缺失回原文）已存在——不要重复建议"加本地化"。
- `<details>/<summary>` 原生 disclosure 用于契约原文——无 JS 也可用的好选择。

### UI 问题

- **6 列 grid 在 <lg 必溢出**：`grid-cols-[2.2fr_96px_72px_78px_72px_72px]` 固定像素列在小屏产生横向挤压（页面无 overflow-x 容器包裹表格区）。
- 表头行与数据行的 hover/选中语言：整行 button 无 `aria-expanded`，展开态只有内容出现，行本身无视觉选中反馈。
- `—`（无统计工具）与 `0` 混排——无统计与零调用不可区分。
- RO/∥ 徽章（read-only/concurrency-safe）仅缩写无图例——首次见不知所云。

### UX 问题

- **查询失败无错误态**（P29/P31/P33 同族第四例）：`isLoading` 后 `filtered` 基于空数组 → "暂无匹配工具"假象。
- 统计缺数据时 `—`（`stats ? … : '—'`）——后端未返回统计的工具与从未被调用的工具显示相同（上条）。
- 展开行的参数表 `<table>` 在窄屏同样需要 overflow-x。
- 分类 facet 的点色（`toolCategoryDot`）+ label 并行，好；搜索框手写 input 同族。

### 桌面与移动端升级蓝图

桌面：左栏 facet + 表格；表格区 `overflow-x-auto` + `min-w-[720px]`。移动：行改两列卡（主信息 + 统计行），统计四值改 2×2 小格。

### a11y

- 整行展开按钮补 `aria-expanded`/`aria-controls`；展开区 `role="region"`。
- RO/∥ 徽章可访问性定案：徽章内加 `sr-only` 全称（"read-only"/"并发安全"）+ 表格下方可见图例行（i18n）——`title` 属性不是可靠的键盘 tooltip 且 `<span>` 徽章不可聚焦，不靠悬浮。
- 参数表 `<table>` 有 `<th scope="col">`（当前 `<th>` 无 scope——小幅）。

### 可感知性能

- 单查询；骨架 6 卡同构；展开内容按需渲染（isOpen 条件）。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/tack/tools/page.tsx` | 查询错误态：`isError` 错误块 + 重试 | 错误与空数据可区分 | 无 |
| 2 | `src/app/(dashboard)/tack/tools/page.tsx` | 响应式两档定案：`<md` 行改两列信息卡（主信息 + 统计 2×2 小格）；`md+` 保留高密度表格，并在表格容器加 `overflow-x-auto` + `min-w-[720px]`（中等宽度横滚不挤压） | 小屏可用；中屏不挤压 | 无 |
| 3 | `src/app/(dashboard)/tack/tools/page.tsx` | 行按钮 `aria-expanded`/`aria-controls`；展开区 `role="region"`；展开行视觉选中（左缘 accent 条） | 展开语义与反馈 | 无 |
| 4 | `src/app/(dashboard)/tack/tools/page.tsx` | RO/∥ 徽章：`span` 内加 `sr-only` 全称文本；表格下方加可见图例行（"RO = 只读工具，∥ = 并发安全"，i18n key）——不依赖 `title` 悬浮 | 徽章语义全通道可达 | `messages/*.json` |
| 5 | `src/app/(dashboard)/tack/tools/page.tsx` | 统计缺失（`—`）与零调用（`0`）区分文案：无数据显示"无数据"，有统计显示 `0` | 监控语义诚实 | 无 |
| 6 | `src/app/(dashboard)/tack/tools/page.tsx` | 参数表 `<th scope="col">`；搜索框换共享 `SearchInput` | 表语义；控件收编 | P05 #1 |
| 7 | `src/__tests__/tack/tools-page.test.tsx`（新建） | 页面测试：错误≠空态；移动端结构/横滚；行 disclosure `aria-expanded`；徽章 sr-only 全称与图例行存在；无统计显示"无数据"、零调用显示 `0`；`Pill` aria-pressed（P31 #8 回归） | 本页关键断言固化 | vitest（既有体系） |

### 可量测验收标准

1. `listTools` 500 时错误块 + 重试，不出现"暂无匹配工具"假象。
2. <md（375/414）：行为两列信息卡、统计 2×2，无横向溢出；md—lg（768—1023）：表格形态保留、容器内可横向滚动；≥lg：完整六列。
3. 行展开/收起 `aria-expanded` 正确；展开行有视觉选中态。
4. RO/∥ 徽章的可访问名含全称（sr-only）；表格下方图例行可见；不依赖 `title` 悬浮。
5. 无统计工具显示"无数据"，零调用显示 `0`——两者可区分。
6. 参数表 `<th scope="col">` 存在；搜索过滤分类/名称/描述命中正确。

### 优先级、工作量、风险与顺序

- 优先级：P2。
- 工作量：S（0.5 天）。
- 风险：`toolI18n` fallback 链不动；`AgentToolMeta` 类型不动；表格行 button 结构改动保持展开行为。回归面：tools 列表/筛选/展开矩阵。
- 顺序：#1→#2→#3→#4→#5→#6。

## P35 — /tack/workflows

### 路由性质与源码证据

`src/app/(dashboard)/tack/workflows/page.tsx`（13 行）：`'use client'` 组件，`useEffect` 里 `router.replace('/tack/skills?mode=strategy')`，渲染 `null`（注释自述：Workflows 已并入 Skills，执行模式 = 策略）。注意：注释所称"301 语义"只是意图——客户端 `router.replace` 不产生任何 HTTP 状态码，当前实现对爬虫/无 JS 客户端什么都不是；只有改成服务端 `redirect()` 后才真正具有 Next 的 307 语义。目标 `/tack/skills`（P33）存在，`?mode=strategy` 被 P33 真实消费（`window.location.search` 初始化，`:86—90`）。

### 评估

- **空白闪烁**：本路由是三类 redirect 实现中最差的一种——浏览器需下载 JS bundle、hydrate、跑 `useEffect` 才发起 `router.replace`，期间渲染 `null`（白屏窗口在慢网/低端机可达数百 ms）。P06/P26 的服务端 `redirect()` 无此问题。
- **历史栈**：`router.replace` 不压栈，后退键行为正确。
- **目标有效性与 mode 消费**：目标存在且 `?mode=strategy` 被真实消费（P33）；但 P33 当前只在 mount 初始化时读一次 `window.location.search`——经客户端导航落地时有效（mount 发生），本前提成立（P33 #2 已改双向化）。
- **无 JS 场景**：客户端 redirect 在无 JS/JS 失败时彻底失效（页面永久 `null`）；服务端 redirect 无此依赖。
- **模块门**：`tack` manifest routes 声明的是 `/tack`（`src/modules/tack/manifest.ts:15`），`/tack/workflows` 不在任何模块 routes 清单——模块门对 tack 的匹配以 `/tack` 前缀为准（`getModuleForPath`），本路由在 tack 禁用时的行为与 `/tack/*` 一致，无独立问题。
- **根本方案**：改为服务端 redirect（与 P26 同构）：把 `page.tsx` 换成无 `'use client'` 的服务端组件 `redirect('/tack/skills?mode=strategy')`——`redirect()` 支持带 query 的目标，保留 307 语义与 mode 深链；消灭 JS 依赖与白屏窗口，行为对外零变化。

### 实现落点

| # | 目标文件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/tack/workflows/page.tsx` | 客户端 redirect 改服务端：删除 `'use client'`/`useEffect`/`useRouter`，改为 `export default function WorkflowsRedirect() { redirect('/tack/skills?mode=strategy') }`（与 P26 `/skills` 同构） | 消灭白屏窗口与 JS 依赖；307 语义与 mode 深链不变 | 无 |
| 2 | `e2e/nav-alignment.spec.ts`（既有文件，新增断言） | 补契约测试：`/tack/workflows` 落地为 `/tack/skills?mode=strategy` 且 strategy 模式生效 | redirect 兼容回归 | 无功能前置（P33 现行 initializer 已能保障首次落地；P33 #2 双向化是同批增强而非前置） |

### 验收标准

1. 直接 GET `/tack/workflows`：服务端跳转落地 `/tack/skills?mode=strategy`，地址栏含 `mode=strategy`，无白屏（慢网节流验证）。
2. 落地后 P33 以 strategy 模式渲染（模式 Pill 选中 strategy）。
3. 后退键不回到 `/tack/workflows` 形成循环。
4. JS 禁用/失败时跳转仍生效（服务端 307 不依赖客户端）。

### 优先级与工作量

P2（兼容路由的质量修正，改动极小收益直接）。工作量：XS。风险：目标页 mode 消费已由 P33 #2 双向化加固；`redirect()` 在 RSC 渲染期抛出，语义与 P26 一致。顺序：#1 先行（一行级改动），#2 随 P33 批次验收。

## P36 — /tasks

### 页面使命、用户任务与源码证据

运行监控总览（Monitor Overview）：KPI（运行中/停滞/今日失败/会话成功率/平均会话耗时/Token14d）、14 天吞吐堆叠趋势、状态 Donut、语言分布、Worker 池利用率、工具热点、运行中 + 停滞任务列表。

证据链：入口 `(dashboard)/tasks/page.tsx`（287 行）——`useUnifiedTasks`（`src/lib/tasks/useUnifiedTasks.ts`：5 查询——observability×3 各 15s（注释声明共享后端限流桶 0.2 req/s，3/15s=0.2/s 精确顶格）+ active-sessions 3s + routine-recent-runs 15s）；`api.observability.getTimeseries`（`timeseriesQuery`）；组件 `viz/StatTile/ColumnTrend/Donut/BarRow/UtilBar`；KPI 注册表（`metrics` useMemo，`testId` 齐备）；刷新按钮（`unified.refetch()` + `isFetching` spinner + `更新于 HH:MM:SS` 时间戳）；`TaskRow`。

### 值得保留的设计语言与交互资产

- **轮询预算纪律**：observability 三端点共享限流桶（0.2 req/s）被精确分配为各 15s（3/15s=0.2/s），active-sessions 走独立 3s——注释即文档，任何"更激进轮询"建议都会打爆限流（本评审明确不建议）。
- KPI 注册表 + `testId`（kpi-running/stalled/failed）+ tone 语义（停滞>0 warning、失败>0 critical）；0 会话时成功率显示 `—` 而非 0% 警示（注释声明的反误导设计）。
- 刷新按钮 + 更新时间戳 + 手动 refetch——监控页的"数据有多旧"透明。
- 趋势/分布/热点各区空态存在（`暂无趋势数据`、`—`）。

### UI 问题

- **查询失败无统一错误面**：`overview?./agent?.` 可选链兜底让各区静默显示 `—` 或空——后端挂掉时整页看似"无数据"，与真实零值不可分（P28 同款问题的更大版面）。
- KPI 六张在 `grid-cols-2 md:grid-cols-3 xl:grid-cols-6` 下 xl 六列偏挤（带 spark 线的 StatTile）。
- 趋势图（`ColumnTrend`）无图例文本旁注（系列色由 `seriesColor(index)` 分配，label 在 series 里——图例实现随组件，本页未见 aria 汇总）。
- 停滞列表 `slice(0, 8)` 截断无"查看全部"出口（KPI 卡有 `/tasks/all?status=stalled` 链接，但列表本身无提示只显示前 8）。

### UX 问题

- "更新于"时间戳用 `toLocaleTimeString()` 直出（`:173`）——不走 `formatDate`，且跨天时无日期部分。
- 运行中列表无自动滚动上限——大量并发任务时长列表把下方内容顶出视口（无 max-h + scroll 或折叠）。
- KPI"Token（14 天）"链接 `/tack/llm`——落点与本页 token 语境的对应关系（llm 页 token 状态条）成立但无锚点。
- 各查询独立失败后无分区错误提示（趋势区有自己的 isLoading，但 overview/agent 失败完全静默）。

### 桌面与移动端升级蓝图

桌面：KPI 六列（2xl 才舒展）+ 2fr/1fr 趋势分布 + 双栏（池/热点）+ 列表。移动：KPI 两列三行；趋势 Donut 单列；运行中列表默认折叠 5 条。

### a11y

- Donut svg `aria-label` 仅 `centerLabel`（"任务"）——与 P28 #6 同一修复（汇总描述）。
- KPI 卡为 Link（StatTile），`aria-label` 需含数值与目的地。
- 运行中/停滞列表的状态点有 statusTone 文本，好。

### 可感知性能

- 手动刷新 + 时间戳已有；`isFetching` spinner 已在刷新按钮。
- 5 查询并行（React Query 自动）；趋势图 160px 骨架与成品同构。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/lib/tasks/useUnifiedTasks.ts` + `src/app/(dashboard)/tasks/page.tsx` | 部分来源失败显式化（当前 fail-soft：任一有 data 时 hook 返回 `error: null`，`useUnifiedTasks.ts:289`——单个来源 500 被静默）：hook 增加 `errorsBySource: Partial<Record<SourceKey, unknown>>`（`SourceKey = 'overview' \| 'agent' \| 'profileCards' \| 'activeSessions' \| 'routineRuns'`，仅失败源出现），并派生 `unavailableSources`（error 且从无 data → 界面"不可用"）与 `staleSources`（error 且有旧 data → 界面"显示旧数据"）；页首按两类分别显示，对应区保留旧数据并标陈旧；全部无 data 才整页错误 | 监控页的错误与零值必须可区分到源 | `src/__tests__/lib/use-unified-tasks.test.ts`（新建：单源失败 errorsBySource/unavailable/stale 分类、全失败 error、fail-soft 保持） |
| 2 | `src/app/(dashboard)/tasks/page.tsx` | "更新于"改 `formatDate`（跨天带日期）+ 相对时间（"N 秒前"） | 时间可读性 | 无 |
| 3 | `src/app/(dashboard)/tasks/page.tsx` | 停滞列表 `slice(0,8)` 补"查看全部 N 条停滞 →"链接（`/tasks/all?status=stalled`） | 截断有出口 | 无 |
| 4 | `src/app/(dashboard)/tasks/page.tsx` | 运行中列表 `max-h-[480px] overflow-y-auto`（>8 条时内部滚动），不顶飞版面 | 长列表版面稳定 | 无 |
| 5 | `src/components/viz/Donut.tsx` | svg `aria-label` 改汇总描述（P28 #6 同一改动，本页受益） | a11y | P28 #6 |
| 6 | `src/app/(dashboard)/tasks/page.tsx` | KPI 网格 `xl:grid-cols-3 2xl:grid-cols-6`（与 P28 同批） | 密度合理 | 无 |
| 7 | `src/lib/tasks/useUnifiedTasks.ts` + `src/app/(dashboard)/tasks/page.tsx` | 刷新契约闭环：先把 `UnifiedTasksResult.refetch` 从 `() => void`（`results.forEach(r => r.refetch())` 不等待）改为 `() => Promise<void>`（`await Promise.all(results.map(r => r.refetch()))`）；页面刷新按钮再 `await Promise.all([unified.refetch(), timeseriesQuery.refetch()])`——点击等待五源 + 时序全部 settle，任一失败按钮结束 pending 并显示对应来源错误；自动轮询预算不变 | 手动刷新真正覆盖全页且可等待 | 无 |
| 8 | `src/__tests__/tasks/overview-page.test.tsx`（新建） | 页面测试：部分源失败时 amber 细条且旧数据保留；手动刷新同时触发 timeseries refetch；自动轮询频率未被改动（15s/3s 断言）；`/tasks/all?status=stalled` 出口链接存在 | 监控页关键断言固化 | vitest（既有体系） |

### 可量测验收标准

1. observability 五源中任一源 500：从无 data 的源显示"不可用"，有旧 data 的源显示"显示旧数据"（两类文案区分）；页首按来源点名，对应区保留旧数据标陈旧；全部无 data 时才整页错误。
2. 轮询频率不被改动（代码检查：observability 三端点各 15s、active-sessions 3s）。
3. 手动刷新后"更新于"时间戳更新且格式为 `formatDate`；点击刷新等待五源 + timeseries 全部 settle，任一失败按钮结束 pending 并显示对应来源错误。
4. 停滞 >8 条时列表底部出现"查看全部"链接并跳转 `/tasks/all?status=stalled`。
5. 运行中 >8 条时列表内部滚动，页面布局不推移。
6. axe：Donut svg `aria-label` 为汇总描述；KPI 链接可访问名含数值。

### 优先级、工作量、风险与顺序

- 优先级：P1（#1 监控页的错误可见性是运维生命线）。
- 工作量：S—M（0.5—1 天）。
- 风险：**轮询频率禁改**（限流桶顶格设计）；KPI 注册表结构不动；`useUnifiedTasks` 合流逻辑不动。回归面：监控各数据态 + 错误注入矩阵。
- 顺序：#1→#2→#3→#4→#5→#6。

## P37 — /tasks/agent

### 页面使命、用户任务与源码证据

Agent 会话观测：汇总卡（会话数/成功率/均耗时/均步数/总 token）、工具统计表、token 构成、工作流链、阶段 token 分布 Donut、错误与重试。

证据链：入口 `(dashboard)/tasks/agent/page.tsx`（339 行）——`api.observability.getAgent()`（`observability-agent`，**15s 轮询**，限流注释在案：与 useUnifiedTasks 同桶 0.2 req/s，5s 单查询即打满预算、零余量——焦点 refetch/多标签/多页叠加即超额，故统一 15s）；页头刷新按钮已存在（`:49—53`）；**完整错误态**（EmptyState + retry + `isFetching`）；组件 `MetricCard/Panel/SectionTitle/Donut/StatTile/AssetCard`；`formatDuration/formatTokens`（页内工具函数）。

### 值得保留的设计语言与交互资产

- **错误态是全站标杆之一**：加载骨架 + 失败 EmptyState（含 error.message + retry 按钮 isLoading 态）——P29/P31/P33/P34 缺的正是这套。
- 15s 轮询的限流注释（与 P36 同桶）——轮询纪律一致。
- 工具统计表 `tabular-nums` + 错误率分档着色（>5% 红）+ 空态 `EmptyInline`——监控表格的正确解剖。
- token 格式化（`formatTokens`：k/M 缩写）。

### UI 问题

- 五张汇总卡 `xl:grid-cols-5` 在 xl 下偏挤（label 长时换行）；MetricCard 无 tone/趋势（纯静态值，成功率无阈值着色——P36 同款语义在此缺失，好反例：P36 成功率有 good/warning tone）。
- 工具统计表 `overflow-x-auto` 已有（好）；但表头无 `scope="col"`。
- 工作流链（`wf.sequence` 工具名链 + `×N` 徽章）在长链时 flex-wrap 后箭头错位（`→` 与工具名分开换行）。
- Donut（tokens by phase）svg `aria-label` 仅 "tokens"（同族问题）。

### UX 问题

- 15s 轮询期间数据静默更新——无"上次更新于"时间戳（P36 有，本页缺），监控一致性欠一格。
- 成功率卡的 tone 缺失（见上）；错误率 >5% 的阈值无说明（为什么 5%）。
- 工作流链（`wf.sequence` 工具名链 + `×N` 徽章）在长链时 `flex-wrap` 后箭头与相邻工具名被拆行错位——改为相邻 token+箭头同组不拆（`key={i}` 索引 key 用于静态无局部状态列表是安全的，不改）。
- `refetch` 在错误态与正常态均可用（页头刷新按钮 `:49—53` 已存在）；缺的是"上次更新于"时间戳（P36 有，本页缺）——实施表 #1 只补时间戳。

### 桌面与移动端升级蓝图

桌面：5 卡行 + 工具表 + 双 Panel + Donut。移动：汇总卡 2 列、工具表横滚（已有）、工作流链改纵向堆叠。

### a11y

- 表格 `<th scope="col">`；错误率红色值同时有语义文本（%数字在）。
- Donut svg aria-label 汇总化（P28 #6 同批）。
- 页头刷新按钮已存在（`:49—53`），时间戳缺口在实施表 #1，不重复新增按钮。

### 可感知性能

- 骨架与成品同构（5 卡 + 大 Panel）；15s 轮询不动。
- `refetch` 已在错误态暴露（isFetching 传递正确）。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/tasks/agent/page.tsx` | "更新于"时间戳定为显示后端 `data.generated_at`（`AgentObservabilityResponse.generated_at` 已确认存在），加在页头既有刷新按钮旁；`error && data` 陈旧条（#4）引用同一次成功快照时间 | 单一时间源；不重复造按钮 | 无 |
| 2 | `src/app/(dashboard)/tasks/agent/page.tsx` | 成功率卡加 tone 阈值（≥90% good、<60% warning，与 P36 KPI 同规则） | 关键指标语义一致 | 无 |
| 3 | `src/app/(dashboard)/tasks/agent/page.tsx` | 工具统计表 `<th scope="col">`；错误率阈值（5%）以 title/脚注说明 | 表语义；阈值可理解 | 无 |
| 4 | `src/app/(dashboard)/tasks/agent/page.tsx` | background refetch 失败时的陈旧保留：当前 `if (error || !data)` 在有缓存 data 时也会整页切错误——改为仅 `!data` 才整页错误；`error && data` 时保留页面 + amber 陈旧条（引用最近成功响应的 `data.generated_at`，与 #1 同一时间源） | 可用旧数据不被错误页顶掉 | 无 |
| 5 | `src/components/viz/Donut.tsx` | svg `aria-label` 汇总化（P28 #6 同批） | a11y | P28 #6 |
| 6 | `src/app/(dashboard)/tasks/agent/page.tsx` | 汇总卡网格 `xl:grid-cols-5`→`lg:grid-cols-3 xl:grid-cols-5`（lg 两档过渡） | 卡片不挤压 | 无 |
| 7 | `src/__tests__/tasks/agent-page.test.tsx`（新建） | 页面测试：已有刷新按钮不重复；时间戳/陈旧条（error+data 保留页面）；长链相邻 token+箭头不拆行；重复序列无 React key warning；`!data` 错误恢复；成功率 tone 阈值 | 本页关键断言固化 | vitest（既有体系） |
| 8 | `src/app/(dashboard)/tasks/agent/page.tsx` | 工作流链换行错位：相邻工具名+箭头包为不拆分组（`whitespace-nowrap` 内联单元），长链整体 wrap | 长链排版不错位 | 无 |

### 可量测验收标准

1. 页头"更新于"时间戳随数据刷新更新；背景轮询失败且缓存数据在时页面保留 + 陈旧条（不被错误页替换）；无缓存时才整页错误。
2. 成功率 95% 显示 good tone、50% 显示 warning tone（阈值与 P36 一致）。
3. 表格 `<th scope="col">` 存在；错误率阈值有文本说明。
4. 两个相同工具序列的工作流链都正常渲染（无 key 冲突告警）。
5. `getAgent` 500 时错误 EmptyState 出现且 retry 可恢复（现有行为回归）。
6. 移动 375：汇总卡 2 列、表格横滚、工作流链纵向不错位。

### 优先级、工作量、风险与顺序

- 优先级：P2（#1/#2 监控一致性）。
- 工作量：S（0.5 天）。
- 风险：15s 轮询禁改（限流桶）；错误态保持现有水准不回退；`AgentObservabilityResponse` 类型不动。回归面：agent 观测各数据态。
- 顺序：#1→#2→#3→#4→#5→#6。

## P38 — /tasks/all

### 页面使命、用户任务与源码证据

全量任务列表：六源合流（分析 job/生成/Agent 会话/profile 卡/活动会话/例程运行）的统一任务表，按类型/状态/语言过滤 + 搜索；停止任务；深链 `?kind=`。

证据链：入口 `(dashboard)/tasks/all/page.tsx`（365 行，Suspense 因 `useSearchParams`）——`useUnifiedTasks()`（5 查询合流，`tasks` 数组来自各源全量合并）；`task-kind-registry`（`getVisibleTaskKindMetas/isVisibleTaskKind/taskKindLabel`）；FilterRail（kind/status/language 三段）+ FilterChip 行（`removeLabel` aria-label）；`TaskRow`（`onStop`、`showLive`）；**完整错误态**（EmptyState + retry）；`?kind=` 从 `useSearchParams` 初始化 filters；刷新按钮。

### 值得保留的设计语言与交互资产

- 完整三态：loading 骨架（4 条 h-24 同构）/错误 EmptyState + retry/空态区分——P36 缺的错误面在本页是有的。
- FilterChip 带 `removeLabel` aria-label 与"清除全部"——筛选可逆性完整。
- `?kind=` 深链初始化 + `isVisibleTaskKind` 校验——深链有白名单。
- 六源合流的统一任务模型（`UnifiedTask` normalize）——监控信息架构正确，监控密度保持。
- `TaskRow.formatElapsed` 已支持 s/m/h 分档（`task-row.tsx:13—18`）——长耗时任务的时间单位可读性现状健康，不列为改动项。

### UI 问题

- **列表无虚拟化/分页**：`filtered.map` 全量渲染——六源各源上限（profile cards 50、routine runs 50、活动会话全量）合计可数百行，长列表 DOM 重且滚动长（任务行为大卡片）。
- TaskRow 卡片偏高（showLive 模式含进度），连续滚动时无分组/吸顶日期分隔。
- 搜索框与筛选按钮行在移动端换行后，`filtersOpen` 面板与 FilterChips 行重复占据纵向空间。

### UX 问题

- **`?status=` 深链不支持**：P36 KPI 卡链接 `/tasks/all?status=stalled` 与 `/tasks/all?status=failed`——本页只消费 `?kind=`，`status` 参数被**静默忽略**，落地后用户看到的是全量而非承诺的过滤视图（跨页断链，P36 #3 的修复依赖本项）。
- `stopTask` 后无行级确认反馈（停止是中断操作——`canStop` 门控存在，但点击即派发）。
- 合流上限：profile cards limit 50、routine runs 50——超出 50 的近期历史不在列表（与 P31 同族的截断透明问题，较轻）。

### 桌面与移动端升级蓝图

桌面：FilterRail(3)+列表（9)；列表 >100 行启用 `react-virtuoso`（已在依赖）。移动：FilterRail 折叠面板（已有）；TaskRow 压缩 meta 行。

### a11y

- TaskRow 的停止按钮 `aria-label="停止 <任务名>"`；行状态 badge 有文本。
- `?status=`/`?kind=` 落地后 FilterChips 反映当前过滤（已有 chips 渲染——接上 status 参数即可）。

### 可感知性能

- 骨架同构；刷新 isFetching 透传。
- 大列表虚拟化（react-virtuoso 已在依赖，P09 FileTree 同款）。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/tasks/all/page.tsx` | `?status=` 深链消费：`searchParams.get('status')` 经 `STATUS_OPTIONS` 白名单校验后初始化 `filters.status`——修复 P36 KPI 链接（`/tasks/all?status=stalled|failed`）的断链 | 跨页深链承诺兑现 | P36 #3 |
| 2 | `src/app/(dashboard)/tasks/all/page.tsx` | 列表虚拟化定案：`react-virtuoso`（已在依赖，`package.json`），>100 行启用；≤100 行保持普通 map（不引入第二种方案） | 长列表 DOM 与滚动性能 | react-virtuoso（已在依赖） |
| 3 | `src/lib/tasks/useUnifiedTasks.ts` + `src/app/(dashboard)/tasks/all/page.tsx` + `src/components/tasks/task-row.tsx` | `stopTask` 根修（当前在 hook 内同步返回 boolean 且 `api.agent.cancel(...).catch(() => {})` 吞错）：hook 改为可观测 async mutation——按 `${kind}:${id}` 记录 pending 集合，成功 invalidate，失败保留错误并向页面返回；页面行内两段确认 → 行级 pending → 失败行内错误 + 重试 | 中断操作防误触；失败不吞错 | 无 |
| 4 | `src/app/(dashboard)/tasks/all/page.tsx` | 过滤条件全周期入 URL（guarded equality）：已有 `<Suspense>` 边界保留；初始化读 `?kind=&status=&lang=&q=`（白名单）；UI 变更时仅当目标 query 串与当前 URL 不同时才 `router.replace` 写回（防 effect/router 循环）；`useSearchParams` 变化时同步回 filters（back/forward 与 in-place 生效，同样带相等守卫） | 过滤现场可恢复、可分享、无同步循环 | 无 |
| 5 | `src/app/(dashboard)/tasks/all/page.tsx` | 合流来源上限透明：列表底部显示各源口径说明（"profile 卡/例程运行为最近 50 条"对应 API limit） | 截断透明 | 无 |
| 6 | `src/lib/tasks/useUnifiedTasks.ts` + `src/app/(dashboard)/tasks/all/page.tsx` | 部分来源失败可见：接 P36 #1 的 `errorsBySource/staleSources`——列表页在 stale 源存在时显示"部分来源不可用（X）"细条；全部无 data 才整页错误（现行 fail-soft 下 error 为 null 会静默单源失败） | 合流页的错误与零值可区分到源 | P36 #1 |
| 7 | `src/__tests__/tasks/all-page.test.tsx` + `src/__tests__/components/task-row-stop.test.tsx`（新建） | 页面与组件测试：`?status=`/`?kind=` 深链与白名单；URL 写回与 back/forward 同步；部分源失败细条；停止行内确认、行级 pending、失败不吞错可重试；虚拟化阈值（>100 行） | 本页关键断言固化 | vitest（既有体系） |

### 可量测验收标准

1. 访问 `/tasks/all?status=stalled`：列表以 stalled 过滤渲染、FilterChips 显示 status 筛选；`?kind=analysis` 同样生效。
2. `?status=` 为非法值时回落全量（白名单校验），无报错。
3. 列表 >100 行时滚动流畅（虚拟化生效，DOM 行数受控）。
4. 停止任务需行内确认；派发后行级 pending（按 `${kind}:${id}`）；失败时行内错误可重试（错误不被吞掉）；成功后任务状态随后续轮询更新。
5. 设置过滤后刷新页面：过滤条件从 URL 恢复；back/forward 与 in-place query 变化时 filters 跟随（guarded equality 无死循环）。
6. 移动 375：筛选面板可开合、TaskRow 无横向溢出。

### 优先级、工作量、风险与顺序

- 优先级：P1（#1 深链断链是跨页承诺违约）；#2/#3 P2。
- 工作量：M（1 天）。
- 风险：`useUnifiedTasks` 合流与轮询不动；`task-kind-registry` 不动；`?kind=` 现有行为保持。回归面：P36 KPI 链接落地、过滤/深链/停止矩阵。
- 顺序：#1→#4→#3→#2→#5→#6。

## P39 — /tasks/routines

### 页面使命、用户任务与源码证据

定时例程（Routine）管理：三张 KPI（启用/总数/连续失败）；新建例程（CreateForm）；按 kind/origin/state 过滤 + 搜索；行操作：fork、手动触发、启停、删除。

证据链：入口 `(dashboard)/tasks/routines/page.tsx`（243 行）——`useRoutines`（`_components/use-routines.tsx`：例程列表 + 每例行最近运行格 `runCellsByRoutine`）；`CreateForm`（`_components/create-routine-form`）；`RoutineRow`；mutation `setState/trigger/remove/fork`（`use-routines` 暴露，`isPending` 按 mutation 对象）；删除用 `window.confirm(t('tasks.routines.deleteConfirm'))`（原生 confirm）；**完整错误态 + 空态带新建 CTA**；`currentUserId` 传行（权限边界由行组件按 owner 判断）。

### 值得保留的设计语言与交互资产

- 三 KPI + 每例行最近运行格（`runCellsByRoutine`：例行近次运行点阵）——例程健康度一目了然，监控密度正确。
- 空态带"新建例程"CTA + 错误态带重试（P37 同级水准）。
- kind/origin/state 三维 facet + chips + 清除，筛选语言与全站一致。
- CreateForm 收展式（不占常驻版面）。

### UI 问题

- RoutineRow 操作按钮组（fork/触发/启停/删除）在行尾——移动端行内容多，按钮组溢出风险。
- `window.confirm` 原生对话框删除（与 P13 抽屉删除同族）——阻塞主线程、样式不可控、无 i18n 富文本。
- 各 mutation 的 `isPending` 按 mutation 对象传整行（fork.isPending → 该行 fork 按钮 pending——按对象分已比 P29 好，但同 mutation 两行同时操作时仍相互影响）。
- 运行格（runCells）点阵色块小（已有 `role="img"` 与每格 `title`，但整体 `aria-label` 只有"近 N 次"无分布）——实施表 #5 改含分布摘要。

### UX 问题

- fork（复制为例程副本）：成功/失败 toast **已存在**（`use-routines.tsx:75—81`）——剩余缺口是成功 toast 没有"查看副本"动作。
- 手动触发（trigger）：当前 mutation **无 onSuccess/onError/invalidate**（`use-routines.tsx:66—68`）——点完无任何反馈，运行格也不更新。
- 启停（setState）与删除（remove）：无 onError toast——失败静默（fork 是四个 mutation 中唯一有完整反馈的）。
- 各 mutation 的 `isPending` 是全局值——操作任一行时所有行的同类按钮一起 disabled（反馈错位，需按 `mutation.variables` 精确到行）。
- CreateForm 错误呈现（已读 `_components/create-routine-form.tsx` 源码确认）：客户端校验（nameRequired/promptRequired/handlerRequired）+ mutation `onError` 均落到行内 `error` 文本，且走 `t('tasks.routines.*')` i18n key——错误链完整；遗留点是错误文本无 `role="alert"` 读屏播报。

### 桌面与移动端升级蓝图

桌面：FilterRail(220px)+行列表；行操作按钮组收 DropdownMenu（>2 个操作）。移动：行改两列（主信息+操作菜单）。

### a11y

- 行操作按钮 `aria-label` 带例程名（"触发 <名称>"）；删除确认改 `ConfirmDialog` 后焦点圈定。
- 运行格点阵 `role="img"`（已有）；整体 `aria-label` 改含成功/失败/运行中分布摘要（实施表 #5）。

### 可感知性能

- 骨架 4 条同构；mutation invalidate 精确。
- 运行格数据来源（已读 `use-routines.tsx:39—54` 确认）：**一次** `api.routines.recentRuns(50)` 查询，前端按 `routine_id` 分组——零 N+1；真实局限是这 50 条为全局近期运行，不保证每条例程都有自己的最近 N 条（高频例程可挤掉低频的格子）；`recentRunsQuery` 失败当前不暴露，会让全部运行格静默消失。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/tasks/routines/page.tsx` + `_components/routine-row.tsx` | 删除改 `ConfirmDialog`（替 `window.confirm`，复用 P04 #2） | 原生 confirm 阻塞/不可样式化；确认语言统一 | P04 #2 |
| 2 | `src/app/(dashboard)/tasks/routines/_components/use-routines.tsx` + `page.tsx` + `routine-row.tsx`（调用链三文件齐备） | 四个 mutation 反馈闭环：fork 成功 toast **增加**"查看副本"动作（→ `/tasks/routines/[id]`）；trigger 补 **onSuccess toast + onError toast** + invalidate `routine-recent-runs`；setState/remove 补 **onError toast**。行级 pending 在 page 层按各 mutation 的 variables 形状计算并透传：fork `variables?.id === routine.id`、trigger/remove（variables 为字符串 id）`variables === routine.id`、setState `variables?.id === routine.id`——消除全局 pending 锁所有行 | fork 已有 toast 的升级而非新造；trigger/setState/remove 从零反馈到完整 | 无 |
| 3 | `src/app/(dashboard)/tasks/routines/page.tsx` + `_components/routine-row.tsx` | 操作按钮组移动端收 `ui/dropdown-menu`（>2 操作时"更多"）；按钮 `aria-label` 带例程名 | 移动可用；可访问名 | `ui/dropdown-menu`（已有） |
| 4 | `src/app/(dashboard)/tasks/routines/page.tsx`（页面级细条）+ `_components/use-routines.tsx`（暴露 `recentRunsQuery.isError`） | 运行格错误暴露与口径：`recentRunsQuery.isError` 时列表上方显示页面级细条"运行格暂不可用"+重试（不再静默消失）；`routine-row.tsx` 只消费分组后的 cells、不感知全局 query error；每行运行格 title 说明"全局最近 50 条运行（未必含本例程）"；**后端请求**：batch summary 端点（例程维度，需要每例程完整摘要时） | 页面级错误可见；职责边界正确 | 后端请求（batch summary） |
| 5 | `src/components/viz/StatusStrip.tsx`（真实共享文件，routines 行组件经 `@/components/viz/StatusStrip` 导入消费） | 运行格 `aria-label` 增强：现状 `role="img"` + `aria-label={`近 ${n} 次运行`}`（`:24`）——改含分布摘要（"近 10 次：8 成功 2 失败 1 运行中"）；`viz/StatusStrip` 的其他消费者一并回归 | 读屏获得分布而非只有计数；共享件多消费者 | `src/__tests__/components/status-strip.test.tsx` |
| 6 | `src/app/(dashboard)/tasks/routines/_components/create-routine-form.tsx` | 表单错误文本补 `role="alert"`（校验与服务端错误已确认走行内 `error` + i18n key，错误链完整） | 错误可被读屏播报 | 无 |
| 7 | `src/__tests__/tasks/routines-page.test.tsx` + `src/__tests__/components/status-strip.test.tsx`（新建） | 页面与组件测试：`recentRuns` 单次查询分组渲染（无 N+1）、`recentRunsQuery` 失败时"运行格暂不可用"；行级 pending 只影响本行；fork toast 带"查看副本"；trigger 成功 toast + invalidate；删除走 ConfirmDialog；StatusStrip `aria-label` 含分布；CreateForm `role="alert"` | 本页关键断言固化 | vitest（既有体系） |

### 可量测验收标准

1. 删除例程出现 `ConfirmDialog`（非原生 confirm）；取消不发请求；确认后列表移除该行。
2. fork 成功 toast 带"查看副本"动作链接并跳转到新例程详情（既有成功 toast 的增强）。
3. 手动触发后行级 pending（仅本行，其他行按钮不 disabled），完成后 toast 且运行格出现新运行点（`routine-recent-runs` 失效重取）。
4. 移动 375：行操作收进"更多"菜单且全部可达；按钮有可访问名。
5. 启停/删除失败时出现错误 toast（当前静默）；`recentRuns` 查询失败时运行格区显示"运行格暂不可用"+重试。
6. CreateForm 提交失败保留已填内容并显示行内错误（`role="alert"` 可播报）。

### 优先级、工作量、风险与顺序

- 优先级：P1（#1 原生 confirm 是明确体验缺陷）；#2/#3 P2。
- 工作量：M（1 天）。
- 风险：`api.routines.*` mutation 契约不动；`use-routines` 的数据合流不动；CreateForm 字段语义不动。回归面：例程 CRUD/fork/触发/启停矩阵。
- 顺序：#1→#2→#3→#5→#4→#6。

## P40 — /tasks/routines/[id]

### 页面使命、用户任务与源码证据

单条例程详情：八张信息卡（状态/类型/调度/时区/下次/上次/连续失败/来源）；agentic prompt 展示；运行历史（状态徽章 + 触发方式 + 耗时 + 错误 + 摘要）。

证据链：入口 `(dashboard)/tasks/routines/[id]/page.tsx`（211 行）——`use(params)` 解 Promise 参数（Next 15 语义）；**两条独立轮询**：`api.routines.get(id)` 15s、`api.routines.runs(id, 50)` **10s**（不同档位，各有独立语义——例程元数据变化慢、运行历史要快）；**分区错误态**（routineError 与 runsError 各自 EmptyState）；`fmt`（Invalid Date 防护 `—`）；`RunRow`（`normalizeStatus` 徽章、`viewTrace` 链 `/tasks/agent`）。

### 值得保留的设计语言与交互资产

- 双轮询分档（15s 元数据 / 10s 历史）——不同新鲜度需求不同频率，且都不在 observability 限流桶（`useUnifiedTasks` 注释确认 routine 端点独立）。
- **分区错误隔离**：routine 失败与 runs 失败各自呈现，不互相拖垮（P36 缺的正是这个）。
- `fmt` 的 Invalid Date 防护（`Number.isNaN(date.getTime()) → '—'`）——时间渲染健壮。
- 运行历史 50 条 + 每行完整上下文（状态/触发/时间/耗时/错误/摘要截 3 行）。

### UI 问题

- 八张 InfoCard `xl:grid-cols-4`（两行）——硬套 `AssetCard` 带来三个副作用：`typeLabel="详情"` 噪音角标、每卡重复 description/tag、长值（schedule/timezone/origin）truncate 后只靠 title 悬浮（触屏/键盘不可读）。改为本页语义 `<dl>` 紧凑卡（同视觉语言），见实施表 #3。
- 运行历史行内 `viewTrace` 链接文本与 meta 文本同级（`text-xs`），链接的可发现性弱。
- prompt 卡 `whitespace-pre-wrap` 无最大高度（超长 prompt 撑爆版面）。

### UX 问题

- 本页无写操作（启停/编辑/触发都在 P39 列表行）——用户进到详情最想做的"暂停/触发"却不在场，操作发现性断（详情页是自然的操作位置）。
- `viewTrace` 链 `/tasks/agent` 是页面级链接（非定位到该 session）——跳过去后用户要在工具统计里自己找对应会话（深链粒度不足，属数据边界，先登记）。
- 两档轮询在离开页面后自动停止（React Query 组件卸载即停，好）；返回时同 queryKey 命中 React Query 全局 60s 缓存直接显示（无骨架闪烁——现状可接受，不引入跨查询的数据占位，避免换 id 时串显上一条例程）。
- 运行历史 `runs(id, 50)` 上限 50 无"更多"入口。

### 桌面与移动端升级蓝图

桌面：4×2 信息卡 + prompt + 历史；页头加操作组（触发/启停，复用 P39 mutation）。移动：信息卡 2 列、历史行压缩。

### a11y

- InfoCard 语义化改造（实施表 #3）：`<dl><dt><dd>` 紧凑卡，长值 `break-words` + 两行后可展开（`aria-expanded`），不依赖 `title` 悬浮（title 存在只是事实，不等于键盘/触屏可读）。
- 运行历史 `role="feed"` 或 list 语义；状态徽章有文本。
- prompt 区 `tabIndex={0}` + `aria-label`（超长时键盘可滚，配合 max-h）。

### 可感知性能

- 两查询独立骨架（InfoCard 骨架 / 历史骨架分区）已有；60s 全局缓存覆盖同 id 往返，陈旧标记兜底 background 失败。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/tasks/routines/[id]/page.tsx` | 页头操作组：触发 / 启停（复用 P39 的 `api.routines.trigger/setState` mutation）+ 返回列表链接 | 详情页是操作的自然位置；当前写操作只存在于列表行 | `api.routines`（既有端点，无新增） |
| 2 | `src/app/(dashboard)/tasks/routines/[id]/page.tsx` | 双分区错误与陈旧策略（**不引入跨查询的数据占位 `placeholderData`**——同 queryKey 返回时 React Query 60s 全局缓存已可直接显示，且 dynamic id 变化时占位数据会把上一条例程短暂显示在新 id 下）：两查询各分区补 retry 按钮；background refetch 失败且旧数据在时保留显示 + 陈旧标记；换 id 时正常走新查询骨架 | 分区可恢复；id 切换不串旧数据 | 无 |
| 3 | `src/app/(dashboard)/tasks/routines/[id]/page.tsx`（`InfoCard`） | InfoCard 弃用 `AssetCard` 改语义 `<dl>` 紧凑卡（同视觉语言：rounded-xl border 白底）：`<dt>` 为 label、`<dd>` 为 value（`break-words`，最多两行 `line-clamp-2`），超长时"展开/收起"按钮（`aria-expanded`）呈现全文——触屏/键盘/读屏三通道可达，不依赖 title 悬浮；顺带自然消除重复的"详情"角标与 description/tag | 长值全通道可读；卡片语义正确 | 无 |
| 4 | `src/app/(dashboard)/tasks/routines/[id]/page.tsx` | prompt 卡 `max-h-[320px] overflow-y-auto` + `tabIndex={0}` | 超长 prompt 版面与键盘可读 | 无 |
| 5 | `src/app/(dashboard)/tasks/routines/[id]/page.tsx`（`RunRow`） | 耗时格式复用 `formatDurationMs`（当前 `(duration_ms/1000).toFixed(1)s` 固定秒——长运行会显示数千秒）；运行历史 50 条上限提示改"本次显示上限 50 条，可能仍有更多"（不声称"最近 50"）；`viewTrace` 链接加 `aria-label`（"查看该次运行的会话"） | 时间单位可读；上限口径诚实；链接可理解 | 无 |
| 6 | `src/app/(dashboard)/tasks/agent/page.tsx`（P37）+ **后端请求**（`docs/backend-requests.md`） | 会话级深链两级：v1 支持 `/tasks/agent?session=<id>`——P37 页在已加载的 recent sessions 中定位/高亮该会话（未命中时提示"不在最近列表"）；v2 **后端请求**：按 id 查询会话的端点，保证任意历史 session 可达 | 追踪粒度从页面级到会话级 | 后端请求（v2）；P37 联动（v1） |
| 7 | `src/__tests__/tasks/routine-detail-page.test.tsx`（新建） | 页面测试：trigger/state mutation 操作组；双分区 retry 与陈旧标记；换 id 不串显上一条例程数据；长耗时格式（h/m）；50 条上限措辞；trace link `aria-label` | 本页关键断言固化 | vitest（既有体系） |

### 可量测验收标准

1. 详情页头可直接触发一次运行（触发按钮 pending → toast → 历史出现新行）；启停切换后状态卡更新。
2. 从详情回列表再返回（同 id、60s 内）：命中全局缓存直接显示（无骨架）；切换到另一条例程 id 时正常走新查询骨架且不短暂显示上一条例程。
3. 两查询分区错误行为：routine 失败时信息卡区错误块（带 retry）且历史区正常；runs 失败时反之；background refetch 失败且有旧 data 时对应分区保留并标陈旧，不整页替换。
4. 超长 prompt 在 320px 内滚动且键盘可达。
5. 运行历史恰 50 条时显示"已达显示上限，可能仍有更多"；少于 50 条时不显示该提示；`viewTrace` 有可访问名。
6. 移动 375：信息卡 2 列、历史行不溢出。

### 优先级、工作量、风险与顺序

- 优先级：P2（#1 操作可达性最实）。
- 工作量：S—M（0.5—1 天）。
- 风险：双轮询档位不动（15s/10s 各有语义）；`use(params)` 语义不动；mutation 复用 P39 契约不新造。回归面：详情页操作/错误隔离/导航闪烁矩阵。
- 顺序：#1→#2→#3→#4→#5→#6（后端另计）。

## P41 — /tasks/services

### 页面使命、用户任务与源码证据

服务与基础设施健康页：服务健康卡（API/DB/图库/对象存储等，状态 + 端口直达）、快速链接（Prometheus/Grafana/Neo4j/MinIO）、Worker 池、运行时指标。

证据链：入口 `(dashboard)/tasks/services/page.tsx`（328 行）——`api.observability.get()`（`observability-overview`，15s 轮询，限流注释在案）；**完整错误态**（EmptyState + retry）与"上次更新"时间戳（`formatDate`）；`translateOrFallback`（i18n key 缺失回落英文文案——已有的 fallback 机制，不是"无 i18n"）；`buildServiceUrl`（`window.location.hostname` + 端口生成外链）；`serviceTone/languageTone`；`StatTile/Panel/Availability/PoolMetric`。

### 值得保留的设计语言与交互资产

- `translateOrFallback` 模式：后端返回的服务名/描述在缺 i18n key 时回落原文——**已存在**，本页 i18n 基线健康，不需要"补 i18n"。
- 完整错误态 + `generated_at` 时间戳 + 手动刷新（监控三件套齐）。
- 状态点 + 状态徽章（up/degraded/down）双编码（色 + 文字）；端口外链 `rel="noreferrer"`。
- PoolMetric 对 unavailable 显示 `--` 而非伪造 0。

### UI 问题

- 服务健康卡 `sm:grid-cols-2 lg:grid-cols-2` 在 xl 下仍 2 列——宽屏下卡片过宽（`line-clamp-2` 描述留白多）。
- `buildServiceUrl` 用硬编码 `http://` 拼端口外链——页面协议与各服务端口实际 TLS 支持不一定一致：https 部署下打开 http 端点可能不可达或触发降级警示；但盲改为页面协议同样危险（Prometheus/Grafana 等端口未必提供 TLS）。根本方案是后端下发 canonical URL（见实施表 #3），前端只接受 `http/https` scheme。
- 快速链接卡与服务健康卡视觉同构但语义不同（外链 vs 状态）——仅靠图标区隔，认知负担。
- 指标区 `hint={metric.query || …}`——PromQL 原文直接暴露给所有用户（调试信息噪音，应折叠）。

### UX 问题

- **背景轮询失败会整页切错误**：当前 `if (error || !data)` 在有缓存 data 时（`error && data`）也成立——一次轮询失败，整页健康卡被错误页替换（不是"继续显示陈旧数据"）。根修：仅 `!data` 才整页错误；`error && data` 时保留卡片 + amber 陈旧条（见实施表 #1）。
- 服务状态只有 up/degraded/down 三态——`degraded` 与 `down` 的 `bg-rose/bg-red` 接近（`rose-400` vs `red-500` 状态点），分档不够拉开。
- 内部服务（无端口）只有"内部服务"灰字——无"为什么不可直达"的说明（如"仅集群内访问"）。
- 无按状态的排序/置顶（down 的服务应排最前——运维语义）。

### 桌面与移动端升级蓝图

桌面：健康卡 `sm:grid-cols-2 xl:grid-cols-3`；down/degraded 服务排前。移动：卡片单列；端口链接 ≥44px 点按区。

### a11y

- 状态点 `aria-hidden`（状态徽章文本已编码）；外链 `aria-label`（"打开 Prometheus（新窗口）"）。
- `Availability` 徽章文本已有；指标区可访问名完整。

### 可感知性能

- 15s 轮询不动；骨架 3 卡同构。
- 陈旧指示：用 `dataUpdatedAt`（React Query 提供）渲染"数据更新于 X"，失败轮询期间显示"可能已过期"。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/tasks/services/page.tsx` | 陈旧指示：`dataUpdatedAt` 渲染"数据更新于 X"；轮询失败（`isError && data`）时显示 amber 条"刷新失败，显示的是 X 时的数据" | 监控数据的新旧/可信度透明 | React Query `dataUpdatedAt`（现成） |
| 2 | `src/app/(dashboard)/tasks/services/page.tsx` | 服务排序：down/degraded 排前（稳定排序），其余按 key | 运维优先级 | 无 |
| 3 | `src/app/(dashboard)/tasks/services/page.tsx` + **后端请求**（`code-scalpel/pkg/api/observability/dto.go` 的 `ServiceStatus`/`QuickLink` 增加配置来源的 canonical `url`；`src/lib/api/types/observability.ts` 同步） | 外链协议根治与安全：后端按部署配置下发 canonical `url`；前端仅接受 `http:`/`https:` scheme——字段存在但 scheme 非法（如 `javascript:`/`file:`/裸串）时**拒绝渲染链接**并显示"链接配置无效"（**不**回退推导 URL，防把危险/无效值洗成可点链接）；仅字段完全缺失才走现有 `http://hostname:port` fallback 并标注"HTTP 端点" | canonical url 不被滥用；危险值不成链 | 后端请求（canonical url 字段） |
| 4 | `src/app/(dashboard)/tasks/services/page.tsx` | 指标 PromQL 折叠（`<details>` 内放 `metric.query`，hint 默认显示友好说明） | 调试噪音治理 | 无 |
| 5 | `src/app/(dashboard)/tasks/services/page.tsx` | down/degraded 状态点色拉开（down `bg-red-500`、degraded `bg-amber-400`）；"内部服务"补说明文案（"仅集群内访问"） | 状态可辨；可达性诚实 | `messages/*.json` |
| 6 | `src/app/(dashboard)/tasks/services/page.tsx` | 健康卡 `xl:grid-cols-3`；外链 `aria-label` 含服务名与"新窗口" | 宽屏密度；a11y | 无 |
| 7 | `src/__tests__/tasks/services-states.test.tsx` + 扩展 `src/__tests__/tasks/services-i18n.test.tsx`（既有） | 状态与 i18n 测试：初始 `!data` 整页错误；`error && data` 保留卡片 + 陈旧条；canonical https 优先 / canonical http 接受 / **scheme 非法时拒绝渲染链接并显示"链接配置无效"（不回退）** / 无 url 走 http fallback 并标注；down 排序在前；外链 `aria-label` | 本页关键断言固化 | vitest（既有体系） |

### 可量测验收标准

1. 背景轮询失败且缓存数据在：健康卡保留显示 + 顶部"显示的是 X 时的数据"amber 条（不被错误页替换）；恢复后轮询成功时 amber 条消失；无任何缓存时才整页错误。
2. 注入一个 down 服务：它排在健康卡列表首位。
3. 外链协议与安全：后端下发 canonical `https://…` url 时优先使用；下发 `http://…` 时按原样使用（不升级）；url 字段存在但 scheme 非 http/https 时不渲染链接并显示"链接配置无效"（不回退推导 URL）；字段完全缺失时走 `http://hostname:port` fallback 并标注"HTTP 端点"。
4. 指标区默认不显示 PromQL 原文（折叠在 details 内）。
5. down 与 degraded 的状态点/徽章在灰度下可区分（明度差）。
6. 移动 375：卡片单列、外链点按区 ≥44px。

### 优先级、工作量、风险与顺序

- 优先级：P1（#1 陈旧透明是监控可信度）；#2/#3 P2。
- 工作量：S（0.5 天）。
- 风险：15s 轮询禁改；`translateOrFallback` 机制不动；`buildServiceUrl` 的 hostname fallback 保留（仅在后端 canonical url 缺失时使用，并按 http/https scheme 白名单校验）。回归面：服务健康/外链/陈旧矩阵。
- 顺序：#1→#2→#3→#5→#4→#6。

---

## 5. 特殊 UX 表面（D1—D5）

## D1 — 全局 404

### 触发路径、边界与源码证据

两条真实来路：(a) 用户直接访问不存在的 URL（手输、旧书签、外部链接）；(b) 站内失效链接——当前最主要的生产者是 E6/E7：`/templates*` 的请求**先经 config redirects 一次 308 到 `/doc-templates*`**（redirects 在 middleware 之前执行），而目标路由不存在，随后由 Next 路由解析落到本页 404——是"一次 308 + 目标缺失"，不是两次重定向。边界：`src/app/not-found.tsx`（23 行，**服务端组件**），是 App Router 最外层 404 兜底；证据：`data-testid="app-not-found"` / `app-not-found-home`，文案走 `getTranslations('common.errorBoundary')`（notFoundTitle/notFoundDescription/backHome），唯一动作是 `Link href="/"`。

### 值得保留的资产

- 服务端直出——不依赖任何客户端 JS、不依赖可能已崩溃的客户端 provider，最稳的兜底形态。
- 卡片构图克制（404 大号标注 + 标题 + 说明 + 单 CTA），有 `data-testid` 可测。

### UI/UX/状态诚实/恢复路径问题

- **恢复路径单一且指向错误**：`/` 是营销首页——登录用户 404 后被打回公开营销页，而非应用内家（`/codesets`）。应主 CTA 去 `/codesets`、次链接回 `/`（与 P18 module-disabled 同一修正）。
- **无"你想去哪"信息**：页面不显示用户请求的路径或来源——站内失效链接（E6/E7）产生的 404 与手输错误看起来完全一样，无法自查"是链接坏了还是我记错了"。
- 无站内搜索/导航出口（顶部无导航壳——404 渲染在根布局之外还是之内？本文件渲染时仍有根 `layout.tsx`（html/body/providers），但没有 dashboard 壳导航）。
- 无 `data-testid` 之外的恢复路径测试锚点（`app-not-found-home` 只有一个）。

### 升级蓝图

桌面/移动同构：居中卡 `max-w-md`；服务端 `not-found.tsx` 渲染文案与结构，新增客户端子组件 `src/app/_components/not-found-recovery.tsx` 负责路径显示与条件返回——用 `usePathname()` 读当前路径显示"未找到：<path>"；仅当 `document.referrer` 同源且 `history.length > 1` 时追加"返回上一页"次动作。主按钮固定 `/codesets`（"返回应用"）、次按钮固定 `/`（"营销首页"）。E6/E7 改目标后补一条语境说明（"旧模板页已搬家到 /diagram-sets"——仅当 path 命中 `/templates*` 或 `/doc-templates*` 时显示）。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖/测试落点 |
|---|---|---|---|---|
| 1 | `src/app/not-found.tsx` | 主 CTA 改 `/codesets`（"返回应用"），次链接保留 `/`（"营销首页"） | 登录用户回应用而非营销页 | `e2e/not-found.spec.ts`（新建） |
| 2 | `src/app/_components/not-found-recovery.tsx`（新建，client） | `usePathname()` 显示"未找到：<path>"；`document.referrer` 同源且 `history.length > 1` 时追加"返回上一页"（`router.back()`） | 区分"链接坏了"与"记错了"；返回仅作补充非唯一恢复路 | `src/__tests__/not-found-recovery.test.tsx`（新建） |
| 3 | `src/app/not-found.tsx` | 渲染 `NotFoundRecovery` 子组件；命中 `/templates*`/`/doc-templates*` 时显示"旧模板页已搬家到 /diagram-sets"语境链接（E6/E7 根治联动） | 死链源头给用户明确去向 | E6/E7 联动验收 |
| 4 | `messages/*.json` | 新增动作/路径/语境文案 key（`common.errorBoundary.backToApp` 等） | i18n 纪律 | grep 无硬编码 |
| 5 | `e2e/not-found.spec.ts`（新建） | 404 契约测试：直接访问 `/no-such-page` 显示 404 卡、路径文本、主 CTA `/codesets`、次链接 `/` | 兜底面防回归 | Playwright 既有体系 |

### 可量测验收标准

1. 直接访问 `/no-such-page`：显示 404 卡，主 CTA 指向 `/codesets`，次链接指向 `/`；路径文本显示 `/no-such-page`。
2. 键盘：Tab 顺序 主 CTA→次链接→（可选）返回上一页；全程可见 focus 环。
3. 读屏：`h1` 唯一且先读，路径文本与动作可播报（`role="main"` 地标内）。
4. 移动 375：卡片居中不溢出，两动作纵向堆叠 ≥44px。
5. E6/E7 根治后：访问 `/templates` 不再落到 404（落在 /diagram-sets）——死链源头在 e2e 断言为 0。
6. Console：无 hydration 错误；`data-testid="app-not-found"` 存在。

### 优先级、工作量、风险、回滚与顺序

- 优先级：P1（恢复路径错误是高频硬伤；E6/E7 联动）。
- 工作量：XS—S（0.5 天）。
- 风险：极低的孤立页面；`usePathname` 客户端读取与服务端文案渲染不冲突（无 middleware header 注入，方案唯一为客户端子组件）。
- 回滚：单文件还原即可。顺序：#1→#4→#2→#3→#5；#3 随 E6/E7 联动。

## D2 — 全局渲染错误（global-error）

### 触发路径、边界与源码证据

根布局（`src/app/layout.tsx`）或其 provider 链（i18n/auth/React Query）抛错时的最后兜底——此时连 Tailwind 配置、next-intl、共享组件都可能已不可用。证据：`src/app/global-error.tsx`（77 行，client）——**自含 `<html><body>`**（替代崩溃的根布局输出）；样式全部 inline（不依赖 Tailwind 类编译链）；中英按 `navigator.language` 自判（不依赖可能已死的 `next-intl` provider）；`console.error('[global-error]', error)`；digest 显示；当前唯一动作 `window.location.reload()`；`data-testid="global-route-error"` / `-reload`。Next.js 14 约定：`global-error` 接收 `{ error, reset }` 两个 props（官方 error 文件约定，`reset()` 用于尝试重新渲染出错段）。

### 值得保留的资产

- **自包含设计完全正确**：inline style、`navigator.language` 双语、无外部组件依赖——在"什么都可能已崩溃"的边界上这是教科书式的兜底写法，不许在升级中破坏（不得引入共享组件/Provider/Tailwind 类）。
- digest 显示边界得当：Next 的错误 digest 是无敏感信息的哈希，可用于报障；未显示 stack（正确）。
- 唯一动作现状简洁——只需按本节定案补足 reset 与 digest 可用性。

### UI/UX/状态诚实/恢复路径问题

- **focus 与播报缺失**：错误出现时焦点不移动、无 `role="alert"`——键盘/读屏用户不知道页面已坏、也不知道有可点的恢复按钮。
- **恢复动作缺主从**：当前只有 full reload。按 Next.js 14 约定应先 `reset()`（尝试恢复 React 树，代价小、可能保留应用状态），失败时用户再选 full reload。注意：`global-error` 会替代根布局，`/` 不是另一条独立渲染路径——不得把"返回首页"当作可靠出口。
- **数据安全红线**：不得把"清除 localStorage / 本地数据"作为恢复手段——P32 的模型池、默认项、绑定等用户数据在 localStorage，清数据是不可接受的功能损失。崩溃由脏数据引起的概率远低于由代码 bug 引起，用数据毁灭换恢复是本末倒置。
- digest 对终端用户不可理解（一串哈希无说明、无复制途径、无上报指引）。

### 升级蓝图

桌面/移动同构：居中卡（现状 inline 风格保持）；`role="alert"` + 主按钮 autofocus；动作组【重试（`reset()`）】主 +【重新加载（`window.location.reload()`）】次；digest 一行说明 + "复制"小按钮；不触碰任何持久化数据。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖/测试落点 |
|---|---|---|---|---|
| 1 | `src/app/global-error.tsx` | 接收 `reset` prop（Next.js 14 error 约定）；主按钮"重试"调 `reset()`，次按钮"重新加载"调 `window.location.reload()`；不清理任何持久化数据 | reset 代价小且可能保留状态；数据零损失 | `src/__tests__/app-global-error.test.tsx`（新建） |
| 2 | `src/app/global-error.tsx` | `main` 加 `role="alert"`；重试按钮 `autoFocus` | 错误可被播报、键盘可达 | 同上测试文件 |
| 3 | `src/app/global-error.tsx` | digest 配说明文案（"反馈问题时请附上此代码"）+ 点击复制按钮（`navigator.clipboard`，失败降级 `document.execCommand`） | digest 可用于报障，不泄露堆栈 | 同上测试文件 |
| 4 | `src/app/global-error.tsx` | 不引入任何共享依赖（约束项）：任何改动不得给 global-error 增加除 react/next 外的 import——写入文件头注释 | 自包含边界防腐蚀 | code review 清单 |
| 5 | `src/__tests__/app-global-error.test.tsx`（新建） | 渲染测试：无 provider 环境下双动作渲染、`reset()` 被调用、reload 被调用、`localStorage` 未被触碰、role=alert、digest 条件显示与复制 | 兜底面与数据安全防回归 | vitest（既有体系） |

### 可量测验收标准

1. 注入根布局抛错：global-error 自含 html/body 渲染成功（不二次崩溃）；`role="alert"` 存在。
2. 主按钮点击调用 `reset()`（mock 断言）；次按钮点击调用 `window.location.reload()`。
3. 全过程中 `localStorage` 读写为零（spy 断言）——用户数据（含 P32 蓝图）不受任何影响。
4. digest 存在时显示且可复制到剪贴板；无 stack/敏感信息渲染。
5. 移动 375：双动作纵向堆叠 ≥44px。
6. Console：错误被 `console.error` 记录一次（非循环）；无 hydration 异常。

### 优先级、工作量、风险、回滚与顺序

- 优先级：P1（reset 缺失与 focus/播报是真实硬伤；数据安全是红线）。
- 工作量：XS—S（0.5 天）。
- 风险：自包含边界是红线；`reset` 在根布局持续崩溃时可能反复失败——此时用户自然退到 reload，双按钮语义已覆盖。
- 回滚：单文件还原。顺序：#1→#2→#3→#5；#4 为持续约束。

## D3 — Dashboard 错误边界

### 触发路径、边界与源码证据

`(dashboard)` 段内任一页面渲染抛错（数据形状异常、组件 bug、查询层未捕获）时的段级兜底——此时根布局与 dashboard 壳（顶栏/导航）仍存活。证据：`src/app/(dashboard)/error.tsx`（43 行，client）——`useTranslations('common.errorBoundary')`（此时 provider 正常，可以用 next-intl）；`reset()` 重试按钮；digest 显示；`console.error('[dashboard-error]', error)`；`data-testid="dashboard-route-error"` / `-retry`。

### 值得保留的资产

- 段级边界位置正确：dashboard 壳保留（用户不丢失导航上下文），`reset()` 只重渲染出错段——这是 Next error.tsx 的正确用法。
- 与 D2 的分层清晰：D3 依赖存活的应用壳所以能用 i18n 与共享样式，D2 什么都不依赖——两层语义各自成立。
- digest + `console.error` 前缀日志（`[dashboard-error]`）有定位价值。

### UI/UX/状态诚实/恢复路径问题

- **重复失败无出口**：`reset()` 是唯一动作——若错误是确定性的（如某条数据必炸），用户点重试会无限循环失败，页面没有"返回列表/回工作台"的逃生链接。
- **focus 缺失**：错误出现时不移焦、无 `role="alert"`；reset 按钮不自聚焦。
- **错误上报语义**：`console.error` 只是本地日志——评审定案：前端 v1 不引入 Sentry 等新 SDK，保持本地日志 + digest 可报障；post-v1 若建设上报通道，另立产品任务（不在本评审范围）。
- digest 的用途说明缺失（同 D2）。

### 升级蓝图

桌面/移动同构：居中卡（现状）；动作组【重试】+【返回代码集 `/codesets`】；`role="alert"` + 一次性 focus 到重试按钮（不循环打扰）；digest 配说明行。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖/测试落点 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/error.tsx` | `main` 加 `role="alert"`；mount 后一次性 focus 到重试按钮（`useEffect` + ref，非 autoFocus 循环打扰） | 键盘/读屏可达 | vitest：focus 断言 |
| 2 | `src/app/(dashboard)/error.tsx` | 加次动作 `Link href="/codesets"`（"返回代码集"） | 确定性错误的逃生路径 | vitest：双动作渲染 |
| 3 | `src/app/(dashboard)/error.tsx` | digest 配说明文案（`common.errorBoundary.digestHint`） | digest 可用化 | `messages/*.json` |
| 4 | （监控边界约束）错误上报通道 | 前端 v1 不引入 Sentry/新 SDK：保持 `console.error` + digest 可报障；post-v1 建设上报通道时另立产品任务——本条为约束项，防止 v1 范围蔓延 | v1 范围定案 | 无（不实施） |
| 5 | `src/__tests__/`（如 `dashboard-error-boundary.test.tsx`，新建） | 边界测试：抛错子树 → 边界显示 → reset 恢复；重复失败时逃生链接在场 | 边界防回归 | vitest（既有体系） |

### 可量测验收标准

1. 段内组件抛错：dashboard 壳（顶栏/导航）保留，错误卡显示；`role="alert"` 存在。
2. 错误出现后焦点一次性落在重试按钮；Tab 可到"返回代码集"。
3. 读屏：错误标题/说明/digest 被播报一次（不循环）。
4. 连续两次 reset 仍失败：逃生链接仍可达且可跳 `/codesets`。
5. 移动 375：卡片居中不溢出，两动作 ≥44px。
6. Console：`[dashboard-error]` 前缀日志一条（非循环）；无额外未捕获异常。

### 优先级、工作量、风险、回滚与顺序

- 优先级：P1（focus/播报与确定性错误逃生是真实缺口）。
- 工作量：XS—S（0.5 天）。
- 风险：边界内改动不影响业务页；`useTranslations` 可用性依赖段壳存活（成立）；#4 仅登记不动代码。
- 回滚：单文件还原。顺序：#1→#3→#2→#5；#4 随跨页章节决策。

## D4 — Codeset 详情 loading

### 触发路径、边界与源码证据

导航到 `/codesets/[id]` 时路由段挂起期间的 `loading.tsx` 骨架（服务端流式边界），随后页面自身还有第二套加载态（`codesets/[id]/page.tsx` 的 `Skeleton h-[720px] rounded-none` + 8 条 `h-14`）。证据：`src/app/(dashboard)/codesets/[id]/loading.tsx`（13 行，`data-testid="codeset-detail-loading"`）：标题条 + `md:grid-cols-3` 三卡 + 大主面板。对读 P07 真实首屏（`codesets/[id]/layout.tsx` + `page.tsx` + `ProfileCardReader`）：成品是**壳顶栏（h-12）+ 三栏栅格（outline 260px / article 弹性 / source 320px，lg 起）**或居中空态/上传卡——D4 的"标题+三卡+主面板"与三者**都不**同构。

### 值得保留的资产

- 骨架有独立 `data-testid`，且是路由级流式骨架（首字节即达）——方向正确。
- 用 `bg-muted` token 系而非硬编码色，主题兼容。

### UI/UX/状态诚实问题

- **骨架与成品不同构（CLS 主因）**：三卡行（`md:grid-cols-3`）在成品中不存在；主面板在成品是三栏不对称栅格——加载完成瞬间布局全面跳变，骨架失去了"预览结构"的意义。
- **双层 loading 不一致**：route loading（D4）→ 页面内 skeleton（另一套形状）→ 成品，三段形状互不相同，用户看到三次跳变。
- **无 a11y 语义**：无 `role="status"`/`aria-busy`/`aria-label`——读屏用户在加载期什么都听不到（骨架是纯 div 脉冲）；`animate-pulse` 未验证 reduced-motion 降级（Tailwind 的 pulse 默认不响应 `prefers-reduced-motion`）。
- 骨架在 `<md` 仍有 `md:grid-cols-3` 之前的单列堆叠（好），但与成品移动单列的组成也不一致。

### 升级蓝图

桌面：骨架 = 壳内三栏同构（左 260px 轨 + 中央文章列（`max-w-[820px]` 标题/段落线）+ 右 320px 轨），与 `ProfileCardReader` 栅格同形。唯一实现：抽取共享 `CodesetDetailLoadingShell.tsx`，由 route `loading.tsx`（导航挂起期）与详情页客户端 React Query 加载分支（`projectLoading`）**共同渲染**——route-level loading 覆盖不了客户端查询期，两层必须用同一组件。移动（<lg）：单列文章列骨架（左右轨不渲染，与成品移动态一致）。`role="status" aria-busy="true" aria-label="正在加载项目"`；动效统一 `motion-safe:animate-pulse`（reduced-motion 下静止）。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖/测试落点 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/codesets/[id]/_components/CodesetDetailLoadingShell.tsx`（新建共享件） | 骨架改三栏同构：lg 起 `grid-cols-[260px_minmax(0,1fr)_320px]`，中央列放标题/段落脉冲线，左右轨各一列线；<lg 单列；`role="status" aria-busy="true" aria-label`（i18n）；动效 `motion-safe:animate-pulse` | 与 P07 成品栅格同构，消除 CLS；a11y 与 reduced-motion 合规 | 与 P07 #2 同批（视觉对比截图） |
| 2 | `src/app/(dashboard)/codesets/[id]/loading.tsx` + `src/app/(dashboard)/codesets/[id]/page.tsx` | route `loading.tsx` 改为渲染 `CodesetDetailLoadingShell`；详情页客户端 `projectLoading` 分支**同样**改渲染该共享件（route-level 覆盖不到 React Query 加载期）——消灭双层异形 loading | 两层骨架唯一实现 | 视觉回归 |
| 3 | `src/app/(dashboard)/codesets/[id]/_components/CodesetDetailLoadingShell.tsx` | 容器加 `role="status" aria-busy="true" aria-label`（i18n） | 加载期读屏可感知 | `messages/*.json` |
| 4 | `src/app/(dashboard)/codesets/[id]/_components/CodesetDetailLoadingShell.tsx` | 脉冲动画统一 `motion-safe:animate-pulse`（reduced-motion 下静止） | reduced-motion 合规 | 无 |
| 5 | `src/__tests__/codeset-detail-loading.test.tsx`（新建） | 骨架结构断言：三栏存在（lg 类）、`role="status"`、route loading 与客户端加载分支渲染同一组件、testid 不变 | 骨架防漂移 | vitest（既有体系） |

### 可量测验收标准

1. 导航到 `/codesets/[id]`：骨架为三栏结构（lg 断点），与成品 `ProfileCardReader` 栅格位置一致（CLS 目测/DevTools Layout Shift 无大跳变）。
2. 加载完成只经历一次 loading→成品过渡（无双层异形闪烁）。
3. 读屏：加载期播报"正在加载项目"（`role="status"` + `aria-busy`）。
4. `prefers-reduced-motion` 下脉冲静止。
5. 移动 375：单列骨架不溢出、无 260/320 轨挤压。
6. `data-testid="codeset-detail-loading"` 保持（既有选择器兼容）；Console 无异常。

### 优先级、工作量、风险、回滚与顺序

- 优先级：P1（CLS 与双层异形是每进一次详情页都可见的硬伤）。
- 工作量：XS—S（0.5 天）。
- 风险：骨架结构调整不影响数据流；P07 #2 的页面内骨架删除需保留"项目 not-found"分支的错误框（不动）。
- 回滚：两文件还原。顺序：#3/#4（a11y 小步）→#1→#2→#5。

## D5 — Graph loading

### 触发路径、边界与源码证据

`/codesets/[id]/graph` 的加载链实际是**三层**：(1) route `loading.tsx`（本表面，导航挂起期）；(2) `GraphPage` 的 `GraphPageLoading`（dispatcher 内居中小 spinner，`graph/page.tsx:44—50`，`ssr:false` 动态视图 chunk 下载期）；(3) 各视图内部 loading（Explorer 左轨 `RailSkeleton`、MapLibre 的 Overlay spinner、Cards 的暗金 `CardsShellMessage`）。证据：`graph/loading.tsx`（24 行，`data-testid="codeset-graph-loading"`）：工具条 + `grid-cols-[280px_1fr]` 左轨 + 画布占位。对读 P10 成品：Explorer 视图（260px 左轨 + 画布 + xl 320px 右栏）与骨架近似，但 map/cards 视图结构完全不同。

### 值得保留的资产

- 骨架形似 Explorer 视图（工具条 + 左轨 + 画布），是"按主视图预览"的正确直觉；`data-testid` 在。

### UI/UX/状态诚实问题

- **三层 loading 闪烁**：route 骨架 → 居中小 spinner（`GraphPageLoading`）→ 视图内骨架/Overlay——用户看到三种互不连续的加载形，切换 view（graph/map/cards）时还会再触发 (2)(3) 层。
- **骨架只像 Explorer**：默认 `view=graph` 时成立；`?view=map`（Overlay spinner on slate-50）与 `?view=cards`（暗金全屏壳）与骨架完全无关——深链用户看到的是"错误的预览"。
- **`<md` 固定双栏挤压**：`grid-cols-[280px_1fr]` 无断点降级——375px 下左轨占 75% 屏宽。
- 同 D4：无 `role="status"`/`aria-busy`/reduced-motion 处理。

### 升级蓝图

定所有权：**route `loading.tsx` 只做"壳级占位"**（工具条 + 全宽画布占位，不猜视图结构）；**`GraphPageLoading` 复用同一组件**（消灭第二层差异）；视图内部 loading 各归各（Explorer 左轨骨架、Map Overlay、Cards 亮色壳——cards 暗壳问题已在 P10 #4 立项）。<md：工具条 + 单列画布占位（不出现 280px 轨）。

### 文件级实施表

| # | 目标文件/组件 | 改什么 | 为什么 | 依赖/测试落点 |
|---|---|---|---|---|
| 1 | `src/app/(dashboard)/codesets/[id]/graph/loading.tsx` | 骨架改壳级：工具条 + 全宽画布占位（去掉 280px 左轨假设）；<md 单列 | 不猜视图结构；移动不挤压 | 视觉回归 |
| 2 | `src/app/(dashboard)/codesets/[id]/graph/page.tsx` | `GraphPageLoading` 与 route loading 统一为同一组件（抽到 `graph/_components/GraphLoadingShell.tsx` 共用） | 消灭三层 loading 中的第二层差异 | P10 #7 联动 |
| 3 | `src/app/(dashboard)/codesets/[id]/graph/loading.tsx` | `role="status" aria-busy="true" aria-label` + 动效 `motion-safe:animate-pulse` | a11y 与 reduced-motion 合规 | `messages/*.json` |
| 4 | `src/app/(dashboard)/codesets/[id]/graph/cards/CardsGraphPage.tsx` | cards 状态壳亮色化（P10 #4 的既有立项，此处登记为三层统一的一环） | 三层观感一致（亮） | P10 #4 |
| 5 | `src/__tests__/`（如 `graph-loading.test.tsx`，新建） | 骨架结构断言：无 280px 轨、`role="status"`、testid 不变；`GraphPageLoading` 与 route loading 同源 | 骨架防漂移 | vitest（既有体系） |

### 可量测验收标准

1. 导航到 graph 页：加载链为 壳级骨架 → 视图内 loading（无中间居中小 spinner 的第二次异形）。
2. `?view=map` / `?view=cards` 深链：不再先看到 Explorer 形骨架（壳级占位中性）。
3. 读屏：加载期播报加载状态（`role="status"`）；reduced-motion 下脉冲静止。
4. 移动 375：无 280px 双栏挤压，单列占位不溢出。
5. 切换 graph→map→cards：切换过渡各自只有一种 loading 形（view 内），无双层闪烁。
6. `data-testid="codeset-graph-loading"` 保持；Console 无异常。

### 优先级、工作量、风险、回滚与顺序

- 优先级：P1（三层闪烁与移动挤压是每进图谱页都可见的问题）。
- 工作量：S（0.5 天）。
- 风险：dispatcher `GraphPageLoading` 合并时注意 `ssr:false` chunk 加载期边界；cards 亮色壳归 P10 #4 波次，不在本表面强行内联。
- 回滚：两文件还原。顺序：#3→#1→#2→#5；#4 随 P10 #4。

---

## 5.5 兼容导航规则与外部重写表面（E1—E11）

冻结编号逐条评审。执行顺序以 Next.js 14 官方约定为准（middleware 文档）：

`headers → redirects → middleware → beforeFiles rewrites → filesystem routes → afterFiles rewrites → dynamic routes → fallback rewrites`

当前 `next.config.js` 的 `rewrites()` 返回**数组**，故 E9/E10 属于 `afterFiles` 重写（在 filesystem routes 之后执行，不匹配页面时才代理）。E2—E8 的 config redirects 在 middleware 之前执行——这些请求根本到不了模块门；E11 模块门在 middleware 层、位于路由解析之前。

### E1 `skipTrailingSlashRedirect: true`

- 来源/目标：`next.config.js:26`；类型：全局行为开关（非规则）。
- 用户可见行为：`/codesets/` 不再 308 → `/codesets`，两种写法都被直接服务（内容相同）。
- 当前健康度：健康（有意为之，避免无谓跳转）。
- 建议：保持。登记副作用——同一内容的两个 URL 并存（SEO/埋点口径需注意，本产品为应用内页面，影响可忽略）。
- 验收：访问 `/codesets` 与 `/codesets/` 均直接 200（无 308）。

### E2 `/workbench/:path* → /studio`

- 来源/目标：`next.config.js redirects()`，`permanent: true`（308）。
- 用户可见行为：旧 workbench 深路径（如 `/workbench/files`）308 到 `/studio`（注意：**目标丢弃 `:path*`**——`destination: '/studio'` 不带路径通配，深链路径信息丢失）。
- 当前健康度：基本健康，但深路径降级为根路径。
- 建议：保持 308；接受深链降级（/studio 是单壳应用，旧子路径无对应物）。不新增映射表（旧 workbench 子路径语义已不存在）。
- 验收：`/workbench`、`/workbench/anything` 均 308 → `/studio`；目标渲染 Studio。

### E3 `/workbench → /studio`

- 与 E2 同族（根路径精确规则，防止 `:path*` 不匹配空路径）。健康，随 E2 一并验收。

### E4 `/projects/:path* → /codesets/:path*`

- 来源/目标：`next.config.js redirects()`，308，**带路径通配**（深链保留：`/projects/abc/files` → `/codesets/abc/files`）。
- 当前健康度：健康（旧 projects 命名空间到 codesets 的完整迁移）。
- 建议：保持。
- 验收：`/projects/abc/graph?view=map` → `/codesets/abc/graph?view=map`（query 与深路径保留）。

### E5 `/projects → /codesets`

- 与 E4 同族（根路径精确规则）。健康，随 E4 一并验收。

### E6 `/templates → /doc-templates`（死目标，根治定案）

- 现状：**目标路由不存在**（全仓 `doc-templates` 零命中），旧书签/旧文档里的 `/templates` 经 308 落到 D1 全局 404。
- 根治定案（单选，非多选）：**改目标为 `/diagram-sets`**。证据：`src/modules/diagram-sets/pages/detail-page.tsx` 文件头注释——"templates → diagram-sets 融合 M4（task 202605182307）：取代旧图模板详情页的全部能力"，即 `/templates` 的语义继承者就是 diagram-sets；旧书签语义（"我收藏的图模板"）在 /diagram-sets 完整成立。
- 为何不是删除 redirect：删除后 `/templates` 直接 404，旧书签语义彻底死亡；改目标则旧书签落到正确继承者。
- 为何不是新建 `/doc-templates` 页：没有该页面形态的产品需求与数据模型，新建是凭空造页（且 doc-templates 命名暗示"文档模板"，与 templates 历史语义"图模板"不符）。
- 建议：`/templates → /diagram-sets`、`/templates/:path* → /diagram-sets/:path*`（308，带通配，深链保留）。
- 验收：`/templates` 308 → `/diagram-sets`（非 404）；深链用例必须使用一个已知存在的 diagram-set id（迁移 fixture，如测试种子中的内置图集 id），断言 `/templates/<该 id>` 308 → `/diagram-sets/<该 id>` 且目标页渲染该图集详情——不以任意 id + EmptyState 充当语义保留证据。

### E7 `/templates/:path* → /doc-templates/:path*`（死目标，同 E6 根治）

- 与 E6 同案改目标为 `/diagram-sets/:path*`（带通配）。深链验收要求：迁移 fixture 中存在的真实图集 id 能直达详情；不存在的 id 落到 P14 的"未找到"EmptyState（已评）——两种情况分别断言，不用 EmptyState 冒充语义保留。

### E8 `/observability → /tasks`

- 来源/目标：`next.config.js redirects()`，308。健康（旧 observability 页已并入 tasks 监控台）。
- 建议：保持。
- 验收：`/observability` 308 → `/tasks` 且监控总览渲染。

### E9 `/draw → ${DRAWIO_UPSTREAM}/draw`（外部 rewrite）

- 来源/目标：`next.config.js rewrites()`，`upstream = process.env.DRAWIO_UPSTREAM || 'http://drawio:8080'`。
- 用户可见行为：**内部代理**——地址栏保持 `/draw`，内容由 drawio 上游服务返回（不是浏览器 redirect）。`middleware.ts` 的 matcher 不排除 `/draw`，但 rewrite 在 middleware 之后生效，模块门对 `/draw` 无 owner（`getModuleForPath` 无匹配 → 放行）。
- 当前健康度：机制正确；**上游不可达时呈现网关 5xx 或超时（取决于具体失败形态），无品牌内错误页**。
- 建议：保持 rewrite；在部署侧保证 `DRAWIO_UPSTREAM` 健康检查（前端无法替 drawio 的错误页负责；这是部署/后端议题，登记不实施）。
- 验收：上游可用时 `/draw` 渲染 drawio 界面且地址栏不变；上游不可达时呈现网关 5xx 或超时（取决于具体失败形态），且不是白屏 redirect 循环。

### E10 `/draw/:path* → ${DRAWIO_UPSTREAM}/draw/:path*`

- 与 E9 同族（深路径代理，如 drawio 的静态资源）。健康，随 E9 一并验收。

### E11 middleware 模块门内部 rewrite → `/module-disabled?module=<id>&from=<path>`

- 来源/目标：`src/middleware.ts:55—72`；类型：**内部 rewrite（地址栏保持原路径）**，非 redirect。
- 执行语义：`isModulePathEnabled`（`registry.ts:55—59`）——路径无模块归属 → 放行；有归属且被禁用 → rewrite 到 P18 页，附 `module`（归属模块 id）与 `from`（原路径）。`routeMatches` 为精确或前缀（`path` 或 `path/`，`registry.ts:31—34`），`/skills`、`/tack/*` 等 manifest routes 均按此匹配。
- 当前健康度：健康且语义正确（不计入页面数、不破坏原路径/归属语义）；`from` 参数已由 P18 #2 经 `safeRedirect` 归一化防注入。
- 建议：保持；P18 页的 from 消费与 CTA 修正已立项。
- 验收（拆两个独立测试）：(1) 禁用 market 后访问 `/market?tab=x` → middleware rewrite 到 `/module-disabled`，地址栏保持 `/market`，页面显示 `module=market` 且 query 的 `from=/market` 被安全覆盖；(2) 直接访问 `/module-disabled?from=https://evil.example` → P18 的 `safeRedirect` 归一化，页面显示/使用 `/codesets`，恶意原文不进入链接。启用态同 URL 正常渲染。

### E 验收矩阵（11/11）

| # | 用例 | 期望 |
|---|---|---|
| E1 | `/codesets/` | 直接 200，无 308 |
| E2 | `/workbench/files` | 308 → `/studio` |
| E3 | `/workbench` | 308 → `/studio` |
| E4 | `/projects/abc/graph?view=map` | 308 → `/codesets/abc/graph?view=map`（query 保留） |
| E5 | `/projects` | 308 → `/codesets` |
| E6 | `/templates` | 308 → `/diagram-sets`（根治后；非 404） |
| E7 | `/templates/<已知存在图集 id>` | 308 → `/diagram-sets/<同 id>` 且渲染详情；不存在 id → EmptyState |
| E8 | `/observability` | 308 → `/tasks` |
| E9 | `/draw`（上游可用） | 渲染 drawio，地址栏不变；上游不可达 → 网关 5xx 或超时（按具体失败），非 redirect 循环 |
| E10 | `/draw/assets/x.js` | 代理上游资源成功 |
| E11a | 禁用 market 后 `/market?tab=x` | rewrite 到 P18（地址栏不变，`module=market`，`from=/market` 安全覆盖） |
| E11b | `/module-disabled?from=https://evil.example` | `safeRedirect` 回落 `/codesets`，恶意值不入链 |

---

## 6. 跨页面根本解、设计 token/共享组件策略、实施路线、依赖/风险/回滚/验证矩阵

### 6.1 共性发现（41 页 + 5 特殊表面）

按出现频次排序的同族问题（每族附代表页面）：

1. **错误/加载状态不透明**（最普遍）：查询失败被渲染成空态或默认值（P29/P31/P33/P34、P36 的 fail-soft、P41 的 `error && data` 整页错误、P32 的后端静默缺失）；部分来源失败不可见（P36/P38）；陈旧数据无标记（P37/P41）；三层异形 loading（D5）与 CLS 骨架（D4）。
2. **危险操作确认语言不统一**：无确认（P04 logoutAll、P08 revision、P11 cancel）、原生 `window.confirm`（P39、P13 抽屉）、行内两段确认（P31 正确样本、studio FileTree 正确样本）、radix dialog（P20 EditGate、NewCodesetDialog）——需要一个 canonical `ConfirmDialog`。
3. **手写控件游离在 token 外**：手写按钮串（P04/P29）、全局类 `.form-input`/`.btn-primary`/`.cs-select`/`.btn`（`src/app/globals.css:475—533`，P02/P03/P05/P21-23）、手写搜索框（P05/P21/P29/P31/P33/P34/P36—P41）。
4. **facet/选中态语义缺失**：`Pill` 无 `aria-pressed`（P31—P34 四页）；模式切换裸按钮（P16 ViewModeSwitch、P27 CanvasPane 模式组）；折叠轨缺 `aria-expanded/aria-controls`（P07/P16/studio）。
5. **深链与交接脆弱**：`?status=` 断链（P38）、`?mode=` 单真源缺失（P33）、`?assets=`/`?ids=` 的 URL 物理上限（P24/P25）、`/templates*` 死目标（E6/E7）。
6. **i18n 债务集中**：P10 map 全文件 hardcoded 中文、Explorer 面板混入、折叠轨/P13/P14/P34 等内联 `zh ? … : …` 三元、`paradigms.moduleLabel` 在 4 语言缺失（P18 #7）、P18 notice 内联三元。
7. **移动端结构性缺席**：P09/P12/P27 的桌面工作台三栏（树/画布/AI）、P10 三视图、P14 双栏编辑器——都需要抽屉/单栏模式。
8. **暗面未 token 化**：代码块 `slate-950`（P08/P11）、编辑器 `#1e1e2e`（P14）、cards `dark-gold` 状态壳（P10）——三种暗面三种来历。

### 6.2 Token 与模式迁移表（当前值 → 目标语义 → canonical owner → 迁移策略 → 回归面）

| 族 | 当前值（代表位置） | 目标语义 | canonical owner/文件 | 迁移策略 | 回归面 |
|---|---|---|---|---|---|
| 灰阶 | `gray-*`（全站）/`neutral-*`（P08/P11/P19）/`slate-*`（P08/P10 map） | 单一中性灰阶，经 shadcn token（`muted/border/foreground`）引用 | `tailwind.config.js` colors + `src/app/globals.css` 变量层 | 先统一新组件用 token，旧页面按波次批量替换类名；禁止新增第三系 | P08/P10/P11/P19 视觉对比 |
| 代码暗面 | `slate-950`（P08/P11 pre）/`#1e1e2e`（P14 textarea） | `--code-bg`/`--code-fg` 单一暗面 token（亮页内的文档式暗代码面） | `globals.css` 变量 + `hf/CodeBlock`（新建） | P08 #4 建 CodeBlock 后各点替换 | P08/P11/P14 视觉对比 |
| 圆角/阴影 | `rounded-xl/2xl` + `ring-1 ring-gray-200/80` + `shadow-[0_1px_2px_rgb(16,24,40,0.04)]`（卡片族，正确样板在 P04/P19/P20） | 定为 canonical 卡片解剖 | `hf/Card`（ui/card 已有）+ 文档化类组合 | 不新造组件，把该组合写进 ui/card 默认样式 | 全站卡片 |
| 间距/宽度 | 魔法值（P01 `text-[54px]` 等、`calc(100vh-7rem)`） | Tailwind 比例尺 + `--topbar-h` CSS 变量 | `globals.css` 变量 + P01 `home/shared.tsx` tokens | P01 先行（T8），`--topbar-h` 随 T3 壳治理 | P01/P05/P13/P15/P21-23 |
| 断点 | 任意值 `max-[1120px]`（P01）vs 标准 `sm/md/lg/xl`（应用内） | 标准断点；应用内新增不得用任意值 | Tailwind 默认 | P01 迁移时统一 | [P01](#p01--) |
| 动效 | `animate-pulse` 无 reduced-motion（D4/D5）、P01 无限动画、P07/P10 平滑滚动 | `motion-safe` 默认 + `useReducedMotion` 工具（`src/lib/use-reduced-motion.ts`，新建） | 共享 hook + Tailwind `motion-safe:` 变体 | T2 随 D 系修复先行 | 全站 |
| 状态色 | 状态点+文本双编码（P36—P41 健康样板） | 禁止纯颜色编码；色+文本/图标双编码为强制 | 约定 + axe 检查 | 随各页修复 | P04/P29/P34/P41 |
| focus | `focus:shadow-xl`（搜索框族）vs `focus-visible:ring-2`（ui/ 系） | `focus-visible:ring-2 ring-ring/50` 统一 | `ui/Button/Input` + 全局类收编 | 全局类 `.form-input` 视觉并进 token（P02 #4） | P02/P03/P05/P21-23 |

### 6.3 共享组件收敛表（唯一 canonical，禁止近似件）

| 共享件 | 候选重复实现（位置） | canonical 组件与文件 | props/状态契约 | 受影响 P/D | 迁移顺序 |
|---|---|---|---|---|---|
| ConfirmDialog | 无确认（P04/P08/P11）、`window.confirm`（P39/P13 抽屉）、行内两段（P31/FileTree） | `src/components/hf/ConfirmDialog.tsx`（新建，基于既有 `ui/dialog.tsx` radix） | `open/title/description/confirmLabel/danger/onConfirm/onCancel/pending` | P04/P08/P11/P13/P20/P39/P40 | T1 新建 → P04 首用 → 各页迁 |
| ErrorState（带重试） | 红字一行（P05/P20 backlinks）、各自手写（P13）、假象空态（P29/P31/P33/P34/P32） | `src/components/hf/ErrorState.tsx`（新建固定共享件） | `title/description/error/onRetry/variant('page'\|'inline')` | P05/P08/P13/P20/P29/P31/P32/P33/P34/D3 | T1 新建 → P05 首用 → 各页迁 |
| SelectionActionBar | 三处 inline 复制（P05/P13/P15 圈选浮动条） | `src/components/hf/SelectionActionBar.tsx`（新建） | `count/primaryAction/onClear` | P05/P13/P15/P19/P21-23 | T8 |
| SearchInput | 手写搜索框（P05/P21/P29/P31/P33/P34/P36—P41） | `src/components/hf/SearchInput.tsx`（新建） | `value/onChange/placeholder/aria-label` | P05/P19/P21-23/P29/P31/P33/P34 | T8 |
| AuthCard | login/register 两页同构卡片 | `src/components/auth/AuthCard.tsx`（新建） | `title/subtitle/error/footer/children` | P02/P03 | T8 |
| CodeBlock | `bg-slate-950` pre（P08/P11）、`#1e1e2e` textarea（P14） | `src/components/hf/CodeBlock.tsx`（新建，含 `--code-bg` token） | `content/language/maxHeight/ariaLabel` | P08/P11/P14 | T7 |
| PaneRailChrome | 折叠轨三处同构（P07 ProfilePaneChrome、P16 document-reader-panes、studio 折叠轨） | `src/components/hf/PaneRailChrome.tsx`（新建固定共享件，三处迁移） | `side/title/expanded/onToggle/aria-controls` | P07/P16/P27 | T7 |
| ErrorBoundary | P10 已有（`components/common/ErrorBoundary`） | 保持现状并推广到 P27 视图级 | `labels/testId/resetKeys` | P10/P27 | T7 |
| status-strip/viz | `viz/StatusStrip/Donut/BarRow` | 保持现状（Donut aria-label 按 P28 #6 修） | — | P28/P36/P37/P39/P41 | T1（Donut 修复） |
| Pill | `tack/Pill.tsx` 缺 `aria-pressed` | 同文件修复（不新建） | `active/count/dot/onClick` + `aria-pressed` | P31/P32/P33/P34 | T1 |

### 6.4 领域专项结论

**IA/导航**：模块边界与镜像信息架构（实例 ⇄ 范式）健康，不做结构调整。redirect 家族最终形态：服务端 `redirect()`（P06/P26/P35-after）保留 307 语义；config 308（E2—E8）承担命名空间迁移；E11 内部 rewrite 保持地址栏。E6/E7 改目标 `/diagram-sets`（证据：P14 文件头 M4 注释）。

**FilterRail/Toolbar**：`hf/FilterRail` 是 canonical（`FilterRailItem.icon` 已支持）；toolbar 控件三轨（手写 input/`.cs-select`/`.btn`）随 SearchInput 与全局类 token 化收编；粘性高度 `calc(100vh-7rem)` 改 `--topbar-h` 变量。

**表单/危险操作**：确认语言统一为 `ConfirmDialog`（dialog）与行内两段（高密度列表，P31 样板）两档；即时 mutation（P30 RouteRow、P39 trigger）按行级 pending（`mutation.variables` 归属）；form 错误必须 `role="alert"`（P39 CreateForm、P05 NewCodesetDialog、P02/P03）。

**卡片/数据表/虚拟化**：列表 >100 行启用 `react-virtuoso`（已在依赖，P38 定案）；`AssetCard`/`CodesetCard` 保持台账密度；瀑布流保留但补列表视图（P13）。

**loading/error/empty/partial/stale**：五态契约——loading 用与成品同构的骨架（D4/D5 为修复样板）；error 用 `hf/ErrorState`（带重试）；empty 区分"真空/筛选无结果"；partial（P36 `unavailableSources`/`staleSources` 模式）与 stale（`error && data` 陈旧条）为监控页标准语义；`data.generated_at`/`dataUpdatedAt` 时间戳按页固定单一来源。

**响应式**：三档定案——`<md` 抽屉/单列/信息卡；`md—lg` 普通内容在可用宽度压缩为两栏、表格与宽数据内容在容器内水平滚动（不做"滚动或压缩"的页面级摇摆）；`lg+` 完整密度；工作台三栏（P09/P12/P27）用底部 tab + 抽屉。

**a11y**：五项基线——(1) 选中态必有 `aria-pressed/aria-selected`（Pill/mode tabs/ViewModeSwitch）；(2) disclosure 必有 `aria-expanded`/`aria-controls`（折叠轨/详情/摘要）；(3) 错误必 `role="alert"` + 一次性 focus；(4) canvas 类声明键盘等价路径（P10）；(5) reduced-motion 全覆盖（`useReducedMotion` + `motion-safe`）。

**i18n**：原则——禁止新增内联 `zh ? … : …` 三元（既有随波次迁 key）；P10 map 全文件 i18n 化是最大单笔债务；`paradigms.moduleLabel` 补 4 语言（P18 #7）；P18 notice 迁 `moduleDisabled.*`；cards 已是全局桥（无迁移）。

**感知性能**：React Query 缓存纪律（staleTime 60s 全局）+ `placeholderData` 仅用于同 id 场景（禁跨 id 占位，P40 教训）；轮询预算写死在 hook 注释（observability 桶 0.2/s、active-sessions 3s 独立桶）——任何轮询加速提议必须先算桶预算；图片 `loading="lazy" decoding="async"`（P17 样板）。

**观测/console 门禁**：错误上报通道 v1 不引入 SDK（保持 `console.error` + digest 可报障），post-v1 建设上报通道另立产品任务；e2e console 断言纳入各波次验收（无 hydration 错误、无未捕获异常、无 React key warning）。

### 6.5 实施路线（tracer-bullet 垂直切片，P0 → P1 → P2）

每片端到端：共享根修 → 页面切片 → 验证。波次内切片可并行，波次间按依赖排序。

**T1（P0）状态诚实与危险操作根修包** — 用户价值：不再把后端故障看成空页面，不再一键误删。
- 共享根修：新建 `hf/ErrorState.tsx`、`hf/ConfirmDialog.tsx`、`src/lib/use-reduced-motion.ts`；修 `tack/Pill.tsx`（`aria-pressed`）；修 `viz/Donut.tsx`（aria-label 汇总）。
- 页面切片：P04 #1/#2（ui/Button 收编 + logoutAll 确认）、P29 #1/#2（错误块+行级 pending）、P31 #1/#8、P33 #1、P34 #1、P36 #1/#7（errorsBySource + 刷新契约）、P37 #4（陈旧保留）、P38 #6（部分失败）、P39 #1/#2（ConfirmDialog + 四 mutation 反馈）、P40 #2（分区 retry）、P41 #1（陈旧条）、P08 #2、P11 #2、P13 #2、P20 #3。
- 精确文件：`src/components/hf/{ErrorState,ConfirmDialog}.tsx`、`src/components/tack/Pill.tsx`、`src/components/viz/Donut.tsx`、`src/lib/use-reduced-motion.ts`、`src/lib/tasks/useUnifiedTasks.ts` 及以上各 page.tsx。
- 依赖：仅前端（ui/dialog 既有）。工作量：3—4 天。风险：各页错误路径行为变化（向更可见），无功能删除。回滚：按文件还原。
- 测试：`src/__tests__/hf/error-state.test.tsx`、`hf/confirm-dialog.test.tsx`、`tack/pill.test.tsx`、`lib/use-unified-tasks.test.ts`、P29/P31/P33/P34/P36/P37/P39/P40 各 page 测试（已在各页实施表定名）。
- 用户路径验收：断网/500 注入下——P29 hooks 显示错误块可重试；P36 五源任一失败显示点名细条且旧数据保留；P04 logoutAll 必过确认 dialog；P39 删除走 dialog 不再原生 confirm。

**T2（P0）安全与兼容导航包** — 用户价值：权限不越界、旧书签不死、404 有出路。
- 共享根修：`safeRedirect` 复用（P18 #2 已定案）；`next.config.js` E6/E7 改目标 `/diagram-sets`。
- 页面切片：P30 #8（403 诚实化 + 分阶段能力切换，零功能损失）、P18 全项（from 归一化/CTA/i18n/e2e）、D1 全项、D2 全项、D3 全项、P26/P35 redirect 契约测试（`e2e/nav-alignment.spec.ts` 增补断言）、E1—E11 验收矩阵执行。
- 精确文件：`src/app/(dashboard)/tack/llm/page.tsx`、`src/platform/modules/disabled-module-notice.tsx`、`src/app/(dashboard)/module-disabled/page.tsx`、`src/app/not-found.tsx`、`src/app/global-error.tsx`、`src/app/(dashboard)/error.tsx`、`next.config.js`、`e2e/nav-alignment.spec.ts`、`e2e/module-disabled.spec.ts`（新建）。
- 依赖：P30 阶段 1（403 诚实化）与 canonical url 前端保护不阻塞；B1（capability 字段）阻塞 P30 阶段 3。工作量：2—3 天。风险：E6/E7 目标变更影响旧 /templates 书签（语义继承者已定案）；P30 阶段 1 保持现有控件可见可用（仅 403 后锁定），阶段 3 的 unknown/旧后端路径保留服务端授权行为，不发生管理员写入被误隐藏。回滚：config 与页面分别还原。
- 测试：`src/__tests__/app-not-found.test.tsx`、`app-global-error.test.tsx`、`dashboard-error-boundary.test.tsx`、`module-disabled.spec.ts`（隔离端口 3108/3109 双态，P18 #6 已定案）、nav-alignment 增项。
- 用户路径验收：`/templates` 落到 /diagram-sets；P30 阶段 1 现有控件保留、真实 403 后对应区锁定，阶段 3 capability=false 才预先只读、unknown/旧后端保留服务端授权行为；恶意 `?from=` 被归一化；D1 主 CTA 到 /codesets。

**T3（P1）加载壳同构包** — 用户价值：进任何页面只见一种骨架。
- 共享根修：骨架规范（同构 + `role="status"` + `aria-busy` + reduced-motion）。
- 页面切片：D4 全项、D5 全项、P07 #2（页面内骨架合一）、P09 #1（树/内容骨架）、P10 #7（视图切换骨架）。
- 精确文件：D4/D5 两个 loading.tsx、`codesets/[id]/page.tsx`、`graph/page.tsx`、`files/_components/FileBrowserViewport.tsx`。
- 依赖：无。工作量：1.5—2 天。风险：testid 保持兼容。回滚：逐文件还原。
- 测试：`src/__tests__/codeset-detail-loading.test.tsx`、`graph-loading.test.tsx`。
- 用户路径验收：进 `/codesets/[id]` 与 graph 页各经历一次同构加载；reduced-motion 下静止；375px 无 280px 轨。

**T4（P1）深链与选择交接包** — 用户价值：链接可分享、圈选不丢、跨页承诺兑现。
- 共享根修：新建 `src/modules/paradigms/selection-handoff.ts`、`map-with-concurrency.ts`；`paradigms.ts` API 增加 `{signal}`。
- 页面切片：P24 全项、P25 全项、P33 #2（mode 单一真源）、P38 #1/#4（status 深链 + URL 全周期 guarded equality）、P15 #3（预览入 URL）。
- 依赖：后端请求（selection token、paradigms q+分页）不阻塞 v1。工作量：2.5—3 天。风险：URL 兼容（旧 `?assets=`/`?ids=` 保持可读）。回滚：helper 与页面分别还原。
- 测试：`src/__tests__/paradigms/selection-handoff.test.ts`、`map-with-concurrency.test.ts`、`draft-canvas-cancel.test.tsx`、`fusion-canvas-cancel.test.tsx`、`tack/skills-page.test.tsx`、`tasks/all-page.test.tsx`。
- 用户路径验收：P05 圈选 30 项进 draft 零丢失且刷新可恢复；`/tasks/all?status=stalled` 落地即 stalled 过滤；`/tack/skills?mode=strategy` 与 P35 链路保持。

**T5（P1）Studio 与 Space 波次（ST 门禁）** — 用户价值：创作主入口移动可用、状态可见、能力边界诚实。
- 共享根修：`PaneRailChrome`（P07/P16/studio 折叠轨统一）、`hf/CodeBlock`（后续 T7 复用）。
- 页面切片：P27 全部 13 项（移动策略/栏宽/折叠轨/空态/深链 toast/树 a11y/帮助层/aiBusy 反馈/vision 门控/scope 提示/上传定案/测试/模式 tab 语义）、P12 #1/#2/#3/#5/#6（只读横幅/Lexicon/浮层/FileTree 确认语言/移动抽屉）、P07 #5（移动 disclosure）。
- 依赖：无后端新增（`SpaceStudioStore.uploadFile` 既有）。工作量：3—4 天。风险：**写路径安全闸门（loadFailed/D-3/D-7）禁改区**；ST 门禁强制——`npm run test:st:smoke`（fail-closed）+ 交付前 `npm run test:st` 全量（实施阶段执行，本评审不运行）。
- 测试：`src/__tests__/studio/canvas-pane-mode-tabs.test.tsx`、`studio-shell-responsive.test.tsx`、`shell-upload-gating.test.tsx`；ST smoke/full。
- 用户路径验收：375px 单栏 tab 切换；codeset scope 可上传、personal scope 见 disabled 说明；P12 Space 行为回归绿。

**T6（P1）Tack 台账完成面包** — 用户价值：配置台账可信、可操作、权限明确。
- 页面切片：P28 #1/#2/#3/#4/#5/#6、P29 #3—#6、P30 #1—#7/#9—#11、P31 #2—#7、P32 全项、P33 #3—#6、P34 #2—#6、P35 #1。
- 依赖：P30 #8 的阶段 1（403 诚实化）无后端依赖、阶段 3 由 B1（后端 capability 字段）阻塞；P32 #7 云端持久化为后端独立排期。工作量：3—4 天。
- 测试：`tack/memory-page.test.tsx`、`tack/models-page.test.tsx`、`tack/skills-page.test.tsx`、`tack/tools-page.test.tsx`。
- 用户路径验收：P30 表单错误分区可见、编辑不被 refetch 清空；P32 蓝图导入导出闭环；P35 服务端 307 落地 strategy。

**T7（P1）图谱与代码工作区包** — 用户价值：图谱三视图可用、可读、可恢复。
- 共享根修：`hf/CodeBlock`（`--code-bg`）、`PaneRailChrome`（T5 共建）。
- 页面切片：P10 #1—#9（工具条重组/i18n/暗壳/浮层秩序/骨架/cards 优化/引导/reduced-motion）、P07 #1/#3/#4/#6/#7/#8、P09 #2—#8、P08 #1/#3—#8、P11 #1/#3—#7、P14 #1—#5/#7。
- 依赖：`api.graph.rebuildLayout` 既有（P10 #3 empty 态按钮闭环，无后端新增）。工作量：4—5 天。风险：三视图各自为生态，逐视图验证；`fetchMapGeoJSON` 包装不改数据契约。回滚：按视图还原。
- 测试：`graph-loading.test.tsx`（T3 共建）、P08/P11/P14 页面测试、map i18n grep 断言（无 hardcoded 中文残留）。
- 用户路径验收：map empty 态可一键重建；cards 加载不再黑闪；P11 关联产物全量一致。

**T8（P2）门面与列表体验包** — 用户价值：首页合规、认证可及、列表控件一致。
- 共享根修：`AuthCard`、`SearchInput`、`SelectionActionBar`、`homeTokens`（P01 shared.tsx）。
- 页面切片：P01 全项、P02 全项、P03 全项、P04 #3—#7、P05 全项、P06/P26（验收联动）、P13 #1/#3—#7、P15 #1/#2/#4/#5/#6/#7、P17 全项、P19 全项、P21—P23 全项。
- 依赖：无。工作量：3—4 天。风险：首页像素级视觉回归（截图对比）；列表页筛选语义不动。
- 测试：`nav-alignment.spec.ts` 更新、P02/P03 表单 a11y 断言、P05 错误块断言。
- 用户路径验收：reduced-motion 下首页静止；登录错误可播报；圈选三页同一 SelectionActionBar。

**T9（P2）阅读与监控打磨包** — 用户价值：长读舒适、监控可信到细节。
- 页面切片：P16 全项、P20 #1/#2/#4/#5/#6、P36 #2—#6、P37 #1—#3/#5—#8、P38 #2/#3/#5、P39 #3—#7、P40 #1/#3—#7、P41 #2—#7。
- 依赖：P40 #6 的 session 深链 v2（后端端点）为后端独立排期，v1（P37 定位）不阻塞。工作量：2.5—3 天。
- 测试：`tasks/overview-page.test.tsx`、`agent-page.test.tsx`、`all-page.test.tsx`、`routines-page.test.tsx`、`status-strip.test.tsx`、`routine-detail-page.test.tsx`、`services-states.test.tsx` + 扩展 `services-i18n.test.tsx`。
- 用户路径验收：P40 长耗时按 h/m 显示；P41 canonical url 优先且非法 scheme 拒绝渲染；P16 标题可发现可编辑。

### 6.6 全覆盖映射（P/D/E → 切片；每项 ≥1）

| 项 | 切片 | 项 | 切片 | 项 | 切片 |
|---|---|---|---|---|---|
| [P01](#p01--) | T8 | P15 | T4/T8 | P29 | T1/T6 |
| [P02](#p02--login) | T8 | P16 | T9 | P30 | T2/T6 |
| [P03](#p03--register) | T8 | P17 | T8 | P31 | T1/T6 |
| [P04](#p04--account) | T1/T8 | P18 | T2 | P32 | T6 |
| [P05](#p05--codesets) | T8 | P19 | T8 | P33 | T4/T6 |
| [P06](#p06--codesetsnew) | T8 | P20 | T9 | P34 | T6 |
| [P07](#p07--codesetsid) | T3/T7 | P21 | T8 | P35 | T2 |
| [P08](#p08--codesetsidartifactsartifactid) | T1/T7 | P22 | T8 | P36 | T1/T9 |
| [P09](#p09--codesetsidfiles) | T3/T7 | P23 | T8 | P37 | T1/T9 |
| [P10](#p10--codesetsidgraph) | T3/T7 | P24 | T4 | P38 | T4/T9 |
| [P11](#p11--codesetsidrunsrunid) | T1/T7 | P25 | T4 | P39 | T1/T9 |
| [P12](#p12--codesetsidspace) | T5 | P26 | T2 | P40 | T9 |
| [P13](#p13--diagram-sets) | T8 | P27 | T5 | P41 | T1/T9 |
| [P14](#p14--diagram-setsid) | T7 | P28 | T6 | — | — |
| [D1](#d1--全局-404) | T2 | D2 | T2 | D3 | T2 |
| [D4](#d4--codeset-详情-loading) | T3 | D5 | T3 | — | — |
| E1 | T2（验收矩阵执行） | E2 | T2（验收矩阵执行） | E3 | T2（验收矩阵执行） |
| E4 | T2（验收矩阵执行） | E5 | T2（验收矩阵执行） | E6 | T2（改目标根治） |
| E7 | T2（改目标根治） | E8 | T2（验收矩阵执行） | E9 | T2（验收矩阵执行） |
| E10 | T2（验收矩阵执行） | E11 | T2（验收矩阵执行 + P18 联动） | — | — |

### 6.7 后端请求登记（仅真实缺口，按阶段标注阻塞性）

| # | 能力 | 现状证据 | 建议契约 | 前端 v1 | 阻塞 |
|---|---|---|---|---|---|
| B1 | `can_manage_runtime_config` 随 getConfig 或 /me 下发 | P30 六写端点后端 `requireAdmin`（handler.go R9 注释） | 布尔字段 | 阶段 1：403 诚实化（不阻塞）；阶段 3：true 可编辑/false 只读/未知保持服务端授权行为（阻塞） | 阶段 3 阻塞；阶段 1 否 |
| B2 | 服务/链接 canonical `url` | P41 buildServiceUrl 硬编码 http | `ServiceStatus.url`/`QuickLink.url`（http/https） | scheme 白名单 + 非法拒绝 + HTTP fallback 标注 | 否 |
| B3 | artifacts `generation_run_id` 过滤参数 | P11 客户端翻页过滤 | query 参数 | 翻页拉全后过滤 | 否 |
| B4 | paradigms `q` + 分页 | P19 全量返回 | `GET /paradigms?q=&page=` | 客户端过滤 | 否 |
| B5 | memories `total`/`next_cursor` | P31 limit 300 | 响应含 total/cursor | "已达读取上限"提示 | 否 |
| B6 | selection/draft token（大圈选可分享） | P24/P25 URL 上限 | `POST /paradigms/selections` 返回 token | sessionStorage handoff | 否 |
| B7 | 会话按 id 查询（session 深链 v2） | P40 viewTrace 页面级 | `GET /agent/sessions/{id}` | P37 页内定位 v1 | 否 |
| B8 | hooks 分页参数 | P29 全量返回 | page/page_size | ≤100 普通 map；>100 react-virtuoso | 否 |
| B9 | routines batch summary（每例程最近 N 条） | P39 全局 50 条分摊 | `GET /routines/summary?ids=` | 全局 50 口径提示 | 否 |
| B10 | 按会话吊销 | P04 仅 logoutAll | `DELETE /auth/sessions/{id}` | 无假按钮 | 否 |
| B11 | 忘记密码流 | P02 无入口 | reset 端点 + 邮件 | 不放假链接 | 否 |
| B12 | 模型池/绑定云端持久化 | P32 localStorage | CRUD + 批量迁移（幂等） | 蓝图 + 导入导出 | 否 |
| B13 | 非 owner fork 范式 | P20 无 API | `POST /paradigms/{id}/fork` | 无假按钮 | 否 |

### 6.8 最终验证矩阵（对齐仓库真实脚本）

| 层 | 脚本/方式 | 覆盖 | 何时 |
|---|---|---|---|
| 静态检查 | `npm run check`（= lint + typecheck + test） | 每切片提交前 | 每次提交 |
| 组件/单元测试 | `npx vitest run src/__tests__/<area>`（新增文件按各切片定名） | 共享件 + 页面逻辑 | 每切片 |
| 隔离端口 e2e | `e2e/module-disabled.spec.ts`（3108/3109 双态，P18 #6）；`e2e/not-found.spec.ts`（D1）；其余 spec 走 `E2E_BASE_URL` 指向隔离端口，**不碰 `:3000`** | 导航/模块门/深链/404 | T2/T4 |
| frontend-verify（真实端点） | 项目既有 `puppeteer-core`（`package.json:134`）对真实 deployed endpoint 走用户实际路径：截图、DOM 几何量测、`console error`/`pageerror` 门禁；fixed/悬浮 UI 必须用长滚动页面验证遮挡；不得启动、停止或改动受保护的 `:3000` 服务 | 视觉/布局/悬浮遮挡/console | 每波次收尾与交付前 |
| console/DOM 门禁 | Playwright 断言无 hydration 错误、无 React key warning、无未捕获异常 | 各切片用户路径验收 | 每切片 |
| Studio ST | `npm run test:st:smoke`（门禁 fail-closed）；全量 `npm run test:st` 为独立验收（不属于 gate.sh 默认组成） | T5 全部改动 | T5 实施期与交付前 |
| 全量回归 | `scripts/gate.sh`（= lint + typecheck + OpenAPI drift + test + build + 条件触发 ST smoke） | 推送前 | 每波次收尾 |
