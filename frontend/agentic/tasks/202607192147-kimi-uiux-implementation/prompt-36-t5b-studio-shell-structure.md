# T5-B Studio 壳结构改造（Kimi K3 执行提示）

Model/task: 使用 Kimi Code K3 主导实现 T5-B「P27 壳结构」页面级改造。Codex 会在你完成后独立审计、复跑测试和决定是否接纳。你必须在本 lane 内完成代码、测试和报告；不要进入 T5-C/T5-D/T5-E。

## 当前事实

- 当前分支基线来自 `feat/202607192147-kimi-uiux-implementation` 的最新集成提交。
- T5-A 已由早前 `foundation-chrome` 批次交付，并已在当前集成分支存在：
  - `src/components/hf/ResponsivePaneDrawer.tsx`
  - `src/components/hf/PaneRailChrome.tsx`
  - 对应测试 `src/__tests__/hf/responsive-pane-drawer.test.tsx`、`src/__tests__/hf/pane-rail-chrome.test.tsx`
- 复验结果：T5-A 两个 hf 测试文件 15 tests 已通过。因此本批必须消费这些组件，严禁重新新建/重写 T5-A。
- 当前仓库没有 `src/components/ui/resizable.tsx`；`package.json` 已有 `react-resizable-panels` 依赖。本批可以直接从 `react-resizable-panels` 导入 `PanelGroup` / `Panel` / `PanelResizeHandle`，不要新增 shadcn resizable wrapper。
- `src/components/ui/tooltip.tsx` 已存在，且 app providers 已提供 `TooltipProvider`；`SpaceSwitcher` 可直接消费 `Tooltip` / `TooltipTrigger` / `TooltipContent`。

## 严格读范围

只能读取以下路径：

- `src/components/studio/StudioShell.tsx`
- `src/app/(dashboard)/studio/page.tsx`
- `src/components/studio/FileTree.tsx`
- `src/components/studio/SpaceSwitcher.tsx`
- `src/components/studio/CanvasPane.tsx`（只读，理解 props，不要修改）
- `src/components/studio/AiPanel.tsx`（只读，理解 props，不要修改）
- `src/components/hf/ResponsivePaneDrawer.tsx`
- `src/components/hf/PaneRailChrome.tsx`
- `src/components/ui/tooltip.tsx`
- `src/components/ui/button.tsx`
- `src/components/ui/tabs.tsx`
- `src/lib/studio/getStore.ts`
- `src/lib/studio/scope.ts`
- `src/lib/studio/spaceStore.ts`
- `src/lib/studio/capabilities.ts`
- `src/lib/i18n.tsx`
- `src/__tests__/studio/loadFailureNoOverwrite.test.tsx`
- `src/__tests__/hf/responsive-pane-drawer.test.tsx`
- `src/__tests__/hf/pane-rail-chrome.test.tsx`
- `e2e/studio-st/COVERAGE.md`
- `scripts/gate.sh`
- `package.json`
- `messages/en.json`
- `messages/zh.json`
- `messages/ja.json`
- `messages/ko.json`
- `messages/ru.json`
- `messages/zh-TW.json`

若你认为必须读取其它文件，先在终端总结里明确说“需要扩大读范围：<路径> + 原因”，不要自行读取。

## 严格写范围

只能写以下路径：

- `src/components/studio/StudioShell.tsx`
- `src/components/studio/FileTree.tsx`
- `src/components/studio/SpaceSwitcher.tsx`
- `messages/en.json`
- `messages/zh.json`
- `messages/ja.json`
- `messages/ko.json`
- `messages/ru.json`
- `messages/zh-TW.json`
- `src/__tests__/studio/studio-shell-responsive.test.tsx`
- `src/__tests__/studio/shell-upload-gating.test.tsx`
- `e2e/studio-st/COVERAGE.md`
- `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t5b-studio-shell-structure.md`

禁止修改其它文件，包括但不限于 `CanvasPane.tsx`、`AiPanel.tsx`、`src/components/hf/*`、`src/components/ui/*`、`package.json`、lockfile、Docker、脚本、后端、main 分支。

## 禁止事项

- 不要启动/停止 dev server；不要触碰 `:3000`；不要部署；不要 Docker；不要访问外网；不要调用子 agent。
- 不要使用 `--auto` / `--yolo` / `--plan`。
- 不要运行会修改依赖或 lockfile 的命令。
- 不要删除或弱化 Studio 数据安全不变量：
  - `loadFailedRef`
  - `persistContent`
  - `commit`
  - 选中文件内容加载 effect
  - `onStreamSource`
  - `flushSave`
  - D-1 / D-3 / D-7 相关注释与行为
- 不要把隐藏的 CSS-only 桌面/移动副本同时挂载两个 `AiPanel`。AI 面板有会话/流式状态，移动/桌面必须通过视口判断或其它安全方式避免双实例常驻。
- 不要把 `hideAi` 场景继续请求 `fetchStudioVisionCapability()`。
- 不要把 T5-C 内容件混进来：本批不做 FileTree role=tree/treeitem/roving tabindex，不做 CommandPalette `?` 帮助浮层，不做 mode tabs 方向键，不做 aiBusy 细化。
- 不要把 T5-D Space 页面独有工作混进来：本批不加 `toolbarActions`，不改 Lexicon，不做 readOnly 横幅。

## 目标行为

完成 T5-B 的以下 6 项：

1. `StudioShell` 响应式壳结构：
   - `lg` 及以上保持三栏工作台。
   - `<lg` 单栏主画布，底部 tab bar 提供「资产 / 画布 / AI」入口。
   - 资产与 AI 在移动端通过 T5-A `ResponsivePaneDrawer` 展示，不手写 overlay/focus trap/ESC。
   - `hideAi=true` 时不显示 AI tab、不挂载 AI drawer、不允许快捷键添加 AI 引用。
   - 给主结构、tab、drawer trigger 加稳定 `data-testid`，便于测试。

2. 桌面栏宽可调与持久化：
   - 桌面用 `react-resizable-panels` 实现资产栏、画布、AI 栏宽调整。
   - 将 layout 保存到 `localStorage`，key 必须 task-specific，例如 `cs:studio:shell-layout:v1`。
   - `hideAi=true` 时只保存/读取资产+画布布局，不制造无效 AI panel。
   - localStorage 不可用时 fail-open，不抛错。

3. 深链失效 toast：
   - `/studio?doc=<id>` 或 `?space=<projectId>&path=<id>` 树加载后找不到目标时，给用户 toast。
   - toast 文案走 `messages/*.json` 新 key，六语 key 集合同构。
   - 不要在每次 render/reload 重复吐司；同一个 pending 深链只提示一次。
   - 不改变现有有效深链行为。

4. `hideAi` 跳过 vision capability：
   - `hideAi=true` 时不调用 `fetchStudioVisionCapability`，并保持 `visionCapability.available=false`。
   - `hideAi=false` 时行为保持原样：成功设置 capability，失败降级 unavailable。

5. `SpaceSwitcher` scope 可见性与 Tooltip：
   - 触发按钮除空间名外，持续显示当前 scope kind 的轻量文案或徽标（例如 Personal / Project，中文为「个人 / 项目」）。
   - 用 `ui/Tooltip` 为触发按钮提供解释，不要自造 tooltip。
   - 保持原下拉行为、搜索、项目链接和 Avatar 逻辑不变。

6. 上传门控更诚实：
   - `FileTree` 里上传按钮应有明确 disabled/说明能力，而不是只靠是否传 `onUpload`。
   - `StudioShell` 需要推导：
     - personal scope：上传不可用，并在 UI 明示（本批只需禁用/说明，不要求实现个人空间上传）。
     - codeset scope 且 `allowUpload=true` 且 store 是 `SpaceStudioStore`：上传可用。
     - readOnly + allowUpload 的 Space 场景保持可上传。
   - 测试要证明 personal disabled、codeset enabled、hideAi 不触发 vision。

## i18n 要求

- 新增文案必须在 `messages/en.json`、`messages/zh.json`、`messages/ja.json`、`messages/ko.json`、`messages/ru.json`、`messages/zh-TW.json` 保持 key 集合同构。
- 非 zh 语言如果当前文件大量英文占位，可先用英文，但 key 不得缺失。
- 不要在组件里新增硬编码英文默认；按钮 title、aria-label、toast、tab label、disabled reason 均走 `t('studio....')` 或现有 `zh` 分支仅限已有旧文案迁移。

## 测试要求

新增并通过：

- `src/__tests__/studio/studio-shell-responsive.test.tsx`
  - 覆盖移动底部 tab/触发按钮存在、`hideAi=true` 不出现 AI tab/drawer 入口。
  - 覆盖 `hideAi=true` 不调用 `fetchStudioVisionCapability`，`hideAi=false` 调用。
  - 覆盖有效/无效深链：有效目标选中；无效目标调用 toast error 且不重复。
  - 覆盖 desktop resizable layout 会读取/写入 localStorage（可以用 `PanelGroup` 的 `onLayout` 或稳定契约断言）。

- `src/__tests__/studio/shell-upload-gating.test.tsx`
  - personal scope 上传按钮禁用并显示说明。
  - codeset scope + `allowUpload=true` 上传按钮可用且触发 `SpaceStudioStore.uploadFile` 路径。
  - `readOnly=true + allowUpload=true` 不隐藏上传入口。

回归并通过：

- `src/__tests__/studio/loadFailureNoOverwrite.test.tsx`
- `src/__tests__/hf/responsive-pane-drawer.test.tsx`
- `src/__tests__/hf/pane-rail-chrome.test.tsx`

允许你运行：

- `npm run test -- src/__tests__/studio/studio-shell-responsive.test.tsx src/__tests__/studio/shell-upload-gating.test.tsx src/__tests__/studio/loadFailureNoOverwrite.test.tsx src/__tests__/hf/responsive-pane-drawer.test.tsx src/__tests__/hf/pane-rail-chrome.test.tsx`
- `npm run typecheck`
- `npx eslint src/components/studio/StudioShell.tsx src/components/studio/FileTree.tsx src/components/studio/SpaceSwitcher.tsx src/__tests__/studio/studio-shell-responsive.test.tsx src/__tests__/studio/shell-upload-gating.test.tsx`
- `git diff --check`

不要运行全量 gate、ST、build 或 dev server；Codex 会在验收阶段处理更重门禁。

## e2e/ST 登记

- 本批改动涉及 `src/components/studio`，必须更新 `e2e/studio-st/COVERAGE.md`，在合适分组登记 T5-B 壳结构 smoke 覆盖需求。
- 只登记，不新增 Playwright 用例，除非你能在写范围内完成且不需要启动服务；本批默认不新增 e2e spec。

## 报告要求

写 `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t5b-studio-shell-structure.md`，必须包含：

1. 变更清单（逐文件）。
2. 6 项目标行为逐项完成状态和源码证据。
3. 数据安全不变量未触碰说明。
4. 测试命令与结果。
5. i18n 六语 key 对账。
6. ST/COVERAGE 登记说明。
7. 越界/失败/绕开项披露；如果没有，写“无”。

## 自检

结束前必须执行并在终端摘要中报告：

- `git status --short`
- `git diff --name-only`
- `git diff --check`
- placeholder 扫描：`rg -n "TODO|TBD|PLACEHOLDER|待补|同上|后续再说" <本批写范围>`
- 写范围审计：确认 diff 只包含严格写范围文件。

终端最后用短摘要列出：实际改了哪些文件、跑了哪些测试、是否有失败、Kimi session id、是否需要 Codex 介入。
