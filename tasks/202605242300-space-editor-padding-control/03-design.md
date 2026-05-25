# 方案设计

## 总体架构

```text
┌─ SpaceShell ────────────────────────────────────────────────────┐
│  state: editorPaddingX (0-80, default 12)                       │
│  effect: 启动时从 localStorage 读、变化时写                       │
│  inject: <section style={{ '--space-editor-pad-x': `${px}px` }}>│
│   ├ <SpaceToolbar showPadding={fileKind==='markdown'}            │
│   │     paddingX onPaddingXChange>                               │
│   │   └ <EditorPaddingControl value onChange>                    │
│   │       └ button (toggle popover)                              │
│   │       └ popover panel: <input type="range"> + 数值           │
│   └ <MarkdownEditor>  // padding 通过 CSS var 继承               │
└─────────────────────────────────────────────────────────────────┘
```

## 候选方案对比

### 方案 A：CSS variable 注入到祖先 + 子代 inline style 用 var()

```css
.space-editor-pad-x {
  padding-left: var(--space-editor-pad-x, 12px);
  padding-right: var(--space-editor-pad-x, 12px);
}
```

或直接 inline `style={{ paddingInline: 'var(--space-editor-pad-x, 12px)' }}`。

**优点**：一次注入全树继承；不需要 prop 透传；运行时高效。
**缺点**：CSS variable 在 Plate `PlateContent` 等第三方组件上需要确认它接受 style prop。

### 方案 B：props drilling，padding 数值层层往下传

`SpaceShell → SpaceToolbar / SpaceEditorHost → MarkdownEditor → MarkdownLiveBody → PlateContent`

**优点**：完全类型安全，无 CSS magic。
**缺点**：每层都要改接口；新文件类型再加编辑器又得改一遍。

### 方案 C：React Context

`SpaceShell` provide → MarkdownEditor consume。

**优点**：避免 drilling，类型安全。
**缺点**：需要新 context 文件 + provider；为单一标量值开 context 略重。

## 选择：方案 A（CSS variable）

理由：

1. padding 是天然的 CSS 状态，CSS variable 是它的"自然语言"
2. 未来扩展 CSS pad-y、max-width 等都用同一机制，不会爆炸 props
3. 第三方组件（Plate、Monaco）即使不接 style prop，外层容器加 padding 也成立——因为 Plate 内容会撑满父容器
4. localStorage 读写仍走 React state，不脏 DOM

## 变更点清单

### 1. 新建 `_components/workspace/EditorPaddingControl.tsx`

- 接受 `value: number, onChange: (next: number) => void, min=0, max=80, step=2`
- 渲染：`Button` 显示 `边距 NNpx`，点击 toggle 一个 absolute-positioned panel
- panel：`<input type="range">` + 数值 + "重置默认" 按钮
- 外部点击关闭：useEffect 监听 document mousedown，点 panel 外关闭

### 2. `_components/workspace/SpaceToolbar.tsx`

- Props 新增 `paddingX: number / onPaddingXChange / showPadding: boolean`
- 在右侧按钮区（协作按钮之前/之后）渲染 `<EditorPaddingControl>`，仅当 `showPadding=true` 时

### 3. `_components/SpaceShell.tsx`

- 新增 state `editorPaddingX: number`，默认 `DEFAULT_EDITOR_PADDING_X = 12`
- 新增 `useEffect` 启动时读 localStorage，校验 0-80 数字否则用默认
- 新增 `useEffect` 变化时写 localStorage（含 try/catch 防 quota error）
- 在 `<section>` 容器（line 392）加 `style={{ ['--space-editor-pad-x' as string]: \`${editorPaddingX}px\` }}`
- 传 `paddingX={editorPaddingX} onPaddingXChange={setEditorPaddingX} showPadding={fileKind==='markdown'}` 给 SpaceToolbar

### 4. `_components/editors/MarkdownEditor.tsx`

- **统一三种模式**：Read 模式去掉 `mx-auto max-w-3xl`，加 `things-fullwidth`，与 Live/Split 一致
- 三处 `px-2 py-1` Tailwind 类去掉 `px-2`，改成 inline style `paddingInline: 'var(--space-editor-pad-x, 12px)'`
- 保留 `py-1` Tailwind（用户没要求改垂直）

### 5. 不动其他编辑器

CsvEditor / DiagramEditor 不在本轮范围（Monaco 自带 padding 体系）。

## 接口/数据/配置变更

- 前端组件接口：SpaceToolbar Props 新增 3 个字段（向后兼容，新字段都是可选）
- localStorage 新 key：`space.editor.padding-x` (number 0-80)
- 无后端、无数据库改动

## 兼容性影响

- localStorage 中没有这个 key 时用默认值 12px，对老用户无感
- CSS variable 缺省 fallback 12px，CSS 解析时永远不会 NaN
- 老的 fileKind 不是 markdown 时控件不显示，行为完全等同当前

## 回滚方案

- `git revert <commit>` 即可
- localStorage 中残留的 `space.editor.padding-x` 不影响其他功能，可由用户手动清

## 验证方案

### 单元测试

- 现有 25 个 vitest 测试不能破坏
- 新增不必（CSS variable + localStorage 单测 mock 复杂，puppeteer 直接验证）

### 症状级（puppeteer）

1. 进入 markdown 文件 → toolbar 有 `边距 NNpx` 按钮
2. 点开 popover → 拖滑块 → 编辑器内容左右 padding 实时变化（measure `clientWidth` 或 `getBoundingClientRect`）
3. reload 页面 → padding 值仍是上次拖到的位置
4. Live 和 Read 在同一 padding 下，inner content 容器宽度一致
5. 进入 CSV 或 d2 文件 → 不显示控件
