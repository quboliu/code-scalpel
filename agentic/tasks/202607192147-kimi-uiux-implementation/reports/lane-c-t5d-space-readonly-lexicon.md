# T5-D Space 只读页与 Lexicon 精修 — Lane C 实现报告

- 任务：T5-D（task 202607192147，kimi-uiux lane C）
- 分支：`feat/202607192147-kimi-uiux-lane-c-t5d-space-readonly-lexicon`
- 执行者：Kimi Code K3（无 subagent / 无委派）
- 日期：2026-07-21

## 1. 实际修改文件

| 文件 | 变更 |
|---|---|
| `messages/zh.json` / `en.json` / `ja.json` / `ko.json` / `ru.json` / `zh-TW.json` | 新增 `studio.space.*`、`studio.lexicon.*`、`studio.fileTree.deleteConfirm*` 文案 |
| `src/components/studio/StudioShell.tsx` | 新增 `toolbarActions?: ReactNode` 扩展槽（桌面经 FileTree headerActions，窄屏画布上方工具条） |
| `src/components/studio/FileTree.tsx` | 新增 `headerActions?` 插槽；删除确认由行内 check/cancel 迁移到共享 `ConfirmDialog` |
| `src/app/(dashboard)/codesets/[id]/space/_components/SpaceStudioView.tsx` | 只读信息条升级（i18n）；Lexicon 触发器迁入 `toolbarActions`；窄屏经 `ResponsivePaneDrawer` 展示 Lexicon |
| `src/app/(dashboard)/codesets/[id]/space/_components/lexicon/SpaceLexiconPanel.tsx` | 容器化（`variant: sidebar/drawer` + `id`）；文案全面 i18n；close 按钮加可访问 label |
| `src/__tests__/space/space-studio-view.test.tsx` | 新增：Space 信息条 / 触发器 / 桌面 panel / 窄屏 drawer |
| `src/__tests__/studio/file-tree-delete-confirm.test.tsx` | 新增：删除确认对话框 4 条用例 |
| `src/__tests__/studio/studio-shell-responsive.test.tsx` | 扩展：toolbarActions 桌面 / 窄屏 / hideAi 3 条用例 |
| `e2e/studio-st/COVERAGE.md` | 登记 S-SPACE-1 ~ S-SPACE-5（只登记，不新增 spec） |

未修改任何范围外文件。

## 2. 各目标实现说明

### 3.1 只读信息条升级
- `SpaceStudioView` 的信息条改为 `studio.space.readOnlyTitle`（「项目空间 · 只读预览」）+ `studio.space.readOnlyHint`（「上传与删除仍是 Space 管理动作；内容编辑请在 Studio 中进行。」），全部走 `messages/*.json`，6 语言齐全（ja/ko/ru 沿用该文件现行的英文占位惯例，zh-TW 为繁体）。
- 保持亮色基础设计：`bg-gray-50/60` 浅色信息条 + emerald 图标，未引入暗色主基调。
- 信息条带 `data-testid="space-readonly-bar"`。

### 3.2 StudioShell `toolbarActions?` 扩展槽
- `StudioShellProps` 新增 `toolbarActions?: ReactNode`。
- 桌面（含无 ResizeObserver 退化路径）：经 FileTree 新增 `headerActions` 渲染在资产区 header 右侧（与折叠按钮同组），不挤压树搜索与上传入口；容器带 `data-testid="studio-toolbar-actions"`。
- 窄屏：画布上方新增一条工具条承载 `toolbarActions`，直接可达，不藏进资产抽屉；窄屏时 FileTree 内不重复渲染（同一 fileTree 元素在抽屉里，避免双实例）。
- Space 页 Lexicon 触发器已迁入该槽，带 `data-testid="space-lexicon-toggle"`、`aria-pressed`、`aria-controls="space-lexicon-panel"`、`aria-label`/`title`。

### 3.3 Lexicon 面板容器化与移动端抽屉
- `SpaceLexiconPanel` 新增 `variant: 'sidebar' | 'drawer'` 与 `id`：sidebar 保持桌面右侧 `w-[380px]` 栏；drawer 宽高交给容器（`ResponsivePaneDrawer`）。
- 窄屏：`SpaceStudioView` 用与 StudioShell 相同的 `(max-width: 1023px)` matchMedia 判定，经 `ResponsivePaneDrawer side="right"` 展示，关闭路径复用 Radix Dialog（ESC/overlay/关闭键）。
- 文案 i18n 覆盖：标题、统计（`termsCount` 带 `{count}` 插值）、搜索 placeholder（concept/symbol 两种）、scope filter（全部/项目/模块/文件）、entry type（概念/符号 + 分段开关 ariaLabel）、empty/emptyHint、loadFailed、noEvidence、close label、allDomains。
- 关闭按钮带 `aria-label` + `title`（`studio.lexicon.closeLabel`）。

### 3.4 FileTree 删除确认迁移
- 行内 check/cancel 已删除；`confirmDeleteId` 语义不变（同一时刻一个待删节点），现驱动共享 `ConfirmDialog`（`danger`，描述经 `studio.fileTree.deleteConfirmDescription` 含节点名 `{name}`）。
- 确认才调 `props.onDelete(node.id)`；ESC/overlay/取消键全部收敛到 `onCancel`，只关对话框。
- `Check`/`X` 图标导入随之移除；文件头注释同步更新。

### 3.5 ST 覆盖登记
- `e2e/studio-st/COVERAGE.md` 新增「S 组 · Space 只读页与 Lexicon（T5-D）」小节，登记 S-SPACE-1 ~ S-SPACE-5，状态均为 🔜（本批只登记）。

## 3. 关键不变量保持

- `StudioShell` 调用语义保持 `readOnly allowDelete allowUpload hideAi`（`SpaceStudioView.tsx`）。
- `onRequestEdit` 跳转 `/studio?space=<projectId>&path=<encoded path>` 逻辑逐字未动。
- `hideAi=true` 跳过 `fetchStudioVisionCapability` 的 effect 未改（测试钉住）。
- 上传门控（`uploadEnabled` / personal scope disabled + 说明）、`canDelete = readOnly ? allowDelete : true` 未改；`shell-upload-gating.test.tsx` 全绿。
- D-1 aiBusy 切文件、D-6 `loadFailedRef` 闸门、D-7 `persistContent`/`commit` 写路径、`readOnly` 下的 `saveNow`/`flushSave` 早退——均未触碰。
- T5-B/C 响应式壳、tablist、FileTree tree a11y、help、ErrorBoundary 未改架构；`studio-shell-responsive` / `studio-file-tree-a11y` / `studio-shell-help-busy` 等既有测试全绿。
- FileTree rename/move/reference/键盘树语义未动；删除入口显隐规则（`allowDelete`）与右键菜单项不变。
- 未删除 `SpaceShell.tsx`、`editors/`、`workspace/`、`use-stored-padding.ts`；未实现 T5-E/T5-F。

## 4. 测试命令与结果

| 命令 | 结果 |
|---|---|
| `git diff --check` | 通过（无空白错误） |
| `npm run test -- src/__tests__/studio/studio-shell-responsive.test.tsx src/__tests__/studio/shell-upload-gating.test.tsx src/__tests__/studio/studio-file-tree-a11y.test.tsx src/__tests__/studio/file-tree-delete-confirm.test.tsx src/__tests__/space/space-studio-view.test.tsx` | 5 文件 34 测试全部通过 |
| `npm run test -- src/__tests__/studio src/__tests__/space`（回归） | 18 文件 88 测试全部通过；输出中的 `boom: canvas` / `boom: ai panel` stack trace 来自既有 `studio-shell-help-busy.test.tsx` ErrorBoundary 测试的故意抛错噪音，测试结果为通过 |
| `npm run typecheck` | 通过，0 错误 |
| `npx eslint`（4 个修改组件 + 3 个测试文件） | 0 错误；2 个 warning 为 StudioShell `onCreateDraft`/`onCreateFolder` 的 `zh` 依赖既有告警（非本批引入，未触碰该逻辑） |
| `npm run test:st:smoke` | 通过，4/4（Codex 审计阶段补跑，见下） |

### Codex 独立审计补录（Kimi 交付后）

Kimi 交付时 `test:st:smoke` 因 lane 禁止起停服务未运行；Codex 在审计阶段对**已在运行的既有栈**完成以下验证，全部通过：

| 命令 / 检查 | 结果 |
|---|---|
| `git diff --check` | 通过 |
| 六语 JSON parse + `studio.space` / `studio.lexicon` / `studio.fileTree` key 对齐 | 通过 |
| 目标测试（同上 5 文件） | 5 files / 34 tests 通过 |
| 回归（`src/__tests__/studio` + `src/__tests__/space`） | 18 files / 88 tests 通过 |
| `npm run typecheck` | 通过，0 error |
| 定向 ESLint（4 个修改组件 + 3 个测试文件） | 0 error；2 warning 为 `StudioShell.tsx` 既有 `zh` dependency warning |
| `npm run lint` | 通过，0 error；仅既有 warnings |
| `curl -sf http://localhost:8080/ready` / `curl -sf http://localhost:3000/studio` | 通过（仅探测既有 endpoint，未启动/停止任何服务） |
| `npm run test:st:smoke` | 4/4 通过 |
| `npm run build` | 通过；production build compiled successfully，34/34 static pages generated |

说明：本 lane（Kimi）全程未启动/停止服务、未触碰 `:3000`；上述 ready 探测与 ST smoke 均为 Codex 对既有运行栈的只读/测试操作。

## 5. 已知风险 / 回滚方式

- 风险低：改动集中在展示层与文案；唯一的交互行为变化是删除确认由行内变为模态对话框（可发现性更好，且为任务要求）。
- ja/ko/ru 的 `studio.space`/`studio.lexicon` 文案目前为英文（与这三个文件大量既有英文占位一致），后续本地化批次可补齐。
- 窄屏 Lexicon 抽屉依赖 `ResponsivePaneDrawer`（T5-A 既有件），桌面 sidebar 路径与抽屉路径共享同一面板组件，行为分叉仅容器。
- 回滚：`git checkout -- <上述文件>` 逐文件还原即可；无 schema / 配置 / 依赖变更，无数据迁移。

## 6. 未完成项

- 无。本批所有目标（3.1–3.5、测试要求 5 组）均已完成并验证；交付时唯一未跑的 `test:st:smoke` 已由 Codex 审计补跑并 4/4 通过（见第 4 节补录）。
