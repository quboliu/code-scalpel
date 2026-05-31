# 04 部署与验证

## 文档信息

- Task ID: 202605310435-doc-workbench-obsidian-cursor
- 日期: 2026-05-31
- 说明: 本文件按切片滚动记录。当前已完成 **S-1（CM6 Live Preview spike）**。

---

## S-1 · CM6 Live Preview spike

### 目标

打掉全案最大技术不确定点：CodeMirror 6 + 自造装饰能否做出 Obsidian 式 Live Preview——边打边渲染、语法随光标揭开、markdown 保持真源、中文输入不破。

### 技术路线（经研究 + codex 双轨确认）

- **基于官方 `@codemirror/*` 自造装饰层**，不依赖任何现成"全家桶"包（最贴目标的 `codemirror-live-markdown` / `@atomic-editor/editor` 均 2026 新生 alpha/单人/star 个位；`codemirror-rich-markdoc` 停更+未发 npm+耦合 Markdoc）——对长期维护项目都是供应链风险。
- React/SSR：手动管理 `EditorView`（`useEffect` 创建 + `destroy`），模式切换走 `Compartment.reconfigure` 不重建实例；`next/dynamic ssr:false` 包裹。
- 装饰：`ViewPlugin` 遍历 `view.visibleRanges` 内 lezer 语法树，inline 内容 `Decoration.mark` 加样式、语法符号 `Decoration.replace({})` 隐藏；监听 selection 判断光标是否在元素内决定揭开/收起。

### 锁定依赖（worktree 实装，dedup 单实例已核）

```
@codemirror/state@6.6.0  @codemirror/view@6.43.0  @codemirror/language@6.12.3
@codemirror/lang-markdown@6.5.0  @codemirror/commands@6.10.3  @lezer/markdown@1.6.4
```

> 注：`@uiw/react-codemirror@4.25.10` 也已装，但最终采手动 EditorView 方案、未使用——进生产前评估移除。

### 产物

- `web/app/src/components/doc-collection/markdown-live-preview.ts`：装饰层（ViewPlugin + Decoration + 光标揭开 + IME composing 守卫 + 主题 + modeExtension）。
- `web/app/src/components/doc-collection/MarkdownLiveEditor.tsx`：React 壳（手动 EditorView + Compartment 切模式 + externalUpdate annotation + addToHistory(false)）。
- `web/app/src/app/cm6-spike/page.tsx`：**临时** spike 验证页（含中文样例 + live/source 切换 + 真源回显）。**真集成落地后删除**。

### 验证方式（症状级，puppeteer-core + 系统 chromium 真实交互）

dev server `next dev -p 4123`，脚本 `/tmp/cm6-spike-test.js` 真实点击/打字，programmatic 断言 + 截图。

| 验证项 | 结果 | 证据 |
| --- | --- | --- |
| Live 渲染挂载 | ✅ | `liveMounted=true`；截图 cm6-1-live |
| **光标揭开语法** | ✅ | 点入 `**粗体中文**` → 可见星号 `0→4`，精确只露该元素；截图 cm6-2-reveal 显示 H1 同步"收起" |
| Live 隐藏标记 | ✅ | 初始可见 `*` 数 = 0（所有粗/斜标记隐藏）|
| Source 全可见 | ✅ | `sourceShowsHash & sourceShowsStar = true`；截图 cm6-3-source |
| 打字更新真源 | ✅ | `typingUpdatesSource=true` |
| 中文输入 | ✅（基础）| `cjkTyped=true`，"追加ABC中文"正确进真源 |

### 结论

- **路线成立，S-1 通过。** 最大不确定点消除：CM6 自造装饰可做 Obsidian Live Preview，markdown 真源 + agent proposal 链路无需改造的前提成立。
- **遗留到生产前必测**：真机中文/日文 **IME composition**（puppeteer 的 `keyboard.type` 是直接插字符，非合成输入，未真正覆盖 IME composition；研究已标为最大风险点）。
- codex 复审意见（正确性/排序/嵌套 inline/性能/IME）见下方追加。

### codex 复审（已完成，triage 如下）

**进生产前必修 → 本 spike 已当场修复并复验：**

1. **嵌套 inline 坏**：装饰成功后 `return false` 跳过子节点，`***粗斜***` / `` **a `code` b** `` 失效。
   修复：反转返回——隐藏时 `undefined` 继续下探（支持嵌套），揭开时 `false` 停子树。
   复验：截图 cm6-4-nested，"粗斜体三星"同时粗+斜、"加粗里带 `行内码`"加粗且行内码渲染 ✅
2. **Setext 标题半实现**：只给首行加样式、underline `---` 不隐藏。修复：spike scope 移除 Setext，只做 ATX ✅
3. **选区闭区间过度揭开**：非空选区相邻即误揭开。修复：非空选区改半开 `from < to && to > from`；空光标保留含边界（便于首尾落点编辑）✅

**生产硬化（spike 可接受，记录延后到真集成 S-1）：**

4. **IME guard 不足**（研究 + codex 双标的 #1 风险）：composing 期间 docChanged 仍重建装饰；compositionend 若无 transaction 装饰可能停在旧态。
   生产必做：插件记 `wasComposing/needsRefresh`，composing defer 重算 + `compositionend` DOM handler 派轻量 transaction 强刷；外部 value 同步在 composing 时排队。**真机中文/日文 IME 必测**。
5. **外部 value 全文 replace**：影响 selection/scroll、长文性能差、可能覆盖用户刚输入。生产引版本号/last-applied ref + 最小 diff，composing 中延后同步。

**低风险（spike 可接受）**：`addDelimitedInline` fallback 无越界；每次 selectionSet 重扫 viewport 当前可接受，待加 block widget/图片/代码折叠时再上 StateField 缓存。当前无真 widget，点击穿透非现存 bug。

### S-1 总结

路线成立、三处必修已修复复验，CM6 live-preview 组件作为后续切片的可靠地基。两项生产硬化（IME、受控同步）已明确记录，纳入真集成时的 S-1 收尾与 S-5 范围。

---

## S-2 · IA-1 外壳骨架

### 目标

把旧「3 栏 10 面板」坍缩为 IA-1：文档主区（主角）+ 单条 AI 副栏 + 顶栏次要动作 + 抽屉宿主。本切片只立骨架与布局，业务逻辑（doc-creation API / 对话 / proposal）后续接入。

### 产物

- `components/doc-workbench/DocCanvas.tsx`：文档主区，三档视图切换（live/source 走 S-1 编辑器、reading 复用 MarkdownView），限宽居中书感留白；diff 评审档留 S-5。
- `components/doc-workbench/DocWorkbenchShell.tsx`：IA-1 布局——顶栏（标题切换 + 保存徽标 + 历史/分享图标 + 发布 + AI 开关）、中央 DocCanvas、右侧 AI 助手副栏（对话流占位 + composer 占位，S-3 接入）。
- `app/doc-shell-spike/page.tsx`：**临时**布局验证页（真集成落地后删除）。

### 验证（dev server + chromium 截图）

| 验证项 | 结果 |
| --- | --- |
| tsc | exit 0 |
| 布局渲染 | ✅ 截图 shell-1：顶栏 + 文档主角 + 单 AI 副栏，无面板墙 |
| 文档为主角 | ✅ 中央限宽居中，Live Preview 渲染正常 |
| 视图切换条 | ✅ Live/Source/Reading 三档 |
| AI 副栏 | ✅ 可一键收起让文档独占全宽（顶栏 Sparkles 开关）|

### 结论

IA-1 骨架成立、可视验证通过。后续：S-3 接对话流到 AI 副栏、S-4 @ 上下文、S-5 行内 diff（含 DocCanvas 第四档 diff 视图）、S-6 tool 内联、S-7 视觉 token + i18n + 真集成（替换旧 page.tsx、删除 spike 页）。
