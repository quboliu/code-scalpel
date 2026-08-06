# 01 需求分析 —— codeset 文件懒接入为统一文档（点开即进文档详情页）

- task-id: `202606050430-codeset-file-lazy-open-as-document`
- 级别：P（公共接口 DocumentResponse 增字段 + promote 行为变更）
- 触发来源：用户「不管哪里来的文档，都要统一接入到 /doc-collections/{id} 这个的功能」——codeset 绑定文档点开没有预览，跳的是 codeset space，不是文档详情页。

## 背景

合并网格里 codeset markdown 文件点开跳 `/codesets/{project_id}/space`（文件浏览器），无文档预览/编辑/标签/范式。built-in 文档点开是 `/doc-collections/{id}` 全功能详情页。后端已有 promote（复制成 Document + `source_space_item_id` 溯源）但非幂等、字段不暴露、卡片也没接这个流程。

## 用户决策（已选定）

**点开即懒接入为文档（lazy get-or-create）**：点 codeset 卡 = 幂等 promote 成真实 Document，跳 `/doc-collections/{id}`，拿全部功能（预览/编辑/标签/范式/发布）；列表对已接入文件去重；不回写 codeset 原文件（沿用现有 promote 复制语义）。

## 目标

1. 后端 promote 幂等：同一 SpaceItem + owner + 未归档已存在则返回原 Document，不再建副本。
2. API 暴露 `source_space_item_id`（供前端列表去重）。
3. 前端：codeset 卡点开 = 调 promote（get-or-create）→ 跳文档详情页；feed 隐藏已接入文件；移除冗余的「提升」按钮。

## 非目标 / 约束

- 不做双向同步 / 实时绑定（Phase C2+ binding，另立）。
- 不改 codeset space 文件本身。
- 双击安全（幂等保证）。

## 验收

- 真实 API：同一 item 连续 promote 返回同一 doc id；DocumentResponse 含 source_space_item_id；doc GET 有 markdown。
- live：点 codeset 卡 → 跳 `/doc-collections/{uuid}` 且渲染预览；已接入文件不再出 codeset 卡；console error=0；go build / tsc / next build 通过。
