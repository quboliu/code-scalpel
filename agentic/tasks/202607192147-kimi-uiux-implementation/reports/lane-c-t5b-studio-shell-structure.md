# Lane C · T5-B Studio 壳结构改造报告

- 任务：T5-B「P27 壳结构」页面级改造（task 202607192147-kimi-uiux-implementation）
- 执行：Kimi Code（K3），本 lane 内完成代码 + 测试 + 报告；未触碰 T5-C/T5-D/T5-E
- 日期：2026-07-20（本地）

## 1. 变更清单（逐文件）

| 文件 | 变更 |
|---|---|
| `src/components/studio/StudioShell.tsx` | 响应式壳（<lg 单栏 + 底部 tab bar + T5-A ResponsivePaneDrawer）；桌面三栏改 `react-resizable-panels`（Group/Panel/Separator v4 API）+ 栏宽 localStorage 持久化（fail-open）；深链失效 toast（sonner，消费一次）；hideAi 跳过 `fetchStudioVisionCapability`；上传门控推导（`uploadEnabled` / `uploadDisabledReason`）；新增稳定 `data-testid`；新增导出 `STUDIO_SHELL_LAYOUT_KEY` / `STUDIO_SHELL_LAYOUT_KEY_NO_AI` / `readStudioShellLayout` / `writeStudioShellLayout`（测试稳定契约） |
| `src/components/studio/FileTree.tsx` | 新增 `uploadDisabledReason` prop：上传不可用时渲染禁用态按钮 + 说明文字（`studio-upload-button` / `studio-upload-disabled-reason` testid）；启用态按钮补 `data-testid="studio-upload-button"`；根宽度 `w-[264px]` → `w-full`（适配 resizable Panel 与移动抽屉，FileTree 唯一消费方是 StudioShell，已用 Grep 确认） |
| `src/components/studio/SpaceSwitcher.tsx` | 触发按钮常显 scope 徽标（`space-scope-badge`，个人/项目，走 `t('studio.shell.scope*')`）；触发按钮包 `ui/Tooltip`（`scopeTooltipPersonal/Project`），去掉原 `title` 避免双 tooltip；组件根部自带 `TooltipProvider` 兜底（app providers 已有，此处保证测试环境独立可渲染）；下拉/搜索/项目链接/Avatar 逻辑未动 |
| `messages/en.json` `zh.json` `zh-TW.json` `ja.json` `ko.json` `ru.json` | 各新增 `studio.shell` 子对象（11 个 key，六语同构，按字母序插入 `runVersion` 与 `status` 之间） |
| `src/__tests__/studio/studio-shell-responsive.test.tsx` | 新增 12 例：移动 tab bar/抽屉、hideAi 无 AI 入口、vision 门控、有效/失效深链、布局 key 读写与 fail-open 契约 |
| `src/__tests__/studio/shell-upload-gating.test.tsx` | 新增 4 例：personal 禁用+说明、codeset+allowUpload 走 `SpaceStudioStore.uploadFile`、readOnly+allowUpload 保持可用、hideAi 不请求 vision |
| `e2e/studio-st/COVERAGE.md` | 新增「S 组 · Studio 壳结构（T5-B）」登记表（S-SHELL-1..4，🔜，只登记不加 spec） |
| `agentic/tasks/202607192147-kimi-uiux-implementation/reports/lane-c-t5b-studio-shell-structure.md` | 本报告 |

## 2. 六项目标行为完成状态

### 2.1 StudioShell 响应式壳结构 —— ✅ 完成

- lg+ 保持三栏工作台（`Group orientation="horizontal"`，Panel assets/canvas/ai）；<lg 经 `useNarrowViewport()`（`matchMedia('(max-width: 1023px)')`，jsdom 无 matchMedia 时按桌面兜底）切单栏画布 + 底部 tab bar。
- 底部 tab bar：`studio-mobile-tabbar` + `studio-mobile-tab-assets/canvas/ai`；资产/AI 用 T5-A `ResponsivePaneDrawer`（side=left/right），overlay/ESC/focus trap 全部由 Dialog 原实现承担，零手写。
- `hideAi=true`：不渲染 AI tab、不渲染 AI drawer（`showAi` 门控，StudioShell.tsx 移动分支 `{showAi && (...)}`）；⌘L 快捷键添加 AI 引用原有 `!hideAi` 门控保持（StudioShell.tsx 键盘 effect，未改动该条件）。
- 稳定 testid：`studio-shell`（保留）、`studio-desktop-panels`（经 Group `id` prop，v4 会把 id 写为 data-testid）、`studio-mobile-tabbar`、`studio-mobile-tab-*`、`studio-separator-*`。
- 移动/桌面为**互斥渲染分支**（`if (narrowViewport) return ...`），不是 CSS 双副本：`AiPanel` 任意时刻只有一个实例，会话/流式状态无双实例风险。
- 证据：StudioShell.tsx `useNarrowViewport`、移动分支 return、桌面 Group return；测试 `studio-shell-responsive.test.tsx`「窄屏壳结构」2 例。

### 2.2 桌面栏宽可调与持久化 —— 完成（附环境降级说明）

- 桌面用 `react-resizable-panels` v4：`Group` + `Panel`（assets: defaultSize 264px/min 200px/collapsible 36px；canvas: min 320px；ai: defaultSize 360px/min 280px/collapsible 36px）+ `Separator`（1px 拖拽条，hover 高亮）。既有「折叠轨」交互保留：`Panel collapsible` + `panelRef.collapse()/expand()` 驱动。
- 持久化：`onLayoutChanged` → `writeStudioShellLayout(layoutKey, layout)`；首渲染惰性读 `readStudioShellLayout(layoutKey)` 作 `defaultLayout`（与 CanvasPane `readReaderPreferences` 同款惰性读惯例）。
- key：三栏 `cs:studio:shell-layout:v1`；hideAi 两栏 `cs:studio:shell-layout:v1:no-ai`（独立 key，不制造无效 AI panel 尺寸）。
- fail-open：read/write 均 try/catch，localStorage 不可用/内容损坏不抛错（测试 3 例覆盖：写入读回、独立 key、denied 时 fail-open、损坏 JSON）。
- 折叠态不写回（`assetsCollapsed || aiCollapsed` 时跳过持久化）。
- **降级说明（如实披露）**：`Group` 依赖 `ResizeObserver`；无此 API 的环境（含 jsdom）退化为原固定宽三栏（w-[264px]/w-[360px]），功能不缺失、仅无拖拽调宽。该分支同时为只读回归测试 `loadFailureNoOverwrite.test.tsx`（不可改）保持原 DOM 结构。

### 2.3 深链失效 toast —— ✅ 完成

- 树加载完成后消费 `pendingSelectRef`：目标存在 → 照旧 `setSelectedId`（有效深链行为未变）；不存在 → `toast.error(t('studio.shell.deepLinkNotFound'))`（sonner，仓库既有 toast 约定，已 Grep 确认 25 处 `from 'sonner'`）。
- `pendingSelectRef.current = null` 消费一次即清空：同一 pending 深链只提示一次，不随 render/reload 重复。
- 证据：StudioShell.tsx scope 切换 effect 的 `.then` 分支；测试「失效深链 toast 一次且仅一次」「有效深链选中且不弹 toast」。

### 2.4 hideAi 跳过 vision capability —— ✅ 完成

- vision effect 首行：`if (hideAi) { setVisionCapability({ available: false }); return }`，依赖数组 `[hideAi]`；hideAi=false 路径逐字保留（成功设 capability、catch 降级 unavailable）。
- 测试：`hideAi=true 不调用 fetchStudioVisionCapability`（responsive + upload-gating 各 1 例）、`hideAi=false 调用 1 次`。

### 2.5 SpaceSwitcher scope 可见性与 Tooltip —— ✅ 完成

- 触发按钮在空间名右侧常显 `space-scope-badge` 徽标：`t('studio.shell.scopePersonal')`（个人/Personal）/ `t('studio.shell.scopeProject')`（项目/Project）。
- `ui/Tooltip` + `TooltipTrigger asChild` 包触发按钮，`TooltipContent` 给 `scopeTooltipPersonal/Project` 解释文案；原 `title={currentName}` 移除（避免原生 + Radix 双 tooltip）。
- 下拉头块、空间列表、搜索、项目链接、SpaceAvatar/LangChip 逻辑全部未动。

### 2.6 上传门控更诚实 —— ✅ 完成

- StudioShell 推导：`uploadEnabled = allowUpload && store instanceof SpaceStudioStore`；personal scope 且不可用时传 `uploadDisabledReason = t('studio.shell.uploadDisabledPersonal')`。
- FileTree：有 `onUpload` → 启用态按钮（原样 + testid）；无 `onUpload` 但有 `uploadDisabledReason` → 禁用态按钮（disabled + title + 说明段落 `studio-upload-disabled-reason`）；两者皆无 → 不渲染（原默认）。
- readOnly + allowUpload 的 Space 场景：`store instanceof SpaceStudioStore` 为 true → 上传保持可用（readOnly 不参与门控）。
- 测试 3 例：personal 禁用+说明、codeset+allowUpload 点击文件输入触发 `uploadFile(file, null)`、readOnly+allowUpload 入口可用。

## 3. 数据安全不变量未触碰说明

以下逐行未改（git diff 可证，StudioShell.tsx 的 diff hunks 不含这些区域）：

- `loadFailedRef` 声明与全部读写点（commit 闸门、加载 effect、reloadContent）
- `persistContent`（含 D6 闸门注释与 console.warn）
- `commit`（含 D-7 同步清空、D6 禁写闸门、ai-stream 不落库 D-3 语义及全部注释）
- 选中文件内容加载 effect（leafId/store 依赖、`commit('', 'external')`、catch → `load-error`）
- `onStreamSource` / `flushSave` / `saveNow` / `reloadContent`
- D-1 / D-3 / D-7 相关注释与行为（AiPanel、streaming snapshot 均未触碰）

回归钉 `loadFailureNoOverwrite.test.tsx`（D6）2 例绿，行为等价性由测试佐证。

## 4. 测试命令与结果

```
npm run test -- src/__tests__/studio/studio-shell-responsive.test.tsx \
  src/__tests__/studio/shell-upload-gating.test.tsx \
  src/__tests__/studio/loadFailureNoOverwrite.test.tsx \
  src/__tests__/hf/responsive-pane-drawer.test.tsx \
  src/__tests__/hf/pane-rail-chrome.test.tsx
→ Test Files 5 passed (5) / Tests 33 passed (33)

npm run typecheck → 0 error

npx eslint src/components/studio/StudioShell.tsx src/components/studio/FileTree.tsx \
  src/components/studio/SpaceSwitcher.tsx \
  src/__tests__/studio/studio-shell-responsive.test.tsx \
  src/__tests__/studio/shell-upload-gating.test.tsx
→ 0 error，2 warning（react-hooks/exhaustive-deps 'zh'，位于 onCreateDraft/onCreateFolder，
  为改动前既有警告，本次未触碰该依赖数组）

git diff --check → 无输出（clean）
```

未运行全量 gate / ST / build / dev server（按指示留给 Codex 验收）。

## 5. i18n 六语 key 对账

新增 `studio.shell.*` 11 个 key，六个文件 key 集合完全一致（均插入 `studio` 对象内 `runVersion` 与 `status` 之间）：

| key | zh | zh-TW | en / ja / ko / ru |
|---|---|---|---|
| `deepLinkNotFound` | 找不到链接指向的文件，可能已被移动或删除。 | 找不到連結指向的檔案，可能已被移動或刪除。 | The linked file could not be found... |
| `drawerAiTitle` | AI 助手 | AI 助手 | AI assistant |
| `drawerAssetsTitle` | 资产 | 資產 | Assets |
| `scopePersonal` | 个人 | 個人 | Personal |
| `scopeProject` | 项目 | 專案 | Project |
| `scopeTooltipPersonal` | 个人空间：你的私人草稿区，不绑定任何项目。 | 個人空間：你的私人草稿區，不綁定任何專案。 | Personal space: ... |
| `scopeTooltipProject` | 项目空间：当前 codeset 项目的文件区。 | 專案空間：目前 codeset 專案的檔案區。 | Project space: ... |
| `tabAi` | AI | AI | AI |
| `tabAssets` | 资产 | 資產 | Assets |
| `tabCanvas` | 画布 | 畫布 | Canvas |
| `uploadDisabledPersonal` | 个人空间暂不支持上传文件。 | 個人空間暫不支援上傳檔案。 | Uploads aren't available... |

ja/ko/ru 按任务许可与目标文件现状（该区域本即英文占位）使用英文文案，key 无缺失。组件内新增文案（toast、tab label、drawer title、徽标、tooltip、disabled reason）全部走 `t('studio.shell.*')`，无新增硬编码英文默认；FileTree「上传文件」等既有 zh/en 分支文案属旧文案，未动。

## 6. ST/COVERAGE 登记说明

`e2e/studio-st/COVERAGE.md` 新增「S 组 · Studio 壳结构（T5-B）」：S-SHELL-1（窄屏 tab bar + 抽屉）、S-SHELL-2（桌面调宽 + 持久化恢复 + no-ai key）、S-SHELL-3（失效深链 toast）、S-SHELL-4（hideAi/上传门控），全部 🔜 只登记，未新增 Playwright spec（按指示本批默认不加 e2e）。

## 7. 越界 / 失败 / 绕开项披露

- **读范围扩大（均已事先声明）**：
  1. `node_modules/react-resizable-panels`（dist 类型声明与 bundle 片段）——任务提示假设的 `PanelGroup/PanelResizeHandle/autoSaveId` 是旧版 API，仓库实际为 v4.11.1（`Group/Panel/Separator`、`defaultLayout/onLayoutChanged`），必须核对真实 API 才能落地；同时确认其依赖 `ResizeObserver` 及 `data-testid` 由 `id` prop 生成两个行为。
  2. 全仓 Grep `from 'sonner'`（25 处）确认 toast 调用约定，未打开任何未列文件全文。
  3. 全仓 Grep FileTree 消费方（仅 StudioShell）以安全修改其根宽度。
- **设计偏差**：布局持久化未用 v4 的 `useDefaultLayout`，改为自管 read/write（原因：key 必须 task-specific 且 hideAi 需独立两栏 key，自管更直接且可在测试中做稳定契约断言）。
- **测试环境适配**：`SpaceSwitcher` 根部自带 `TooltipProvider`（app providers 本已有，属冗余兜底）——否则不可修改的只读回归测试（无 provider 包装）会因 Radix 上下文缺失而红；两个新测试文件内补 `ResizeObserver` 空实现以走真实 Group 渲染路径。
- **失败与修复过程**：首轮 14 例失败（TooltipProvider 缺失 ×2、jsdom 无 ResizeObserver ×12、Group 的 data-testid 被 id 覆盖 ×2、mock 类构造器签名 ×1），已逐项修复至 33/33 绿；无遗留红。
- 其余：无。
