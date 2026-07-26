# T5-F Space 旧壳死代码清理报告（Lane C）

- 任务：P12 #4 Space 旧壳死代码清理（含 Codex 审计后的孤儿文件清理修正轮）
- 分支：`feat/202607192147-kimi-uiux-lane-c-t5f-space-dead-code`
- 执行：Kimi Code K3 主导；本报告由 K3 撰写，Codex 负责边界监督与复跑验收。

## 1. 最终删除清单（14 个文件 + 3 个空目录）

第一轮（旧壳本体）：

- `src/app/(dashboard)/codesets/[id]/space/_components/SpaceShell.tsx`
- `src/app/(dashboard)/codesets/[id]/space/_components/workspace/EditorPaddingControl.tsx`
- `src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceEditorHost.tsx`
- `src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceTabs.tsx`
- `src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceToolbar.tsx`
- `src/app/(dashboard)/codesets/[id]/space/_hooks/use-stored-padding.ts`

修正轮（SpaceShell 依赖链孤儿，引用扫描确认链外零消费者后删除）：

- `src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-tabs.ts`（仅曾被 SpaceShell 引用）
- `src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-file.ts`（仅曾被 SpaceShell 引用；修正轮前全仓仅剩注释提及）
- `src/app/(dashboard)/codesets/[id]/space/_hooks/use-space-tree.ts`（仅曾被 SpaceShell 引用）
- `src/app/(dashboard)/codesets/[id]/space/_components/outline/space-outline.tsx`（仅曾被 SpaceShell 引用）
- `src/app/(dashboard)/codesets/[id]/space/_components/sidebar/SpaceSidebar.tsx`（仅曾被 SpaceShell 引用）
- `src/app/(dashboard)/codesets/[id]/space/_components/sidebar/SpaceTree.tsx`（仅 sidebar 链内部引用）
- `src/app/(dashboard)/codesets/[id]/space/_components/sidebar/SpaceTreeNode.tsx`（仅 sidebar 链内部引用）
- `src/app/(dashboard)/codesets/[id]/space/_lib/path.ts`（仅被上述已删的 use-space-tabs / use-space-tree / SpaceSidebar / SpaceTreeNode 引用，链删除后零消费者）

空目录 `_components/workspace/`、`_components/outline/`、`_components/sidebar/` 已随文件删除移除（Git 不记录空目录）。

## 2. 仅注释修改的文件（5 个，零行为改动）

- `src/app/(dashboard)/codesets/[id]/layout.tsx`：旧注释说 "SpaceShell 内的 aside/section/editor"，改为当前事实 `SpaceStudioView`（StudioShell 只读壳）。
- `src/app/(dashboard)/codesets/[id]/space/page.tsx`：旧壳注释由"退役"微调为"已删除"。
- `src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx`（仅注释）：
  - `isLoading` prop 注释不再说 "SpaceEditorHost wires this in"，改为"由宿主从文件加载状态接入（原 SpaceEditorHost + use-space-file，该宿主已删除）"。
  - padding 注释改为保守事实：`--space-editor-pad-x` 若宿主提供则生效，否则回退默认 12px（原写入方 SpaceShell/EditorPaddingControl 已随旧壳删除）。
  - live 模式历史排障注释中 "draft lives in use-space-file" 改为过去式并标注该 hook 已删除（修正轮）。
- `src/app/(dashboard)/codesets/[id]/space/_lib/file-kind.ts`：不再说 "SpaceEditorHost routes it through DiagramEditor"，改为"diagram kinds are rendered through DiagramEditor"。
- `src/lib/api/types/space.ts`：两处注释去掉对已删文件的点名——`SpaceItem` 注释调用点由 "SpaceShell.tsx、spaceStore.ts" 改为 "如 spaceStore.ts"；`SpaceContentResponse` 注释由 "use-space-file.ts / spaceStore.ts" 改为 "spaceStore.ts 等调用点"（修正轮）。

## 3. 保留的活跃文件及确切消费者

- `space/_components/editors/**`（CsvEditor、ImageViewer、MarkdownEditor、CsvGrid、DiagramEditor 等全部保留）：
  - `src/components/studio/CanvasPane.tsx:34-35` 生产 import `CsvEditor`、`ImageViewer`（CanvasPane.tsx:639/642 实际渲染）；
  - `src/__tests__/space/markdown-live-render.test.tsx` import `MarkdownEditor`；
  - `src/__tests__/space/csv-grid-interaction.test.tsx` import `CsvGrid`；
  - `src/__tests__/studio/canvas-pane-mode-tabs.test.tsx:34-35` mock `CsvEditor`/`ImageViewer`。
  - 因此旧计划"删除整个 editors/"在当前集成分支不成立，本批未动其任何行为代码。
- `space/_hooks/use-space-collab.ts`：保留，被 kept `editors/MarkdownEditor.tsx:23` import（`SpaceCollabHandle` 类型）。
- `space/_components/states/space-states.tsx`：保留，被 kept `editors/DiagramEditor.tsx:10` import（`SpaceErrorState`）。
- `space/_components/lexicon/SpaceLexiconPanel.tsx`：保留，被 `SpaceStudioView.tsx:13` import（SpaceStudioView.tsx:111/127 实际渲染）。
- `space/_lib/file-kind.ts`：保留（仅注释改动），被 kept `_lib/diagram-adapter.ts` 等引用。
- `space/_lib/csv.ts`、`_lib/csv-state.ts`、`_lib/diagram-adapter.ts`、`_lib/markdown.ts`、`_lib/markdown-components.tsx`：按边界要求保留，未动。

## 4. import 图审计结论

- `SpaceShell`：无生产 import（仅自身与注释命中）→ 已删。
- `workspace/` 四文件：仅被 `SpaceShell.tsx` 引用（SpaceToolbar 内部引用 EditorPaddingControl）→ 已删。
- `use-stored-padding.ts`：真实导出为 `useStoredEditorPaddingX` / `SPACE_EDITOR_PADDING_X_DEFAULT`（prompt 猜的 `useStoredPadding` 不存在），全仓零引用；其 docstring 声称的 ProfileCardReader 消费者已不存在 → 已删。
- 修正轮 8 文件：删除前逐一扫描，`useSpaceTabs`/`useSpaceFile`/`useSpaceTree`/`SpaceOutline`/`SpaceSidebar`/`SpaceTree`/`SpaceTreeNode`/`_lib/path` 的消费者全部位于本删除链内部（SpaceShell 或 sidebar/hooks 链），链外零生产或测试引用 → 全部删除。
- `space/page.tsx` 入口仅 import `SpaceStudioView`；`SpaceStudioView` 无任何旧壳/workspace/sidebar 符号引用。当前 Space 页面不依赖旧壳。

### 被当前源码事实修正的旧计划描述

- 旧计划"删除 `space/_components/editors/`"不成立：`editors/` 被 Studio CanvasPane 与两组测试活跃引用，本批一字未动（除 MarkdownEditor 注释）。
- prompt 猜测的 hook 导出名 `useStoredPadding` 不存在；真实导出 `useStoredEditorPaddingX`/`SPACE_EDITOR_PADDING_X_DEFAULT` 同样零引用，删除结论不变。
- 第一轮报告曾说 `use-space-tabs.ts` "不在允许删除清单内故保留为孤儿"；修正轮获得明确授权并在引用扫描确认后已将其与其余 7 个链内孤儿一并删除，该遗留说明作废。

## 5. 自检命令与结果（修正轮最终状态）

1. `git status --short --branch` → 在 `feat/202607192147-kimi-uiux-lane-c-t5f-space-dead-code`，改动仅为本批删除/注释/文档。
2. 删除符号复扫 `rg "SpaceShell|SpaceEditorHost|EditorPaddingControl|useStoredPadding|useStoredEditorPaddingX|SPACE_EDITOR_PADDING_X_DEFAULT" src` → 仅剩 3 处明确标注"已删除"的历史注释（page.tsx:7、MarkdownEditor.tsx:57/79）。
3. 删除符号复扫 `rg "useSpaceTabs|useSpaceFile|useSpaceTree|SpaceOutline|SpaceSidebar|sidebar/SpaceTree" src` → 仅剩 MarkdownEditor.tsx 两处历史注释（过去式、标注已删除）。
4. `rg "_lib/path|getBaseName|getParentPath|joinPathWithName|getSafeFileName" src` → 零匹配。
5. 活跃路径复扫：`CsvEditor`/`ImageViewer`（CanvasPane + 测试 mock）、`MarkdownEditor`（space 测试）、`useSpaceCollab`/`SpaceCollabHandle`（use-space-collab.ts 定义 + MarkdownEditor.tsx:23 import）、`space-states`（DiagramEditor.tsx:10 import）→ 全部仍有活跃引用，未动。
6. `git diff --check` → 通过（无输出）。
7. `npm run test -- src/__tests__/space/markdown-live-render.test.tsx src/__tests__/space/csv-grid-interaction.test.tsx src/__tests__/studio/canvas-pane-mode-tabs.test.tsx` → **3 files / 10 tests 全部通过**。
8. `npm run typecheck` → 通过（tsc --noEmit 无输出）。
9. `npm run check`（lint + typecheck + 全量 Vitest）→ 通过，**194 files / 1071 tests 全部通过**。
10. `npm run build` → 通过，production build 成功。

## 6. 回滚方式

本批未 commit。回滚即：

```bash
git checkout -- "src/app/(dashboard)/codesets/[id]/space" src/lib/api/types/space.ts "src/app/(dashboard)/codesets/[id]/layout.tsx"
```

（删除的文件由 Git 恢复；5 个注释修改文件一并还原。）

## 7. 边界声明

- 未 commit / push / deploy / Docker / 服务启停，未触碰 `:3000`。
- 未切换或修改 `main`，未 rebase，未 force push。
- 未使用 subagent / 子代理。
- 未删除或修改 `space/_components/editors/**` 与 `src/components/studio/editors/**` 的行为代码；未修改 `CanvasPane.tsx`、`SpaceStudioView.tsx`、`StudioShell.tsx`、`use-space-collab.ts`、`space-states.tsx`；未改任何测试；未新增依赖；未实现 T6/T7/T9。
