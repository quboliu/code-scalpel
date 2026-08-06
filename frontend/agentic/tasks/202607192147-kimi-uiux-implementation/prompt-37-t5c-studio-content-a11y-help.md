你是 Kimi Code K3。本轮由你主导实现 T5-C「P27 Studio 内容件」页面级精修；Codex 只做边界监督、审计、复跑测试和最终是否接纳。你必须在本 lane 内完成代码、测试、COVERAGE 登记和报告；不要进入 T5-D/T5-E/T5-F 或其它页面。

## 运行上下文

- 仓库：`code-scalpel`
- 当前任务：`agentic/tasks/202607192147-kimi-uiux-implementation`
- 基线：集成分支 `feat/202607192147-kimi-uiux-implementation`，最新 T5-B 已合入并推送。
- 模型要求：你当前就是 `kimi-code/k3`。
- 语言：所有落盘文档、注释新增文案、报告用华文（新加坡中文）；UI messages 需要六语 JSON 同构。

## 必读范围

只读下列文件/目录。若你认为必须读额外文件，先在报告中披露“为什么、读了什么、是否影响实现”，且不得扩到后端、Docker、部署、`设计参照/` 或 `实验室/`。

- `CLAUDE.md`
- `agentic/tasks/202607192147-kimi-uiux-implementation/06-kimi-implementation-plan.md`
- `agentic/tasks/202607190854-all-pages-uiux-review-kimi/06-kimi-all-pages-uiux-upgrade-review.md` 中 P27 `/studio` 段
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t5b-studio-shell-structure.md`
- `src/components/studio/StudioShell.tsx`
- `src/components/studio/FileTree.tsx`
- `src/components/studio/CanvasPane.tsx`
- `src/components/studio/AiPanel.tsx`
- `src/components/studio/CommandPalette.tsx`
- `src/components/hf/PaneRailChrome.tsx`
- `src/components/common/ErrorBoundary.tsx`
- `src/components/ui/dialog.tsx`（如需复用 dialog 结构；也可直接沿用 CommandPalette 里的 Radix Dialog）
- `src/lib/i18n.tsx`
- `messages/{en,zh,zh-TW,ja,ko,ru}.json`
- `src/__tests__/studio/*.test.tsx`
- `src/__tests__/hf/pane-rail-chrome.test.tsx`
- `e2e/studio-st/COVERAGE.md`
- `scripts/gate.sh`

## 可写白名单

只能修改/新增下列文件：

- `src/components/studio/StudioShell.tsx`
- `src/components/studio/FileTree.tsx`
- `src/components/studio/CanvasPane.tsx`
- `src/components/studio/AiPanel.tsx`
- `src/components/studio/CommandPalette.tsx`
- `messages/en.json`
- `messages/zh.json`
- `messages/zh-TW.json`
- `messages/ja.json`
- `messages/ko.json`
- `messages/ru.json`
- `src/__tests__/studio/canvas-pane-mode-tabs.test.tsx`（新建）
- `src/__tests__/studio/studio-file-tree-a11y.test.tsx`（新建）
- `src/__tests__/studio/studio-shell-help-busy.test.tsx`（新建或同等命名，但必须在 `src/__tests__/studio/`）
- `e2e/studio-st/COVERAGE.md`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t5c-studio-content-a11y-help.md`

禁止修改其它文件，包括但不限于：

- `package.json`、lockfile、Docker、部署脚本、后端、`src/lib/studio/*`、`src/components/composer/*`
- `src/app/(dashboard)/studio/page.tsx`
- `src/components/hf/*`、`src/components/common/ErrorBoundary.tsx`、`src/components/ui/*`
- 任何 e2e spec（本批只在 `COVERAGE.md` 登记，不新增 Playwright spec）

禁止切换/污染 `main` 分支；禁止启动、停止或修改 `:3000` 服务；禁止部署；禁止删除数据；禁止使用 `--no-verify` 或跳过 gate。

禁止委派/转包：不要启动、调用或指派任何 coder/subagent/后台代理来代写本轮任务；本轮必须由当前 Kimi K3 session 自己读取、实现、自测并写报告。

## Codex 对 T5-C 计划矛盾的裁决

计划表 T5-C 的“文件白名单”漏写了 `StudioShell.tsx`，但 #3 折叠轨、#7 `?` 帮助浮层、#8 aiBusy 切文件提示的真实接线都在 `StudioShell.tsx`。本轮允许写 `StudioShell.tsx`，但只允许改：

1. 折叠轨/PaneRailChrome 与 i18n label 接线；
2. `?` 帮助浮层状态、快捷键监听和渲染；
3. `aiBusy` 可见提示、切文件轻提示；
4. G5 视图级 ErrorBoundary 包裹（见下方）。

不得改 T5-B 的布局持久化 key、`react-resizable-panels` 基本结构、`hideAi` vision 门控、深链 toast、上传门控，也不得碰 D-1/D-3/D-6/D-7 写路径安全不变量。

G5 裁决：本轮实施 P27 视图级 ErrorBoundary，但范围要小：

- 复用既有 `src/components/common/ErrorBoundary.tsx`，不要改它、不要新建边界组件；
- 只包 `canvas` 和 `aiPanel` 两个视图级区域；
- `resetKeys` 至少包含当前 `leafId`/scope 相关键，切文件后能恢复；
- fallback 必须是局部失败，不让单个视图崩溃带垮整个 Studio；
- 不要捕获或吞掉数据写入错误，不要改变 `persistContent/commit/saveNow/flushSave`。

## 必做实现

### 1. CanvasPane mode tabs 完整语义

当前 `modeOptions` 是裸按钮组。改为：

- 容器 `role="tablist"`，有可访问名；
- 每个按钮 `role="tab"`、`aria-selected`、`aria-controls`，有稳定唯一 `id`；
- 当前内容容器 `role="tabpanel"`、`aria-labelledby` 回指当前 tab；
- 左/右方向键循环切换，Home/End 跳首尾；
- 点击、键盘切换都仍只改变 `mode`，不得引入 open-file tabs；
- 移动端头部保持可见，不额外隐藏 mode tabs；
- 覆盖 markdown、DSL、visual、csv 模式；spaceKind 只有一个 mode 或无 mode 时不要造假 tab。

### 2. CanvasPane 空态增强

未选文件时保持亮色基础设计语言，增强为实施级引导：

- 一句话定位：左侧选文件，或让 AI/新草稿帮你开始；
- CTA：新建文档、新建 Mermaid 图、新建白板（继续复用 `onCreateDraft`，不要伪造上传回调）；
- 上传入口如无法直接接线，只能做说明“上传请使用左侧资产栏”，不得放一个不可用却看似可点的上传主 CTA；
- 展示快捷键卡：`⌘K/Ctrl+K` 跳转文件、`⌘L/Ctrl+L` 加引用、`?` 打开帮助；
- 文案走 messages，不再新增 `zh ? ... : ...` 大段内联文案；保留少量技术 label 可接受。

### 3. FileTree 树语义与键盘

Studio 的 `FileTree.tsx` 是独立树，不能复用 file-browser 树。实现：

- 容器 `role="tree"`，有可访问名；
- 可见节点行 `role="treeitem"`；
- `aria-level`、`aria-selected`，目录带 `aria-expanded`；
- roving tabindex：整棵树只有一个当前 treeitem `tabIndex=0`，其余 `-1`；
- ArrowDown/ArrowUp 在当前可见节点间移动；
- ArrowRight：目录未展开则展开；已展开则移动到第一个子节点；
- ArrowLeft：目录已展开则收起；否则移动到父节点；
- Home/End 到首/尾；
- Enter/Space：文件选中；目录切换展开；
- 搜索态按可见结果工作；
- inline rename input、删除确认按钮、context menu 内部交互不得被树快捷键劫持；
- 保持拖拽、右键菜单、新建/重命名/删除、`@` 加引用原功能不退化。

### 4. `?` 帮助浮层

在 Studio 中补统一帮助：

- `?` 键打开帮助浮层；不要在 input/textarea/contenteditable/CodeMirror 编辑器输入时拦截用户打 `?`；
- 帮助内容至少包含：`⌘K/Ctrl+K`、`⌘L/Ctrl+L`、`?`、方向键树导航、mode tab 左右键、编辑器 Esc/Tab 说明、AI 标注/引用/命令能力；
- 有一个可点击的帮助按钮（不要只靠隐藏快捷键），按钮带 `aria-keyshortcuts="?"` 和 `data-testid="studio-help-button"`；
- Dialog/浮层需有 role/dialog 语义、标题、关闭按钮、ESC 可关；
- 文案走 messages。

### 5. aiBusy 状态明示，不锁死切换

保持现有 D-1：切文件会 abort in-flight 流并清 busy，不得锁死切文件。

只补可见性：

- `aiBusy` 时 CanvasPane 显示明显但不遮挡操作的状态角标，例如“AI 生成中，切换文件会终止当前生成”；
- 用户在 `aiBusy` 时从 FileTree 切到另一个文件，给一次轻提示（toast.info 或等价非阻塞提示），但仍立即切换；
- Composer 已 busy disabled，不要重做 composer；
- 不要改变 `AiPanel` 的 abort/controller/canWrite 写入守卫。

### 6. 折叠轨迁 PaneRailChrome + i18n

T5-B 已有 `PaneRailChrome`，本轮不要改它。Studio 资产栏/AI 栏的桌面折叠轨不能继续只靠 `title`：

- 折叠态轨道优先复用 `PaneRailChrome`；如完整包裹会导致重复 header，可仅把 collapsed rail 收敛到该共享件，但必须在报告说明原因；
- 展开态 collapse 按钮也要补 `aria-expanded`/`aria-controls` 和 i18n label；
- label 走 messages，不要继续写 `zh ? '展开资产栏' : 'Expand assets'` 这类新增内联双语；
- 保持 resizable panel、collapsedSize、minSize 行为不退化。

### 7. G5 ErrorBoundary

如上方裁决，局部包 canvas 和 AI panel。验收要证明：

- Canvas 区失败时 FileTree/AI 区仍在；
- AI 区失败时 Canvas/FileTree 仍在；
- 切文件/切 scope 后 resetKeys 可恢复。

如果你判断当前测试环境无法可靠制造子组件 throw，至少用最小 mock 在 Vitest 中证明边界存在与局部 fallback；不要只在报告里口头声称。

### 8. i18n 六语同构

- 新增 key 统一放到 `studio.shell` 或 `studio.canvas` / `studio.fileTree` / `studio.help` / `studio.ai` 下，按现有结构选择，六个 JSON key 集合必须一致；
- `zh`、`zh-TW` 本地化；`en/ja/ko/ru` 如没有把握，可用英文，但 key 必须齐全且非空；
- 不要删除或改坏 T5-B 已有 `studio.shell.*` key。

### 9. COVERAGE 登记

在 `e2e/studio-st/COVERAGE.md` 的 S 组下追加 T5-C 登记项（只登记，不写 Playwright spec）：

- S-CONTENT-1 mode tabs 语义与键盘；
- S-CONTENT-2 FileTree tree/roving tabindex；
- S-CONTENT-3 `?` 帮助浮层；
- S-CONTENT-4 aiBusy 切文件提示但不锁死；
- S-CONTENT-5 Canvas/AiPanel 局部 ErrorBoundary。

状态用 `🔜 已登记（T5-C 只登记不加 spec）`。

## 必做测试

新增/更新 Vitest，至少覆盖：

1. `canvas-pane-mode-tabs.test.tsx`
   - mode tablist/tab/tabpanel ARIA；
   - ArrowRight/Left/Home/End 切换；
   - csv grid/text 可访问；
   - 未选文件空态 CTA + 快捷键卡。
2. `studio-file-tree-a11y.test.tsx`
   - tree/treeitem/aria-expanded/aria-selected/aria-level；
   - roving tabindex；
   - ArrowUp/Down/Left/Right/Home/End；
   - Enter/Space 文件选择/目录展开；
   - inline rename input 不被树键劫持。
3. `studio-shell-help-busy.test.tsx`
   - `?` 打开帮助，input/textarea 中不拦截；
   - help button 可打开；
   - `aria-keyshortcuts` 存在；
   - aiBusy 时 Canvas 角标出现；
   - busy 切文件 toast/info 出现且选中文件仍变化；
   - ErrorBoundary 局部 fallback。

必须复跑：

- `npm run test -- src/__tests__/studio/canvas-pane-mode-tabs.test.tsx src/__tests__/studio/studio-file-tree-a11y.test.tsx src/__tests__/studio/studio-shell-help-busy.test.tsx src/__tests__/studio/studio-shell-responsive.test.tsx src/__tests__/studio/shell-upload-gating.test.tsx src/__tests__/studio/loadFailureNoOverwrite.test.tsx`
- `npm run test -- src/__tests__/studio`
- `npm run typecheck`
- 定向 ESLint：`npx eslint src/components/studio/StudioShell.tsx src/components/studio/FileTree.tsx src/components/studio/CanvasPane.tsx src/components/studio/AiPanel.tsx src/components/studio/CommandPalette.tsx src/__tests__/studio/canvas-pane-mode-tabs.test.tsx src/__tests__/studio/studio-file-tree-a11y.test.tsx src/__tests__/studio/studio-shell-help-busy.test.tsx`
- `git diff --check`
- 六语 JSON parse + key 集合对账
- `npm run test:st:smoke`（如果真实栈可达；不可达要明确报告，不能假称通过）

不要跑 `npm run test:st` 全量，除非 Codex 另行授权；本批以 smoke 作为门禁，最终交付前再统跑全量。

## 禁止退化/机械扫描

完成后自查并在报告列出结果：

- `rg -n "router\\.back\\(|window\\.history|dangerouslySetInnerHTML|TODO|FIXME|待补|后续再|as appropriate|if needed" src/components/studio src/__tests__/studio messages e2e/studio-st/COVERAGE.md`
- `rg -n "zh \\? '展开资产栏'|zh \\? '折叠资产栏'|zh \\? '展开 AI 助手'|zh \\? '折叠 AI 助手'" src/components/studio`
- `git status --short`
- 白名单 diff 检查：所有 changed files 必须在“可写白名单”内。

## 报告要求

写入 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t5c-studio-content-a11y-help.md`，包含：

1. 改动摘要；
2. 每个 T5-C 条目 #3/#4/#6/#7/#8/#13/G5 的实现证据（文件 + 具体机制）；
3. 明确说明是否完整使用 PaneRailChrome；若只用于 collapsed rail，说明为什么完整包裹会导致重复 header 或布局退化；
4. D-1/D-3/D-6/D-7 不变量未改动证据；
5. 测试命令与结果；
6. 六语 key 对账结果；
7. 白名单与禁止扫描结果；
8. 已知风险/回滚点。

完成后停在 lane，不要 commit，不要 push；Codex 会审计后处理。
