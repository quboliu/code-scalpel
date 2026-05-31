# 05 交付总结（doc workbench 收尾 polish 批次）

- Task ID: 202605311400-doc-workbench-followups
- 级别: A（前端 polish 三项）
- 角色: Claude 主导 #1/#3 + 把关 #2；codex（gpt-5.5 fast/xhigh）实施 #2。

把 05-delivery 里登记的低优先 follow-up 一并收尾，三项独立：

## #1 autosave 发送前 flush（正确性）

**问题**：编辑器防抖保存 1200ms；用户刚打字后立即在 AI 栏发指令，agent 会基于**服务端旧文档**生成（防抖窗口内的编辑未落库）。

**改动**：
- `page.tsx`：加 `valueRef`（同步最新正文）+ `flushPendingSave()`（有 pending saveTimer 则清掉并立即 await `updateDraft(valueRef.current)`）；传 `onFlushBeforeSend` 给 Shell。
- `DocWorkbenchShell.tsx`：新增 `onFlushBeforeSend?` prop；`handleSend` 包裹 `chat.send`——发送前先 await flush（flush 失败不阻断发送，saveBadge 已反映保存错误）；rail 的 `onSend` 改用 `handleSend`。

**验证**（真后端 e2e）：编辑器打字（触发防抖 saving）后立即发 AI 指令 → 网络请求顺序 `PATCH /drafts/{id}`（863ms）**早于** `POST /doc-creation/plans`（881ms），`flushBeforeSend=true`。tsc 0。

## #3 真·Bold 字形（视觉质量）

**问题**：只引了 `lxgwwenkai-regular.css`（400），`**加粗**`/标题靠浏览器合成伪粗（CJK 合成粗体丑）。

**改动**：`layout.tsx` 加 `import 'lxgw-wenkai-webfont/lxgwwenkai-bold.css'`（注册 `LXGW WenKai` 700 字重 @font-face）。正文仍 regular(400)+细描边保持"稍微粗一点点"（霞鹜无 500 中黑，描边是恰当的伪中黑，未改）。

**验证**（真后端 e2e）：Reading 视图渲染后请求到 5 个 `lxgwwenkai-bold-subset-*.woff2`，标题 computed `font-weight: 700`，`boldRequested=true`——标题/加粗用真 Bold 字形。

## #2 trace 工具入/出参摘要（透明度）

`DocCreationTraceStep` 已有 `tool_input`/`tool_output` 字段，`DocTraceTimeline` 此前未渲染。

**改动**（codex 实施，Claude 审 + cp）：`DocTraceTimeline.tsx` 把 act 步抽成 `ActStep` 子组件持局部 `useState` 展开态；chip 下加 `输入`/`输出` 摘要（120 字符预览 + line-clamp-2，展开后 pre-wrap 全显）；任一为空不渲染该项，两者皆空保持旧样式；展开/收起小按钮克制。`i18n.tsx` 增 input/output/expand/collapse 中英 4 key。

**验证**（真后端 e2e）：生成 proposal（trace 含 list_packages act 步、tool_input/output 非空）→ 点「查看过程」→ 出现 `输入`/`输出` 标签 + `展开` 按钮 + tool_name；点展开切到「收起」。tsc 0。

## 闭环结论

- #1 ✅ 闭环（e2e 验 flush 早于 send）
- #2 ✅ 闭环（e2e 验入/出参标签 + 展开/收起）
- #3 ✅ 闭环（e2e 验真 Bold woff2 加载）
- 三项随同一次前端部署上线。
