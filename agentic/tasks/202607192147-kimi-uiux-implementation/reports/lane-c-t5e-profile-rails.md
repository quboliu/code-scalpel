# T5-E · Profile Reader 折叠轨与移动端 disclosure 精修（Lane C）

- 任务：`202607192147-kimi-uiux-implementation` / T5-E
- 分支：`feat/202607192147-kimi-uiux-lane-c-t5e-profile-rails`
- 执行：Kimi K3（本报告由 K3 本人实现、自测并撰写）

> 修订 1（Codex 审计后修正）：
> 1. 恢复桌面 source 面板与移动端 source disclosure 的文件计数徽标（`treeData.total_files`，`{count}F`），消除初版丢失 meta 的功能回退；新增 `profileReader.sourceFilesMeta` 六语 key 与对应测试断言。
> 2. 修正本报告 3.3 节的 i18n 表述：收编范围仅限 `ProfileCardReader` 渲染路径；`ProfileReaderStyleMenu.tsx` 属禁改文件、本批未编辑，仍保留其原有 zh/en 硬编码文案。

## 一、实际修改文件列表

| 文件 | 改动 |
|---|---|
| `src/app/(dashboard)/codesets/[id]/_components/ProfileCardReader.tsx` | 桌面左右栏迁移到共享 `PaneRailChrome`；新增 `<lg` 移动端 outline / source files inline disclosure；本组件内文案全部改走 `useI18n().t('profileReader.*')`；源码树 loading/error/empty 三态在桌面面板与移动 disclosure 间共用同一段渲染逻辑；桌面 source 面板与移动端 source disclosure 均恢复 `treeData.total_files` 文件计数徽标（修订 1） |
| `src/app/(dashboard)/codesets/[id]/_components/ProfilePaneChrome.tsx` | `ProfileCollapsedRail` 由手写折叠轨改为 `PaneRailChrome` 的兼容 wrapper（保留旧调用签名，新增可选 `toggleLabel`）；`ProfilePaneHeader` 原样保留（`ProfileSourceRail` 仍在使用，向后兼容） |
| `messages/en.json` / `zh.json` / `zh-TW.json` / `ja.json` / `ko.json` / `ru.json` | 新增顶层 `profileReader` 命名空间，六语各 16 个 key（含修订 1 新增的 `sourceFilesMeta`），结构一致 |
| `e2e/studio-st/COVERAGE.md` | 新增「S 组 · Profile Reader 折叠轨与移动端 disclosure（T5-E）」小节，登记 S-PROFILE-1 ～ S-PROFILE-5，仅登记不新增 spec |
| `src/__tests__/codesets/profile-card-reader-rails.test.tsx`（新增） | 11 条用例：桌面 rail aria 契约与文件计数徽标、messages 文案、移动端 disclosure 显隐与关闭重开、heading jump hash、源码树 loading/error/empty 与计数徽标、六语 key 一致性 |

未修改：`ProfileSourceRail.tsx`、`ProfileSourceTreeNode.tsx`、`ProfileReaderStyleMenu.tsx`、`ProfileDocumentHeader.tsx`、`PaneRailChrome.tsx`（共享件 API 未动，其既有测试原样通过）。

## 二、每个目标的实现说明

### 3.1 桌面左右栏迁移到 PaneRailChrome

- `ProfileCardReader` 不再使用 `ProfileSourceRail` 与手写 `<aside>` / `ProfileCollapsedRail`，左右栏直接渲染共享 `PaneRailChrome`：
  - 左栏 `side="left"`，`aria-controls="profile-outline-panel"`，children 为原 `MarkdownOutline`（同一 `headings` / `activeId` / `scrollToHeading`）。
- 右栏 `side="right"`，`aria-controls="profile-source-panel"`，children 为源码树 `nav`；`nav` 顶部在 `treeData` 就绪时显示文件计数徽标（`{count}F`，等同旧 `ProfilePaneHeader` 的 `meta`），loading/error/empty 行为不变（修订 1）。
- 宽度契约：展开列 260px（左）/ 320px（右）保持不变；折叠列由 44px 调整为 36px，与 `PaneRailChrome` 内置折叠轨 `w-9` 实际宽度对齐（任务允许「可接受接近值」）。
- 折叠态竖排标题、`aria-expanded` / `aria-controls`、折叠时面板 `hidden`（脱离 a11y 树与 tab 序）全部由 `PaneRailChrome` 保证，不再有两套手写 rail 行为。
- `toggleLabel` 按展开态切换：`collapseOutline` / `expandOutline`、`collapseSourceFiles` / `expandSourceFiles`，全部来自 messages。
- 桌面栏经 `className="hidden lg:flex"` 传入，`twMerge` 会把基类 `flex` 正确压掉（已用 node 实测合并结果为 `hidden lg:flex`），移动端不渲染、不占 grid 轨道。

### 3.2 移动端 outline / source inline disclosure

- `<lg` 下在中央列（`ProfileDocumentHeader` 与正文滚动容器之间）渲染两个 inline disclosure，使用 `lg:hidden`，**不是抽屉**。
- 显隐直接由 `outlineOpen` / `sourceOpen` 控制——`ProfileReaderStyleMenu` 的 switch 与 rail toggle、关闭按钮共用同一 state 接线（`onOutlineOpenChange={setOutlineOpen}` / `onSourceOpenChange={setSourceOpen}`），移动端 switch 从此真实生效。测试覆盖如实说明：现有测试钉住的是「关闭按钮关闭 disclosure → 经共享 state（rail toggle `Expand outline`）重新打开」这条状态回路；style menu switch 本身（Radix 下拉内的交互）未被新测试直接点击覆盖，其生效依据是与被测路径完全相同的 state 接线。
- 每个 disclosure 是带 `aria-label` 的 `<section>`（region 语义）+ 图标标题 `<h2>` + 说明句 + 关闭按钮（`aria-expanded` / `aria-controls` 指向内容面板 id），内容区 `max-h-64 overflow-y-auto`，不遮挡正文、不进入正文滚动容器。
- outline 内容复用 `MarkdownOutline` + `headings` + `activeId` + 同一个 `scrollToHeading`（hash 更新与 smooth scroll 路径不变，测试断言 `#profile-card-heading-details` hash）。
- source 内容复用本组件已有的 `treeData` 查询、`ProfileSourceTreeNode`、`sortFileNodes`、`Skeleton`；loading（`role="status"` + 骨架屏）/ error / empty 三态与桌面右栏共用同一个 `renderSourceTreeBody()`，语义与旧 `ProfileSourceRail` 一致；disclosure 标题行同样显示文件计数徽标（修订 1）。

### 3.3 i18n

新增 `profileReader.*` 16 个 key：`outlineTitle`、`outlineAriaLabel`、`noOutline`、`sourceFilesTitle`、`sourceFilesMeta`、`expandOutline`、`collapseOutline`、`expandSourceFiles`、`collapseSourceFiles`、`mobileOutlineDescription`、`mobileSourceDescription`、`sourceTreeLoading`、`sourceTreeError`、`sourceTreeEmpty`、`closeOutline`、`closeSourceFiles`。`zh` 简体、`zh-TW` 繁体、`en` 英文、`ja/ko/ru` 本地化译文；六语 key 集合完全一致（测试钉住）。

收编范围如实说明：**本次收编的仅是 `ProfileCardReader` 渲染路径上的硬编码文案**——桌面 outline 栏标题 `Outline`、空态 `No outline`、aria label `Profile outline`、右栏标题 `Source files`、折叠/展开按钮 label、移动端 disclosure 的标题/说明/关闭 label、源码树 loading/error/empty 文案，以及修订 1 恢复的文件计数徽标（`{count}F`，与旧 `${total_files}F` 格式一致）。

**未收编**：`ProfileReaderStyleMenu.tsx` 在 T5-E 中被明确列为禁改文件，本批未编辑，其内部仍保留原有的 zh/en 硬编码文案（如 `目录`/`Outline`、`源码文件`/`Source files`、`页面样式`/`Page style`、行距与字体选项等）。`ProfileSourceRail.tsx` 同为禁改文件，其内部 zh/en 硬编码文案也未动（该组件目前在 `ProfileCardReader` 中已无调用方）。这两处的文案收编留待后续允许修改这些文件的批次。

### 3.4 ST 覆盖登记

`e2e/studio-st/COVERAGE.md` 新增 T5-E 小节：S-PROFILE-1（桌面 rail 迁移与 aria）、S-PROFILE-2（移动端 outline disclosure 与 heading jump）、S-PROFILE-3（移动端 source disclosure 三态与预览）、S-PROFILE-4（六语文案）、S-PROFILE-5（正文滚动容器不退化）。本批仅登记，未新增 Playwright spec。

## 三、关键不变量如何保持

- `ProfileSourcePreviewPopover` / `openSourcePreview` / `resolveProfileSourcePath` / `buildSourcePreviewPlacement`：代码逐字未动，`onOpenFile` 仍以同一回调传给树节点。
- `scrollToHeading`：函数体未改（preventDefault → 容器内找 heading → smooth scroll → setActiveId → `history.replaceState` hash），桌面 outline 与移动端 disclosure 共用同一路径。
- reader preferences 的 localStorage 读写（`readProfileReaderPreferences` / `writeProfileReaderPreferences` effect）未动。
- `ProfileDocumentHeader` / `ProfileReaderStyleMenu` 公开 props 未动；switch 依旧只调 `onOutlineOpenChange` / `onSourceOpenChange`。
- `ProfileSourceRail.tsx` / `ProfileSourceTreeNode.tsx` 文件本身未动；`ProfileSourceRail` 依赖的 `ProfilePaneHeader` 签名与渲染保持原样（`ProfileSourceRail` 目前在 `ProfileCardReader` 中已无调用方，但文件保留未删）。
- `PaneRailChrome` API 未改，`src/__tests__/hf/pane-rail-chrome.test.tsx` 原样 5 条全绿。
- 未实现 T5-F；未删除 `SpaceShell.tsx`、`editors/`、`workspace/`、`use-stored-padding.ts`。

## 四、测试命令与结果

| 命令 | 结果 |
|---|---|
| `git diff --check` | 通过（无空白错误） |
| `npx vitest run src/__tests__/codesets/profile-card-reader-rails.test.tsx` | 11/11 通过（修订 1 后） |
| `npm run test -- src/__tests__/hf/pane-rail-chrome.test.tsx` | 5/5 通过 |
| `npm run typecheck` | 通过（`tsc --noEmit` 无输出） |
| `npx eslint ProfileCardReader.tsx ProfilePaneChrome.tsx profile-card-reader-rails.test.tsx` | 通过（0 warning/error） |
| `npm run test:st:smoke` | 未运行：需要真实部署栈（后端 + 前端服务），本任务禁止启动/停止服务与端口操作 |

## 五、已知风险与回滚方式

- **移动端默认展开**：`outlineOpen` / `sourceOpen` 默认 `true`，移动端首屏现在会默认展示两个 inline disclosure（此前移动端 switch「能点但没内容」）。这是任务定案的 state 语义（switch 必须真实控制内联显隐）；如验收认为首屏过长，后续可引入「移动端默认收起」的媒体查询初始化，但那是产品决策，不在本批范围。
- **折叠轨宽度 44px → 36px**：与共享 `PaneRailChrome` 的 `w-9` 对齐，视觉上比旧手写轨窄 8px，属任务允许的「接近值」。
- **桌面右栏 header 形式变化**：旧 `ProfileSourceRail` 的 `ProfilePaneHeader`（图标 + 大写标题 + meta + 折叠按钮）被 `PaneRailChrome` 的展开态标题条 + 常驻折叠轨取代，视觉 chrome 不同；但信息无损——文件计数徽标已在修订 1 恢复（桌面 `nav` 顶部与移动端 disclosure 标题行均显示 `{count}F`，数据源同为 `treeData.total_files`）。
- 回滚：`git checkout --` 上列全部修改文件即可，无跨模块依赖、无 schema/配置变更。

## 六、未完成项

- `npm run test:st:smoke` 未运行（受任务硬性规则约束，需真实栈）。
- S-PROFILE-1 ～ S-PROFILE-5 仅为登记，真实浏览器 spec 留待后续批次（与 T5-B/C/D 同一约定）。
