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

## codex 复审

（待回填。）

## 结论

replace_range 精准编辑端到端打通并上线验证。用户诉求（选中说扩写却整文替换）解决。
