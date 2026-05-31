# 01 需求分析

- Task ID: 202605310927-doc-range-edit-operation
- 日期: 2026-05-31
- 级别: **P**（后端公共接口 / 编辑契约变更：新增 proposal operation 类型）
- 背景: doc workbench 选区加入对话（F2）已上线，但"扩写这句话"会整文替换。

## 痛点（已用代码定位）

doc-creation 编辑粒度只有 `replace_document` / `append_section` / `replace_section`（按标题）；前端选区编辑也走 `rewrite_document`→`replace_document`。**缺"按选区精准替换"操作**，所以针对一句话的指令变成整文重写。

## 目标

新增 **`replace_range`** 编辑操作：用户选中一段文字 + 指令 → agent 只改这段、不动其余，像 Cursor 的定点编辑。

## 非目标

- 不改既有 replace_document/append_section/replace_section（纯增量）。
- 不做多选区/多范围批量编辑（单选区先行）。
- 不引入 per-hunk 部分应用（仍整 proposal 应用，沿用 S-5 方案 B）。

## 用户故事

1. 作为写作者，我希望选中一句话说"扩写"，AI 只把这句扩写、文档其余不动，以便精准打磨而非整篇重来。
2. 作为写作者，我希望选区编辑的提案仍以行内 diff 评审、整体采纳，与现有流程一致。
3. 作为使用者，我希望选区编辑遇到文档已变/选区不再唯一时给明确"请重选/重新生成"，而非错改。

## 验收

| 编号 | 验收项 | 通过标准 |
| --- | --- | --- |
| AC-1 | 精准编辑 | 选中一句 + "扩写" → 仅该句被替换，其余字节不变 |
| AC-2 | 评审一致 | 提案仍走行内 diff（只显该范围改动）+ 整体采纳，落 agent_suggestion revision |
| AC-3 | 冲突降级 | base 变化 / 选区文本不再唯一匹配 → conflicted 提示，不错改 |
| AC-4 | 兼容 | 不传选区仍走 rewrite_document；老 proposal/流程不受影响 |
| AC-5 | 验证 | 后端单测（splice/锚定）+ 真后端 e2e（选区扩写仅改该段）+ tsc |

## P 级附加（详见 03）

风险评估 / 回滚 / 灰度 / 监控观察点 在 03-design。
