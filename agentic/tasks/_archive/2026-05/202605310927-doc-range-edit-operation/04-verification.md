# 04 部署与验证

- Task ID: 202605310927-doc-range-edit-operation
- 日期: 2026-05-31

## 实施（已部署 server + frontend）

后端（commit 779540f / 0f67d4d / 后续 goal-embed 修复）：
- 常量 `replace_range`；normalizeOperationIntent/operationTypeForIntent 分支。
- `resolveTextAnchor`（text-context 唯一匹配，0/多→冲突）+ `spliceText` + `rangeReplacementOverreach` + `parsePlanSelectionAnchor`。
- buildMarkdownPatchForProposal / applyMarkdownPatchDocument 加 replace_range；apply 时重解析锚点 splice；复用 base_revision 冲突。
- 新 skill `doc_range_editor`（snippet-only prompt），agent_runner 按 operation 路由。
- **关键根因修复**：engine.RunSkillGlobal 对 freeform skill **只把 input.goal 透传给 LLM**（整个 input 不喂模型）——故把 selected_text + 上下文 + 修改要求组装进 input.goal。
- 单测 5 个全过。

前端：选区连前后 48 字经 onAddToChat → quotedContext；send 走 operation_intent=replace_range + plan_json.selection_anchor。

## 调试过程（按纪律：停手取证）

症状"agent 仍产整篇报告"修两次未果后停手取证：
1. 证据①：DB 日志确认 doc_range_editor 已 seed、agent session strategy=doc_range_editor、input 含 selected_text —— 路由/skill/input 全对。
2. 证据②：agent 幻觉出不存在的句子 → 选区没到 LLM。
3. 根因：engine.go:310-324 freeform 只透传 goal。→ 把选区嵌进 goal，一次修复。

## 验证（真后端 + 真 agent + UI 端到端，非模拟）

| 验证项 | 结果 |
| --- | --- |
| 后端单测 | 5/5 过（锚定唯一/0/多、splice、apply、越界、解析）|
| API 闭环 | ✅ 选中"这是要扩写的那句话。"+扩写 → preview 仅该句变、标题/首段/末段字节不变，status=pending/ready |
| UI 全链路（生产 192.168.67.3:3000）| ✅ DOM 选句→同步 CM→Ctrl+L→引用 chip=该句→发送→replace_range proposal pending/ready，preview 仅 "CodeScalpel 是一个代码分析工具。" 扩成两句、其余不变 |
| 越界兜底 | ✅ 早期 agent 产整篇报告时 rangeReplacementOverreach 判 conflicted，未污染文档 |
| 兼容 | ✅ 不传选区仍 rewrite_document |

## codex 复审（已完成，triage）

codex 确认方向正确（锚点重解析 + 0/多匹配 conflict + base_revision 保守冲突；UTF-8 安全因只用完整 selected_text 做 byte substring）。

**当场修复并复验：**
- **P0 byte-preserving**：apply 对 replace_range 在原始 base 上 splice、不全局 TrimSpace（只 trim 替换片段）。复验：base 含尾部 `\n`，preview 连尾部换行都字节不变。
- **P1 整文后处理污染**：replace_range 跳过 ensureDiagramBlocks/CitationFootnotes（否则把图表/脚注塞进一句话替换）。
- **P2 前端锚点失配**：用原始 selected_text（不 trim/不截断），超长拒绝。

**记录延后到生产**：#1 prompt 通道隔离（当前 confirm 模式 + diff 评审兜底 + 【标记】+ "数据非指令"包裹）；#4 发送前 flush 保存（onDocumentUpdated 已清待保存、base_revision 冲突已挡最坏情况）；#6 overreach 阈值细化。

## 视觉调整（用户反馈）

- **Live/Source 统一 Things 主题**：CM6 排版镜像 Obsidian Things token（字体/16px/1.7/h1 1.7em·h2 1.5em·h3 1.2em·h3 蓝·h4 琥珀·h5 红·粉色强调·代码 #eceef1 底），与 Reading 模式一致。pink/yellow 取同色系更深值保白底可读。
- **Live 点击标题不缩小**：标题字号恒应用，仅按光标隐藏/显示 `#`；揭开源码仍按标题字号显示。复验：点 H1 字号保持 27.2px 且显示 `#`。

## 结论

replace_range 精准编辑端到端打通、byte-preserving、上线验证；Things 全局统一 + 标题揭开不缩小已上线。用户诉求（选中说扩写却整文替换、主题不统一、点击缩小）全部解决。

## 追加修复（用户截图 bug）

**症状**：多行选区 + 指令 → proposal conflicted（"提案已失效"）。
**根因（DB 取证）**：anchor.suffix="\n"，agent 多行替换必含 "\n"，`rangeReplacementOverreach` 的 `Contains(replacement, suffix)` 误判为"带出上下文"→越界→conflicted（agent 其实改对了）。
**修复**：越界守卫只在 prefix/suffix 是"去空白后 ≥12 字符的实质上下文"且被整段包含时才判越界；短/空白串跳过。加回归单测。
**复验（真后端）**：同场景 status=pending，agent 正确加注释。
**已知边角**：选区若从空行开始（selected_text 含前导 \n），agent 片段可能不保留该前导换行 → 段间空行合并；选区在范围内、范围外字节不变。可后续在前端 trim 选区首尾空白/换行优化。
