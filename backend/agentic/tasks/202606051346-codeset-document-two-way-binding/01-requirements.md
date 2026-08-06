# 01 需求分析 —— codeset 文件 ↔ Document 双向绑定

- task-id: `202606051346-codeset-document-two-way-binding`
- 级别：P（数据模型/保存路径/可能新增表；两侧写链路）
- 触发来源：用户选定下一步「codeset 真双向绑定」。现状是「复制接入」：codeset 文件 promote 成 Document 后，编辑 Document 不回写 codeset 原文件，两边各自演化会分叉。

## 目标

让接入的 Document 与其来源 codeset space 文件**内容保持同步**：
- 在统一文档库（doc-detail）编辑保存 → 反映回 codeset 原文件。
- （理想）在 codeset 浏览器编辑 space 文件 → 反映到对应 Document。

## 非目标 / 边界

- **不做实时协同编辑**（websocket/CRDT 多人光标级），那是另一个量级，明确排除。"双向绑定"指：任一侧改动最终反映到另一侧（保存时/打开时），最终一致即可。
- 不破坏既有 Document 发布/fork 语义（它们依赖 `documents.markdown` 快照）。
- 仅 markdown 文件（promote 本就只支持 markdown）。

## 待用户确认的核心分叉（见 03 设计）

绑定模型：A 回写（Document 保存→space 新 revision，space→Document 打开时刷新）/ B 活绑定（Document 内容即 space 内容，单一真相源）/ C 同步任务+冲突表。以及并发冲突策略。

## 约束

- 两侧均 owner-only；space 有版本链 + `base_revision_id` 乐观锁，Document 无版本/etag。
- 回写要复用 space `createRevision`（CAS 16KB inline/blob + parent 链 + change_summary）。

## 验收（待模型确定后细化）

- 真实 API：doc-detail 改 markdown 保存后，对应 space 文件 `current_revision_id` 推进、内容一致；（若含反向）codeset 改后 Document 打开内容一致。
- 不回归发布/fork；go build / tsc / next build；live 症状级验证；console error=0。
