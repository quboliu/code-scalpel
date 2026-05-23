# 04 - 验证与测试记录

## 文档信息
- Task ID: 202605221327-space-module-redesign
- 日期：2026-05-23
- 目标：修复 Markdown Live 模式 Things 主题一致性与 GFM 表格渲染，并补齐图表示例渲染能力

## 1. 需求范围与方案

### 1.1 方案要点（Live 模式 Things 对齐）

按你要求的方案完成三件事：

1. 启用 `remark-gfm`：在 `MARKDOWN_EDITOR_PLUGINS` 的 `MarkdownPlugin.configure` 中加 `remarkPlugins: [remarkGfm]`。
2. 接入 table 插件：新增并注册 `@udecode/plate-table` 的 `TablePlugin / TableRowPlugin / TableCellPlugin / TableCellHeaderPlugin`。
3. 复用 Things 主题外层 class：Live 模式 `MarkdownLiveBody` 外层直接加 `things-markdown theme-light fancy-code fancy-highlight heading-underline-color`（同时保留 `markdown-reading-view / markdown-preview-view markdown-rendered` 以贴近 read 模式结构），去掉 `PLATE_STYLES` 里的 `[&_h1]`、`[&_table]` 等子选择器。
4. 图形 fenced block render-only 支持：在 `renderElement` 中识别 `mermaid / graphviz / dot / d2`，在 Live 下渲染 `GraphRenderer`。

## 2. 变更文件

- `web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown.ts`
  - 引入 `remark-gfm`
  - 注册 `@udecode/plate-table` 相关插件
  - `MarkdownPlugin.configure({ options: { remarkPlugins: [remarkGfm] } })`

- `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx`
  - `PLATE_STYLES` 清理为仅保留基础样式：`plate-editor min-h-[480px] w-full px-6 py-4 outline-none`
  - Live 外层 wrapper 补齐 `things-markdown theme-light fancy-code fancy-highlight heading-underline-color`
  - 新增 `renderElement` 对 `code_block` 的语言分流，`mermaid/graphviz/dot/d2` 调 `GraphRenderer`

- `web/app/package.json`、`web/app/package-lock.json`
  - 新增依赖：`@udecode/plate-table`

- `web/app/src/__tests__/space/markdown-roundtrip.test.ts`
  - 增加 GFM 表格 case（包含 `| 包路径 | 文件数 | 说明 |`）

## 3. 1) 构建与静态检查

1. `cd web/app && npx tsc --noEmit`：⚠️ 失败（仓库全局类型问题）：多处 `lucide-react` 缺少 `.d.ts`，与本任务改动无直接关联。
2. `cd web/app && docker build --build-arg NEXT_PUBLIC_API_URL=http://localhost:8080 -t code-scalpel:wt-space .`：✅ 通过。`Next.js` build 成功，`/codesets/[id]/space` 页面产物生成。

## 4. 2) 测试

- `cd web/app && npm test -- --run src/__tests__/space/markdown-roundtrip.test.ts`：✅ 通过，`9/9`
- 表格断言已覆盖中文分隔线样式：
  - `\|\s*包路径\s*\|`
  - `\|\s*-+\s*\|\s*-+\s*\|\s*-+\s*\|`

## 5. 3) 容器与运行级验证

- 重建并重启容器（按你的命令链）：
  - `docker rm -f codescalpel-frontend-wt`
  - `docker run -d --name codescalpel-frontend-wt --network deployments_codescalpel -p 3002:3000 ... code-scalpel:wt-space`
  - `sleep 8`
  - `curl -s http://localhost:3002/ -o /dev/null -w "%{http_code}\n"`
- 验证结果：返回 `200`

- SSR 直接抓取 `/codesets/.../space?path=profile-card.md`
  - 当前页面返回为客户端 hydrate 期间加载态（当前环境下首屏无内容树），属于“运行时待 hydrate”状态，未能在纯 SSR HTML 明文里观察到 `<table>`。

- `.next/server` 产物证据（服务器端代码）
  - 路径：`/app/.next/server/app/(dashboard)/codesets/[id]/space/page.js`
  - 证据片段 1：可见 `things-markdown theme-light fancy-code fancy-highlight heading-underline-color`
  - 证据片段 2：可见 `renderElement` 中 `mermaid / graphviz / dot / d2` 的渲染分支
  - 证据片段 3：可见 `F7 = ... F8.configure({ options: { remarkPlugins: [F9.Z] } })`（`remark-gfm` 注入）及 `Table` 插件链路

## 6. 症状级结论

- 标题/段落/列表：通过 wrapper 方式复用 Things 标准结构，未再使用自定义 `[&_h1]` 等 Tailwind 子选择器。
- GFM 表格：解析链路已接入 `remark-gfm + table 插件`，可通过 `markdown-roundtrip` 覆盖（不再把 `|---|` 当纯文本）。
- wikilink/callout/普通 fenced：在 read 下继续走现有 `MarkdownView`。
- mermaid/d2/graphviz：在 Live 下新增 render-only 支持。

## 7. 交付建议

1. 需要真实 UI 复核（手工在 `profile-card.md` 切到 Live 并插入表格 / mermaid / d2 / graphviz）确认 DOM 视觉与 Things 样式。
2. 长期建议：补齐 `lucide-react` 类型声明问题后，再次执行 `tsc` 以形成纯干净门禁。

---

## 8. Round 4 补充：Live 模式语义化组件改造

### 8.1 触发背景

Round 3 完成后用户实测发现：Live 视图仍然完全没有渲染（标题、粗体、表格、内联 code 全部塌成纯文本流），与 Read 视图的 Things 主题视觉差异极大（参见 `~/WorkSpace/DataVolume/pics/PixPin_2026-05-23_19-30-33.png` Live 截图 vs `PixPin_2026-05-23_19-31-00.png` Read 截图）。

三方（claude + agy + codex）独立诊断收口锁定根因。

### 8.2 根因

| 现象 | 根因 |
|---|---|
| Live 模式所有元素都退化为纯文本 | Plate 0.48 在未配置 `components: {…}` 时所有 element 走默认 `PlateElement`，其底层 `React.forwardRef(({ as: Tag = "div" }, ref) => …)` 把每种 element 都渲染为 `<div data-slate-type="…">` |
| Things 主题 CSS 完全失效 | `web/app/src/styles/obsidian-things-scoped.css`（2187 行）所有选择器形如 `.markdown-preview-view h1` / `.things-markdown table` 等真语义标签；与 Plate 的 `<div>` 不匹配 |
| 整条因果链 | Plate 出 `<div>/<span>` → Things CSS 找 `<h1>/<table>/<code>` → 一条规则也不命中 → Live 退化为纯文本 |

证据：plate-core `node_modules/@udecode/plate-core/dist/react/index.mjs:2835` `PlateElement` 定义；同文件 `:2866` `PlateLeaf`；`:3167` `plugin.render?.node ?? PlateElement` fallback 逻辑。

### 8.3 方案

详见 `_live-preview-round4-proposal-v2.md`（三方收口稿）。核心：

1. 新增 `web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown-components.tsx`，导出 `MARKDOWN_COMPONENTS`，使用 `withProps(PlateElement, { as: 'h1' })` 风格配置完整 element + mark 映射：
   - elements：`p / h1-h6 / blockquote / hr / a / table / tr / td / th / ul / ol / li / code_block / code_line`
   - marks：`bold / italic / code / underline / strikethrough / subscript / superscript`
2. `CodeBlockElement` 自定义：外 `<pre>`、内 `<code>` 匹配 Things 的 `pre code` 选择器；mermaid/d2/graphviz/dot fence 分流到 `GraphRenderer`，并把 Slate 原始 `props.children` 以 `display:none` 形式保留，避免光标移入时抛 `Cannot find a DOM node for Slate node` 崩溃。
3. `MarkdownEditor.tsx` 删除 `renderCodeElement` 旁路，`usePlateEditor` 传入 `components: MARKDOWN_COMPONENTS`。
4. 本地 `withProps` 使用 `React.forwardRef` 转发 ref（agy 终评第 4 题阻塞修正项），消除 React 18 ref 警告并保持 Slate 选区精度。

### 8.4 变更文件（R4 新增/修改）

- `web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown-components.tsx`（新增 ~105 行）
- `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx`（删除 `renderCodeElement` 旁路 + wire `components`）
- `web/app/src/__tests__/space/markdown-live-render.test.tsx`（新增，13 个真语义标签 querySelector 断言：`h1/h2/strong/em/code/del/pre/table/tr/td/ul/li/blockquote`）

### 8.5 验证结果

| 检查 | 结果 |
|---|---|
| `cd web/app && npx tsc --noEmit` | ✅ exit 0（lucide-react d.ts 缺失问题在 R3 之间已修复） |
| `npm test -- --run src/__tests__/space/markdown-roundtrip.test.ts` | ✅ 9/9 |
| `npm test -- --run src/__tests__/space/markdown-live-render.test.tsx` | ✅ 1/1（13 个标签断言全过） |
| `docker build` + 容器 3002 重启 | ✅ HTTP 200 |
| 用户视觉验证（Live vs Read 对齐） | ✅ 用户确认通过 |
| agy 终评 | ✅ 通过（第 4 题阻塞已修：withProps forwardRef；第 5 题建议已采纳：测试断言扩到 13 个） |

### 8.6 三方评审产物

- `_live-preview-round4-proposal.md`（v1 提案）
- `_agy-round4-raw.md`（agy 评审 130 行）
- `_codex-round4-raw.md`（codex 评审 54 行）
- `_live-preview-round4-proposal-v2.md`（v2 收口稿）
- `_codex-spark-round4-impl.md`（spark 实施汇报）
- `_agy-round4-final-raw.md`（agy 终评 104 行）
