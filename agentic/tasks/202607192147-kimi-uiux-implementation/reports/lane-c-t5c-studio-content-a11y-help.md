# Lane C · T5-C Studio 内容件（a11y + 帮助 + busy + G5）报告

- 任务：T5-C「P27 Studio 内容件」页面级精修（task 202607192147-kimi-uiux-implementation）
- 执行：Kimi Code（K3）本 session 独立完成代码 + 测试 + COVERAGE 登记 + 报告；未委派任何 subagent
- 日期：2026-07-21（本地）
- 范围纪律：未触碰 T5-D/T5-E/T5-F；`src/app/(dashboard)/studio/page.tsx`、`src/lib/studio/*`、`src/components/hf/*`、`src/components/common/ErrorBoundary.tsx`、`src/components/ui/*`、composer、e2e spec 全部零改动

## 1. 改动摘要

| 文件 | 变更 |
|---|---|
| `src/components/studio/CanvasPane.tsx` | 模式按钮组 → 完整 tab 语义（tablist/tab/tabpanel + 方向键/Home/End + roving tabindex）；空态增强（定位语 + 三枚新建 CTA + 上传说明 + 快捷键卡，文案全走 messages）；aiBusy 角标（`studio-ai-busy-badge`，pointer-events-none 不遮挡） |
| `src/components/studio/FileTree.tsx` | 树 a11y：`role="tree"/"treeitem"`、`aria-level/aria-selected/aria-expanded`、roving tabindex、↑↓←→/Home/End/Enter/Space 键盘导航；渲染改为「扁平可见行 memo + renderRow」单真源；展开态折叠按钮补 `aria-expanded/aria-controls/aria-label` 并迁 i18n |
| `src/components/studio/StudioShell.tsx` | `?` 帮助浮层（Radix Dialog + 可点击帮助按钮 `studio-help-button`/`aria-keyshortcuts="?"`）；aiBusy 切文件 `toast.info` 轻提示（不锁死）；折叠轨迁 `PaneRailChrome`（仅 collapsed rail，理由见 §3）；展开面板容器补稳定 id（`studio-assets-pane`/`studio-ai-pane`）；G5 ErrorBoundary 包 canvas 与 aiPanel（resetKeys = scope + leafId） |
| `src/components/studio/AiPanel.tsx` | 两处折叠按钮补 `aria-expanded/aria-controls/aria-label`，title/label 迁 `studio.shell.collapseAi`；逻辑零改动 |
| `messages/{en,zh,zh-TW,ja,ko,ru}.json` | 各 +30 行：`studio.canvas.*`（12）、`studio.fileTree.*`（1）、`studio.help.*`（7）、`studio.shell.*`（+5），六语 key 集合一致 |
| `src/__tests__/studio/canvas-pane-mode-tabs.test.tsx` | 新建 5 例：tablist/tab/tabpanel ARIA、方向键/Home/End、DSL/visual/csv 模式、空态 CTA + 快捷键卡、aiBusy 角标显隐 |
| `src/__tests__/studio/studio-file-tree-a11y.test.tsx` | 新建 7 例：tree/treeitem/aria 属性、roving tabindex、↑↓/←→/Home/End/Enter/Space、搜索态导航、inline rename 不被劫持 |
| `src/__tests__/studio/studio-shell-help-busy.test.tsx` | 新建 5 例：帮助按钮/`?` 键/ESC/input 不拦截；busy 角标 + 切文件 toast 且选中仍变化；G5 双侧边界崩溃局部化 + 切文件恢复 |
| `e2e/studio-st/COVERAGE.md` | S 组下追加「Studio 内容件（T5-C）」登记表 S-CONTENT-1..5（🔜 只登记不加 spec） |

## 2. 条目实现证据

### #13 模式 tab 完整语义 —— ✅

- `CanvasPane.tsx`：`modeOptions.length > 1` 时容器 `role="tablist"` + `aria-label=t('studio.canvas.modeTabsLabel')` + `onKeyDown={onModeTabsKeyDown}`；每个按钮 `role="tab"`、`aria-selected`、roving `tabIndex`（当前 0 其余 -1）；tab/panel 的 id 走 `useId()` 实例前缀（`${uid}-mode-tab-${id}` / `${uid}-tabpanel`，多实例共存时 aria linkage 各自闭合，不写固定字面 id）；每个 tab 的 `aria-controls` 指向实际渲染出的 panel id，内容容器 `role="tabpanel"` 的 `aria-labelledby` 回指当前 tab id。←/→ 循环、Home/End 跳首尾，键盘切换同步 `.focus()` 新 tab。只 `setMode`，无 open-file tabs。
- 覆盖 markdown（源码/Live/阅读）、DSL（源码/预览）、visual（编辑/预览）、csv（表格/文本，`CSV_MODES` 走同一 tablist 渲染）；`modeOptions.length <= 1`（spaceKind 无模式）不渲染任何 tab 角色。
- 测试：`canvas-pane-mode-tabs.test.tsx` 前 3 例。

### #4 CanvasPane 空态增强 —— ✅

- 一句话定位「从左侧选择一个文件继续，或让 AI / 新草稿帮你开始。」；CTA 新建文档/Mermaid 图/白板全部复用既有 `onCreateDraft` prop（与 FileTree「+ 新建」同一链路），未伪造上传回调；上传只渲染说明文字「上传文件请使用左侧资产栏。」（无按钮）；快捷键卡 `studio-empty-shortcuts` 列 `⌘K/Ctrl+K`、`⌘L/Ctrl+L`、`?`。全部文案走 `studio.canvas.empty*`，无新增内联双语大段。
- 测试：同文件第 4 例（含「不存在看似可点的上传按钮」断言）。

### #6 FileTree 树语义与键盘 —— ✅

- 容器 `role="tree"` + `aria-label=t('studio.fileTree.treeLabel')`；可见行 `role="treeitem"` + `aria-level=depth+1` + `aria-selected` + 目录 `aria-expanded`；roving tabindex（`activeId` state，失效时回落选中文件→第一行）。
- 键盘：↑/↓ 可见行间移动并转移焦点；→ 目录未展开则展开、已展开进第一个子节点；← 目录展开则收起、否则回父节点；Home/End 首尾；Enter/Space 文件 `onSelect`、目录切换展开。
- 单真源：`flatRows` memo（搜索过滤 + 展开态扁平化）同时驱动渲染与导航，消除两套可见性逻辑分叉；搜索态自然按可见结果工作。空文件夹占位行非 treeitem、不参与导航。
- 防劫持：树键 handler 首行 `target.closest('input, textarea, select, button, [contenteditable]')` 直接放行——inline rename input、删除确认按钮、行内操作按钮、context menu（渲染在树容器外）均不受影响。
- 拖拽、右键菜单、新建/重命名/删除、`@` 加引用逻辑零改动（row JSX 只加 ARIA 属性与 onFocus 同步）。
- 测试：`studio-file-tree-a11y.test.tsx` 7 例。

### #7 `?` 帮助浮层 —— ✅

- `StudioShell.tsx` window keydown：`e.key === '?'` 且无修饰键时开关帮助；目标在 `input/textarea/select/[contenteditable]/.cm-content`（CodeMirror）内直接放行，不拦截打字。
- 可点击入口：浮动帮助按钮 `data-testid="studio-help-button"` + `aria-keyshortcuts="?"`（fixed 右下，桌面/窄屏/降级三分支均挂载同一 `helpUi`）。
- 浮层：Radix Dialog（role=dialog 语义、焦点圈定、ESC 关闭原生承担）+ `Dialog.Title` 可见标题 + `Dialog.Close` 关闭按钮（`aria-label=t('studio.help.close')`）。
- 内容：快捷键区（⌘K/⌘L/`?`/树方向键/模式 tab 左右键/编辑器 Esc 与 Tab 缩进说明）+ AI 能力区（圈选标注聚焦修改、`@` 引用、`/` 命令、busy 切文件语义），文案走 `studio.help.*`（数组经 `list()` 读取）。
- 测试：`studio-shell-help-busy.test.tsx` 前 2 例。

### #8 aiBusy 状态明示，不锁死切换 —— ✅

- 角标：`CanvasPane` 已有 `annotationsProcessing={aiBusy}` 接线，本轮在画布体容器内渲染 `studio-ai-busy-badge`（role=status、`pointer-events-none` 绝对定位顶部角标，文案「AI 生成中，切换文件会终止当前生成」），不遮挡任何操作。
- 切文件轻提示：`StudioShell` FileTree `onSelect` 内 `if (aiBusy && id !== selectedId) toast.info(t('studio.shell.aiBusySwitchNotice'))`，随后立即 `setSelectedId`——D-1 机制（AiPanel node 变化 abort in-flight 流 + canWrite 守卫 + 清 busy）逐行未动。
- Composer busy disabled 现状未重做；`AiPanel` 的 abort/controller/canWrite 零改动（git diff 可证 AiPanel diff 仅两处折叠按钮 aria/i18n）。
- 测试：busy 角标显隐（canvas-pane 文件）+ busy 切文件 toast 且 `data-selected-id` 变化（shell 文件）。

### #3 折叠轨迁 PaneRailChrome + i18n —— ✅（仅 collapsed rail，见 §3）

- collapsed 态：`assetsRail`/`aiRail` 从手写 `<section><button title=zh?:/></section>` 改为 `<PaneRailChrome side title expanded={false} onToggle aria-controls toggleLabel>`——toggle 的 `aria-expanded/aria-controls/aria-label` 与旋转标题全部由共享件承担。
- 展开态：FileTree 折叠按钮与 AiPanel 两处折叠按钮补 `aria-expanded={true}` + `aria-controls` + `aria-label`，label 全部走 `studio.shell.collapse*`/`expand*`，扫描确认四处旧内联双语（`zh ? '展开资产栏' …`）已清零。
- 稳定 id 契约：展开态 `studio-assets-pane`/`studio-ai-pane` 由面板容器 div 携带；折叠态由 PaneRailChrome 内部被控 div 携带——两态互斥渲染，id 永不重复。
- resizable panel / collapsedSize 36px / minSize / 持久化逻辑零改动。

### G5 ErrorBoundary —— ✅

- 复用既有 `src/components/common/ErrorBoundary.tsx`（未改、未新建边界组件）；只包 `canvas` 与 `aiPanel` 两个视图级 const（三分支渲染共用，窄屏抽屉同样受益）。
- `resetKeys={[currentScopeKey, leafId]}`：切文件/切 scope 后边界自动复位；fallback 为局部卡片（role=alert + retry），FileTree 与另一侧视图不受影响。
- 写路径在壳层（commit/persistContent 在边界外），边界只兜渲染错误，不捕获/吞掉数据写入错误。
- 测试（Vitest 最小 mock 造 throw）：CanvasPane 包装 mock 按 node id throw → `studio-canvas-error` fallback 出现，树/AI stub 仍在；清 throw 后切文件 → resetKeys 变化 → 恢复出真实 tablist。AiPanel stub throw → `studio-ai-error` fallback，树/画布空态仍在；切文件恢复。非口头声称。

## 3. PaneRailChrome 使用范围说明（裁决要求）

**未完整包裹，仅 collapsed rail 收敛到共享件。** 原因：`PaneRailChrome` 展开态会在被控面板顶部自绘一条标题栏（`expanded && <div>{title}</div>`），而 `FileTree` 自带含 SpaceSwitcher 插槽/计数/折叠按钮的「资产」头部、`AiPanel` 自带含在线状态/会话历史/折叠按钮的「AI 助手」头部——完整包裹必然叠出双 header；要消重就得改 FileTree/AiPanel 头部结构或改 PaneRailChrome（后者本批禁改），均超出本批最小改动原则。折叠态（只有 toggle + 旋转标题、无消费者 header）才是三处折叠轨真正同构的部分，故收敛于此。aria 契约靠稳定 id（§2 #3）在两种实现间保持连续。

## 4. D-1/D-3/D-6/D-7 不变量未改动证据

- `git diff src/components/studio/StudioShell.tsx` 中 `persistContent`、`commit`（含 D-7 同步清空、D6 禁写闸门、ai-stream 不落库 D-3 语义）、内容加载 effect、`reloadContent`、`saveNow`、`flushSave`、`loadFailedRef` 全部读写点零 hunk 命中（diff 仅：import 换行、`canvas`/`aiPanel` JSX 被 ErrorBoundary 包裹的重缩进、onSelect 内 +2 行 toast、rails 替换、`?` 监听与 helpUi 新增）。
- `git diff src/components/studio/AiPanel.tsx` 仅两处折叠按钮 aria/i18n（10 行），abort/controller/canWrite/会话恢复逻辑零改动。
- T5-B 布局持久化 key、`react-resizable-panels` 结构、hideAi vision 门控、深链 toast、上传门控均未触碰；既有回归钉 `loadFailureNoOverwrite`（D6）2 例、`studio-shell-responsive` 12 例、`shell-upload-gating` 4 例全部保持绿。

## 5. 测试命令与结果

```
npm run test -- canvas-pane-mode-tabs studio-file-tree-a11y studio-shell-help-busy \
  studio-shell-responsive shell-upload-gating loadFailureNoOverwrite
→ Test Files 6 passed (6) / Tests 35 passed (35)

npm run test -- src/__tests__/studio
→ Test Files 12 passed (12) / Tests 52 passed (52)

npm run typecheck → 0 error

npx eslint（任务指定 8 个文件）
→ 0 error，2 warning（react-hooks/exhaustive-deps 'zh'，onCreateDraft/onCreateFolder，
  T5-B 已记录的改动前既有警告，本轮未触碰该依赖数组）

git diff --check → 无输出（clean）

npm run test:st:smoke（真实栈 localhost:8080 ready + 192.168.67.3:8000/studio 均可达）
→ 4 passed（38.9s）：A-MM-1 / A-IO-1 / B-IO-1 / C-MM-1
  如实说明：按 gate 语义该冒烟验证的是当前部署的 live 栈，非本工作区代码；
  本批 UI 行为契约由上述 52 例 vitest 钉住。
```

未跑 `npm run test:st` 全量（按指示留给交付前统跑）；未跑 build/dev server；未动 :3000。

## 6. 六语 key 对账

脚本校验：六个 JSON 均可 parse，`studio.*` key 集合六语完全一致（266 个/语）。本轮新增 24 个 key：

| 区域 | key | zh | zh-TW | en/ja/ko/ru |
|---|---|---|---|---|
| `studio.canvas` | aiBusyBadge / emptyDescription / emptyNewDocument / emptyNewMermaid / emptyNewWhiteboard / emptyShortcutHelp / emptyShortcutJump / emptyShortcutReference / emptyShortcutsTitle / emptyTitle / emptyUploadHint / modeTabsLabel | 已本地化 | 已本地化（繁体） | 英文（任务许可） |
| `studio.fileTree` | treeLabel | 空间文件树 | 空間檔案樹 | Workspace file tree |
| `studio.help` | title / close / sectionShortcuts / sectionAi / shortcuts[]（6 条）/ ai[]（4 条） | 已本地化 | 已本地化 | 英文 |
| `studio.shell` | aiBusySwitchNotice / collapseAi / collapseAssets / expandAi / expandAssets | 已本地化 | 已本地化 | 英文 |

T5-B 既有 `studio.shell.*` 11 个 key 零删除零改动；新增 key 按字母序插入（canvas→cancelAction 前、fileTree→generateError 前、help→labels 前、shell 五键→shell 对象内字母序位）。

## 7. 白名单与禁止扫描

- `git status --short`：改动 = 4 组件 + 6 messages + COVERAGE + 3 新测试文件（未跟踪），全部落在可写白名单内；报告文件本身亦为白名单项。无越界文件。
- 机械扫描 1（`router.back(|window.history|dangerouslySetInnerHTML|TODO|FIXME|待补|后续再|as appropriate|if needed`）：命中 4 处均为**改动前既有**——`messages/zh.json` 的 `createDescription`（非本轮新增行，`git diff` 0 命中）、`editors/{ServerRenderPreview,GraphvizPreview,MermaidPreview}.tsx` 的 sanitize 后 SVG 渲染（本轮未打开未修改）。本轮新增内容 0 命中。
- 机械扫描 2（四处 `zh ? '展开/折叠…'` 内联双语）：0 命中——全部迁入 messages。
- 未 commit、未 push、未用 `--no-verify`、未动 main 分支。

## 8. 已知风险 / 回滚点

- **PaneRailChrome 主题 token**：共享件用 `border-border/text-muted-foreground` 等全局 token，与 Studio 灰阶略有差异；全局 theme 已定义这些 token（hf 件在其它页面同用），视觉可接受。如有偏差属样式微调，回滚点 = `StudioShell.tsx` 的 `assetsRail`/`aiRail` 两个 const。
- **浮动帮助按钮位置**：fixed 右下可能与其它页面级浮动件相邻（Studio 页目前无其它右下浮动件）；回滚点 = `helpUi` const 单点。
- **FileTree 渲染重构**（递归 render → flatRows + renderRow）：行为等价性由 7 例新 a11y 测试 + 全部既有 studio 测试（52 例绿）佐证；拖拽/右键/重命名/删除路径未进 diff 核心逻辑。
- **G5 mock 造 throw**：jsdom 下无法驱动真实编辑器崩溃，用模块包装 mock 证明边界存在、局部 fallback 与 resetKeys 恢复——这是任务允许的最小证明路径；真实浏览器症状级验证已登记 S-CONTENT-5。
- 回滚总入口：本批未 commit，`git checkout -- <file>` + 删除 3 个新测试文件即可整体回退。

## 9. Codex 审计修正（2026-07-21，同 session）

1. **CanvasPane tab/panel 字面 DOM id → `useId()` 实例前缀**：原先两个固定字面常量 id 改为 `${uid}-mode-tab-${id}` / `${uid}-tabpanel`（`uid = useId()`），多实例共存时 `aria-controls`/`aria-labelledby` 仍各自闭合；键盘行为与 label 不变。`canvas-pane-mode-tabs.test.tsx` 同步改为动态关系断言（tab 的 `aria-controls` === 渲染出的 panel.id、panel 的 `aria-labelledby` === 当前 tab.id、tab id 唯一非空），不再钉字面 id。
2. **canvas ErrorBoundary fallback 布局契约**：`className="h-full"` → `"h-full min-h-0 flex-1"`——无 ResizeObserver 降级分支里 `{canvas}` 是壳的直接 flex 子项，fallback 需 `flex-1 min-h-0` 才能撑满中栏；正常分支（桌面 Group / 窄屏包裹 div）同为 flex 容器，行为不退化。AI 侧边界经源码结构核对无需同样处理（降级分支中它在 `w-[360px] flex-none` 定宽容器内，非直接 flex 子项，`h-full` 已够），未改。
3. **测试**：`studio-shell-help-busy.test.tsx` G5 canvas 崩溃例新增 fallback className 含 `flex-1`/`min-h-0` 的契约断言（不断言像素，不脆）。
4. **自检**：`git diff --check` clean；`npm run typecheck` 0 error；`npm run test -- canvas-pane-mode-tabs studio-shell-help-busy studio-shell-responsive` → 3 文件 22/22 绿。
