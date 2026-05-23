# 返工任务（轮 1）：修 9 个阻塞

三方评审已合并落盘在 `docs/change/202605221327-space-module-redesign/_review-consolidated.md`，结论「不可合入」。本轮**严格按下列编号顺序**修阻塞 A1–A9。

## 铁律

1. 不切分支、不碰 main、不 `git push`、**不 `git commit`**。
2. 不修改 `draw` 模块、不修改 `MarkdownView`、不修改 `_components/outline`、`_components/states`。
3. 不要读 `03-design.md`/`_review-consolidated.md`/`_review-*-raw.md`（已自包含）。需要看具体代码时按下方 file:line 直接定位。
4. Go 工具链在 `/usr/local/go/bin`：`export PATH=$PATH:/usr/local/go/bin` 后用 `go build ./...`。
5. 完成后跑 `cd web/app && npx tsc --noEmit` + `go build ./...`，零错误才算合格。

## 9 个阻塞修复

### A1 给前端接上保存触发器
- 文件：`web/app/src/app/(dashboard)/codesets/[id]/space/_components/workspace/SpaceToolbar.tsx`、`_components/SpaceShell.tsx`
- 改 1：`SpaceToolbar` 在右侧操作组（`SaveStatus` 旁边）加 `<Button size='sm' variant='default' onClick={onSave} disabled={!dirty || saving}>保存</Button>`。从 props 多接 `onSave: () => void`。
- 改 2：`SpaceShell` 从 `useSpaceFile()` 取 `save`，把 `onSave={save}` 传给 `SpaceToolbar`。
- 改 3：`SpaceShell` 加全局键盘监听：mount 时 addEventListener 'keydown'，`(e.ctrlKey || e.metaKey) && e.key === 's'` → `e.preventDefault()` + `save()`；卸载时移除。
- 改 4：`_hooks/use-space-file.ts` 加 debounce autosave：内部 useEffect 监听 draft 变化，1500ms 防抖后若 `dirty && !saving` 调 saveMutation。注意：仅当文件 `editableTextKinds` 包含其 kind 时启用（避免对二进制图片乱触发）。

### A2 前端 DELETE/rename 传 expected_revision_id
- 文件：`_components/SpaceShell.tsx:170-189`、`_hooks/use-space-tree.ts`、`web/app/src/lib/api.ts`
- 现状：`renameItem({ fromPath, toPath })` / `deleteItem(path)` 没传版本号。`api.space.delete/rename` 签名已经支持 `expectedRevisionId`。
- 改：在 SpaceShell 里通过 `useSpaceFile(projectId, selectedPath)` 拿到 `revisionId`（如果活动文件是被操作目标），传入 rename/delete 调用。对非活动文件（操作其它树节点），可省略 revisionId（视为客户端无版本约束）。
- 改 mutation 函数（在 use-space-tree 里 `renameItem`/`deleteItem` 包装）签名增加可选 revisionId 参数。
- 收到 409 时（`error.message` 含 `space_conflict`），用 `toast.error('文件已被他人修改，刷新后再试')`。

### A3 文件树拖拽移动 DnD
- 文件：`_components/sidebar/SpaceTreeNode.tsx`、`SpaceTree.tsx`、`SpaceShell.tsx`
- 改：SpaceTreeNode 给文件节点加 `draggable`、`onDragStart={e => e.dataTransfer.setData('text/plain', node.path)}`；目录节点加 `onDragOver={e => e.preventDefault()}` + `onDrop={e => { e.preventDefault(); const from = e.dataTransfer.getData('text/plain'); if (from && from !== node.path) onMove?.(from, node.path) }}`。
- SpaceShell 实现 `onMove(from, targetDir)`：`const to = \`${targetDir}/${basename(from)}\`; await renameItem({ fromPath: from, toPath: to, expectedRevisionId })`。

### A4 空 drawio / d2 注入 defaultSource
- 文件：`_components/editors/DiagramEditor.tsx:120,153`、参考 `_lib/diagram-adapter.ts:100`
- drawio 分支：渲染 DrawIoCanvas 前：`const initialDraft = draft.trim() ? draft : normalizeDiagramSource('drawio', '')`，传 initialData={initialDraft}。
- d2 分支：传给 PreviewPanel 的 source 同样过 normalizeDiagramSource。
- 注意 normalizeDiagramSource 已存在；不要重复实现。

### A5 上传到目录路径拼接
- 文件：`_components/SpaceShell.tsx:144-149`
- 现状：`api.space.upload(projectId, file, parentPath)` —— parentPath 当成完整 path 了。
- 改：`const target = parentPath ? \`${parentPath}/${file.name}\` : file.name; await api.space.upload(projectId, file, target)`。

### A6 MarkdownEditor split↔live 同步
- 文件：`_components/editors/MarkdownEditor.tsx:42-44`
- 现状：`useEffect(() => { editor.children = parseMarkdownToValue(editor, content) }, [editor, content])` —— 用 content。
- 改：把依赖改为 `[editor, draft]`，初始化用 `draft`。这样 split 改 draft → 切到 live → Plate 看到的是 draft（最新草稿）。
- 注意：编辑器实例是 useRef，跨 mode 切换不变；deps 改 draft 后会在切回 live 时重新灌入 draft，避免编辑被回退。

### A7 Markdown 往返 golden test
- 新建：`web/app/src/__tests__/space/markdown-roundtrip.test.ts`
- 框架：项目用的应该是 Jest（参考其它 `__tests__/lib/*.test.ts`）。
- 思路：
  ```ts
  import { createSpacePlateEditor, parseMarkdownToValue, valueToMarkdown } from '@/app/(dashboard)/codesets/[id]/space/_lib/markdown'

  const cases = [
    '# Title\n\nparagraph',
    '## Sub\n\n- a\n- b\n- c',
    'Bold: **bold**, italic: *italic*, code: `inline`',
    '```ts\nconst x = 1\n```',
    '[link](https://x)',
    '> quote\n> two lines',
    // hr / numbered list 各一例
  ]

  for (const md of cases) {
    test(`roundtrip: ${md.slice(0,30)}`, () => {
      const editor = createSpacePlateEditor()
      const value = parseMarkdownToValue(editor, md)
      const out = valueToMarkdown(editor, value)
      // 容忍一些 whitespace 差异，断言核心语义保留
      expect(out.trim()).toContain(md.split('\n')[0].trim().replace(/^#+\s/, ''))  // 例如标题文字保留
    })
  }
  ```
  断言不必逐字符相等（plate-markdown 会做轻度规范化），关键是**关键符号都保留**：标题级别、列表项数、强调文字、代码块语言、链接 URL。golden 比较取 `md → value → md → value → md` 的稳定不动点也行。

### A8 04-verification.md
- 新建：`docs/change/202605221327-space-module-redesign/04-verification.md`
- 内容：按 03 第十一章测试清单逐项记录：
  - 构建：`go build ./...` 结果、`tsc --noEmit` 结果、`npm run build` 结果（若跑了）。
  - 后端测试：A7 golden test 结果、是否补了 service_test.go（B2 若做了一并记）。
  - 症状级验证：本轮还**没**实际启动服务对七类文件操作；如实写「未做」+ 列出待跑用例。
  - 失败/未做项必须明确列。

### A9 更新 05-delivery.md 反映实施状态
- 文件：`docs/change/202605221327-space-module-redesign/05-delivery.md`
- 现状第 7 行写「本轮性质：设计任务（不含代码改动）」—— 已与 commit 7bf64b9、d311656 矛盾。
- 改：在文档末尾追加「实施闭环增量」章节，列出已落地 commits、对照 A1-A9 修复状态、剩余待办（B 系列）、当前可发布性结论。原设计闭环结论保留（设计本身是闭环的），增量部分单列。

## 收尾

- 跑 `cd web/app && npx tsc --noEmit`：零错误。
- 跑 `export PATH=$PATH:/usr/local/go/bin && go build ./...`：零错误。
- 跑 `cd web/app && npx jest --testPathPattern='space/markdown-roundtrip'`（或项目实际的 test 命令），golden 通过。
- 完成后输出一段总结：A1–A9 哪些完成、哪些受阻、tsc/go build/test 结果。

**禁止**：读 03-design.md / 评审原文 / 写新组件、`git commit`、改 draw 模块、改 _hooks 之外的现有文件除非本 prompt 明示。
