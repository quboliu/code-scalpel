# 03 方案设计

- Task ID: 202605310927-doc-range-edit-operation
- 级别: P；契约经 codex 设计讨论锁定

> 核心不变量（codex）：**agent 只生成替换内容、不拥有目标范围**；范围由后端基于用户选区锚点解析、校验、splice。

## 1. 锚定契约（方案 b：text-context）

不传前端 CM6 offset（UTF-16 vs Go byte/rune 坑 + 对 base 变化脆）。plan_json 存：

```json
{ "selection_anchor": {
    "type": "text_context_v1",
    "base_revision_id": "...",
    "selected_text": "...",
    "prefix": "选区前 ≤64 字",
    "suffix": "选区后 ≤64 字" } }
```

后端在 base markdown 上：用 selected_text 找候选 → prefix/suffix 过滤 → **唯一匹配**才返回 byte range；0 个 → unresolved、>1 → ambiguous，**均不猜**。

## 2. 最终方案（增量，复用现有 preview/diff/apply/冲突）

- 新增常量 `DocumentProposalOpReplaceRange = "replace_range"`；`normalizeOperationIntent`/`operationTypeForIntent` 加分支。
- `markdownPatchOperation` 加可选 `anchor{selected_text,prefix,suffix}`。
- 新增 `resolveTextAnchor(markdown, anchor)→(start,end,err)`（唯一匹配）+ `spliceText(markdown,start,end,repl)`（按 Go 字符串 byte range）。
- `buildMarkdownPatchForProposal` 加 replace_range 分支：agent 输出当替换片段 → 解析锚点 → 构 op{replace_range,markdown:repl,anchor} → splice 得 patchedPreview。**越界兜底**：repl 含完整 prefix+suffix、或长度 > 30×selected+512 → 判无效（conflicted，提示重选）。
- `applyMarkdownPatchDocument` 加 replace_range：在 next 上重解析锚点 splice；失败 → `ErrProposalConflict`。
- `agent_runner.docAgentInput`：op=replace_range 时注入 `selection{selected_text,prefix,suffix}` + 换 instructions「只输出选中文本的修订版，不要前后文、不要整篇」。
- 前端：onAddToChat 回 `{text,prefix,suffix}`；有选区时 send 走 `operation_intent='replace_range'` + `plan_json.selection_anchor`，goal=指令（不再把选区拼进 goal 文本）；diff 评审/采纳沿用 S-5。

## 3. 实施切片

| 编号 | 切片 | 类型 | 验证 |
| --- | --- | --- | --- |
| S-1 | 后端：常量/intent/anchor 解析/splice + 单测 | AFK | go test |
| S-2 | 后端：buildPatch/apply/越界兜底 + 单测 | AFK | go test |
| S-3 | 后端：agent_runner instructions + selection 注入 | AFK | go build |
| S-4 | 前端：选区上下文捕获 + plan_json + intent | AFK | tsc |
| S-5 | 部署 server+frontend + 真后端 e2e（选区扩写只改该段）| HITL | e2e |

## 4. 兼容性

不传选区 → 仍 rewrite_document（不变）；老 proposal 不受影响；纯增量 op。先部署后端、再开前端入口（前端命中 replace_range 仅在有选区时）。

## 5. 风险评估

| 风险 | 影响 | 规避 |
| --- | --- | --- |
| 选区文本重复/不唯一 | 改错位置 | prefix/suffix 唯一匹配，否则 conflicted 重选 |
| agent 输出整篇 | splice 进选区 = 乱 | 后端只 splice repl + 越界兜底（长度/包裹校验）+ 拒绝 |
| markdown 结构破坏（跨表格/列表/代码块）| 非法结构 | preview 行内 diff 暴露；用户评审把关 |
| Unicode/CRLF | 锚定错位 | raw markdown 精确匹配、不做 NFC/CRLF 归一 |
| prompt injection（选区内容）| 改写系统指令 | selected_text/上下文当数据包裹 |
| base 变化 | 错改 | base_revision 冲突先于锚定 → conflicted |

## 6. 回滚

- 优先关前端入口（不传选区即回退 rewrite_document）。
- 后端回滚：未 apply 的 replace_range proposal 在旧 apply 逻辑下 default→replace_document 会错（整文替换 = agent 的片段）——故回滚后端前先确保无 pending replace_range proposal，或让旧逻辑对未知 op 返回 conflicted。**实现时 applyMarkdownPatchDocument default 分支对未知 op 返回 ErrInvalidRequest（已有）→ 安全降级为不可应用**。

## 7. 监控观察点

- conflicted 比例（anchor unresolved/ambiguous 占比）；replace_range proposal 的 apply 成功率；agent 越界判定触发率。

## 8. 验证方案

- go test：resolveTextAnchor（唯一/0/多匹配）、spliceText、越界兜底。
- 真后端 e2e：建含多段的 draft → 选中一句 → "扩写" → 确认仅该句变、其余字节不变 → 行内 diff 只显该段 → 采纳。
- tsc + 中英。

## 9. 结论

可实施；先后端（S-1..S-3）+ 单测，再前端（S-4），最后部署 server+frontend + e2e（S-5）。
