# 交付总结与闭环

## 文档信息

- Task ID: 202605221327-space-module-redesign
- 日期: 2026-05-22
- 本轮性质: 设计任务（不含代码改动）；实施已派发给 codex `gpt-5.3-codex-spark` 在独立 worktree 进行

## 一、本轮做了什么

按用户要求「重新设计项目 Space 模块」，完成「先分析、后设计、再评审、再修订」的设计闭环：

1. **需求分析**（`01-requirements.md`）：明确 Space 需承载 7 类文件、Markdown 三模式、CSV 双模式、复用 draw 能力、UI 升级。
2. **现状分析**（`02-current-state.md`）：盘清前端单文件 387 行现状、后端不支持 drawio/excalidraw/d2、无文件管理接口、可复用资产清单。
3. **UI 设计**：调用 agy 产出三栏布局 UI 方案与高保真效果图（`_agy-ui-proposal.md`、`_agy-ui-mockup.png`）。
4. **方案设计**（`03-design.md`）：候选方案对比、最终架构、7 类编辑器形态、前后端变更清单、API/数据变更、兼容/回滚/验证、分阶段计划。
5. **codex 评审**：调用 codex（`gpt-5.5`）评审方案，得 10 条意见（`_codex-review-raw.md`）。
6. **评审修订**：10 条经逐条核实全部成立、全部采纳，`03-design.md` 已据此修订（`06-review-feedback.md`）。

## 二、为什么这么做

- 遵循仓库 `CLAUDE.md` 强制工作流：未完成分析、设计、评审不进入实施。
- UI 交由 agy、方案交由 codex 评审，是用户明确指定的协作链路。
- codex 评审发现 5 个阻塞级空洞（Plate 有损保存、软删除唯一索引、子树保护、rename 级联、乐观锁），若不先修订直接实施会埋下数据一致性与安全隐患。

## 三、改动了哪些文件

本轮仅产出文档，无代码改动。落盘文件：

- `docs/change/202605221327-space-module-redesign/01-requirements.md`
- `docs/change/202605221327-space-module-redesign/02-current-state.md`
- `docs/change/202605221327-space-module-redesign/03-design.md`
- `docs/change/202605221327-space-module-redesign/06-review-feedback.md`
- `docs/change/202605221327-space-module-redesign/05-delivery.md`（本文件）
- `docs/change/202605221327-space-module-redesign/commands.md`
- 评审/设计过程材料：`_agy-ui-brief.md`、`_agy-ui-proposal.md`、`_agy-ui-mockup.png`、`_agy-walkthrough.md`、`_agy-ui-output.md`、`_codex-review-prompt.md`、`_codex-review-raw.md`

## 四、配置/接口/数据变更

- 本轮无变更。
- 设计阶段已识别：实施阶段含数据库结构变更（部分唯一索引迁移）、公共接口新增（DELETE/rename），**实施定级 P 级**，相关风险评估、回滚、安全设计已写入 `03-design.md` 第 6、10、14、15 章。

## 五、闭环验收

| 验收项（对照 `01-requirements.md`） | 结果 |
| --- | --- |
| 产出 01/02/03 + commands + 05 文档，新加坡中文 | ✅ 完成 |
| `03-design.md` 覆盖候选对比/架构/变更清单/API/兼容/回滚/验证/分阶段 | ✅ 完成 |
| `03-design.md` 整合 agy UI 方案 | ✅ 第四章整合 |
| 方案经 codex 评审，意见与采纳/驳回记录在案 | ✅ `06-review-feedback.md` + 03 第十二章 |
| 7 类文件编辑/预览策略逐一明确 | ✅ 03 第五章 |
| Markdown 三模式、CSV 双模式有明确设计 | ✅ 03 5.1 / 5.2 |

本轮设计任务**已闭环**。

## 六、遗留与后续

- **实施**：按用户指示，代码改动任务派发给 codex `gpt-5.3-codex-spark`，在独立 worktree 分支 `feat/space-module-redesign`（目录 `../feat/space-module-redesign`）进行，**不影响 main 分支目录**。实施按 `03-design.md` 第十三章分阶段计划推进。
- 实施完成后须补 `04-verification.md`，并更新本文件实施闭环结论。
- 实施定级 P 级，须执行 `03-design.md` 第十一章测试清单与第十四章风险缓解。

## 七、上线建议

- 本轮为设计交付，不涉及上线。
- 实施分支验证通过、症状级验证（真实操作 7 类文件编辑预览）完成后，再评估合入 main。

## 八、实施闭环增量

### 已落地 commit（本轮）

- 暂未提交 commit（按当前用户约束本轮不执行 `git commit`）。

### A1-A9 修复状态

| 阻塞 | 状态 | 结论 |
| --- | --- | --- |
| A1 给前端接上保存触发器 | ✅ 已落地 | `SpaceToolbar` 增加保存按钮并接入 `SpaceShell` 的 `save`，并新增 `Ctrl/Cmd+S` 全局保存快捷键。 |
| A2 DELETE/rename 传 `expected_revision_id` | ✅ 已落地 | `handleTreeAction` 对 rename/delete 增加活动文件 revision 约束，未激活目标文件时不携带 revision。 |
| A3 文件树拖拽移动 DnD | ✅ 已落地 | `SpaceTreeNode` 支持文件拖拽与目录 drop；`SpaceShell` 实现 `onMove` 并调用 `renameItem`。 |
| A4 空 drawio / d2 注入 defaultSource | ✅ 已落地 | `DiagramEditor` 传入 `drawio` 空内容默认源，`d2` 预览走 `normalizeDiagramSource`。 |
| A5 上传到目录路径拼接 | ✅ 已落地 | `SpaceShell` 上传前拼接 `parentPath + filename`。 |
| A6 Markdown split↔live 同步 | ✅ 已落地 | `MarkdownEditor` 在 `draft` 变更时反序列化到 Plate 编辑器。 |
| A7 Markdown 往返 golden test | ✅ 已落地 | 新增 `web/app/src/__tests__/space/markdown-roundtrip.test.ts`。 |
| A8 04-verification.md | ✅ 已落地 | 新增完整构建与测试记录，含失败项与症状级验证未完成项。 |
| A9 更新 05-delivery.md | ✅ 已落地 | 在文末追加“实施闭环增量”并对照 A1–A9。 |

### 已发布性与待办

- 设计阶段闭环：保留不变，`03-design.md` 相关交付可视为已闭环。
- 实施闭环：当前改动有一部分验证未完成，属于非完全闭环。
- 未完成项：
  - 症状级验证未执行（真实启动服务进行七类文件操作 / DnD / 冲突场景）
  - `npm run build` 与 `npx jest` 受环境只读文件系统限制未能在本地通过

- 可发布性结论：**暂不建议直接发布**，建议在可写文件系统环境补齐症状级验证并再次确认。

## 九、Round 4：Live 模式 Things 主题对齐（语义化组件改造）

### 9.1 触发与诊断

R3 收口后用户实测发现 Live 视图与 Read 视图视觉极度割裂：Live 完全没有渲染（标题、粗体、表格、内联 code 全部塌成纯文本流）。三方（claude + agy + codex）独立诊断收口：

**根因**：Plate 0.48 未配置 `components: {…}` 时，所有 element 走默认 `PlateElement` 渲染为 `<div data-slate-type="…">`，所有 leaf 走默认 `PlateLeaf` 渲染为 `<span>`；而 `obsidian-things-scoped.css`（2187 行）所有选择器均针对真语义标签（`h1/h2/table/blockquote/code/pre/...`），两者不相遇，CSS 全部失效。

### 9.2 三方收口方案 A（v2）

详见 `_live-preview-round4-proposal-v2.md`。核心：

- 给 `usePlateEditor` 传入 `components: MARKDOWN_COMPONENTS`，每个 element/mark key 用 `withProps(PlateElement, { as: 'h1' })` 映射到对应真语义标签
- 完整 element key：`p / h1-h6 / blockquote / hr / a / table / tr / td / th / ul / ol / li / code_block / code_line`
- 完整 mark key：`bold / italic / code / underline / strikethrough / subscript / superscript`
- `CodeBlockElement` 自定义：外 `<pre>` 内 `<code>` 满足 Things 的 `pre code` 选择器；mermaid/d2/graphviz/dot fence 分流到 `GraphRenderer`，原始 Slate `props.children` 以 `display:none` 保留避免光标崩溃
- 本地 `withProps` 用 `React.forwardRef` 转发 ref（agy 终评第 4 题阻塞修正）

### 9.3 实施与验证结果

实施派 codex spark 在 worktree 完成；agy 终评第 4 题阻塞（forwardRef）+ 第 5 题建议（测试覆盖扩到 13 个标签）由 claude 亲自收口。

| 检查 | 结果 |
|---|---|
| tsc | ✅ exit 0 |
| markdown-roundtrip | ✅ 9/9 |
| markdown-live-render（新增，13 标签断言） | ✅ 1/1 |
| 容器 3002 重建 + HTTP | ✅ 200 |
| 用户视觉验证 Live vs Read 对齐 | ✅ 用户确认通过 |
| agy 终评（修订后） | ✅ 阻塞已解、建议已采纳 |

### 9.4 R4 变更文件

- 新增 `web/app/src/app/(dashboard)/codesets/[id]/space/_lib/markdown-components.tsx`（~105 行）
- 修改 `web/app/src/app/(dashboard)/codesets/[id]/space/_components/editors/MarkdownEditor.tsx`（移除 `renderCodeElement` 旁路、wire `components`）
- 新增 `web/app/src/__tests__/space/markdown-live-render.test.tsx`

### 9.5 R4 闭环结论

- Live ↔ Read 视觉一致性已对齐
- 13 个真语义标签 DOM 断言全过
- 三方评审 + 用户视觉验证三重收口，可 commit + push 到 `feat/space-module-redesign` 分支
- 暂不合 main，待后续 Excalidraw serde（B6）、CSV 覆盖/试运行（B4）等中低优先级项一起评估
