# 01 需求分析 —— builtin 图集在新资产模型下「无家可归」修复

task: 202606021500-builtin-diagrams-market-home

## 背景

资产模型重设计（ADR 0013 R2）把 `/diagram-sets` 从「公共只读图库」改造成「我的图」资产模块（owner-scoped，`scope=mine`，排除 builtin），公共浏览迁到新的 `/market`。

但平台 seed 的 141 张 builtin 示例图（`owner_id=NULL`、`source_kind='builtin'`）：

- 在 `/diagram-sets`（`scope=mine`）被排除 → 该页对未自建图的用户显示空。
- 在 `/market` 也被排除：`listPublicDiagrams` 硬编码 `source_kind = 'user' AND published_version_no IS NOT NULL`，注释「builtin 不属于社区创作，故排除」。

结果：141 张示例图在新 UI 里**任何页面都看不到**（仅后端 `scope=public` 仍返回 141）。用户反馈「/diagram-sets 是空的，图搞哪儿去了」。

## 目标

- 让 141 张 builtin 示例图在新 UI 重新可见、可浏览、可 fork。
- 落点与北极星一致：ADR 0013 R2 明确「builtin/system = public 且平台账户持有，公共浏览在 Market，不单列一档」→ builtin 图集应出现在 **Market**。
- `/diagram-sets`（我的图）保持 owner-scoped 语义不回退；空态给出明确引导（去 Market 浏览 / 新建图）。

## 非目标

- 不回退 `/diagram-sets` 到旧公共库语义。
- 不改 builtin 只读不可编辑规则。
- 不动文档/codeset/skill 的 Market 谓词（本次只修 diagram）。

## 用户故事

- 作为新用户，进入 `/market` 能看到平台预置的示例图库，可点开浏览、可一键 fork 到「我的图」开始改。
- 作为用户，进入 `/diagram-sets` 看到空列表时，能明白「示例库在 Market」并知道如何新建。

## 输入输出

- 输入：现有 `diagram_sets` 表 141 行 builtin（`owner_id=NULL`）。
- 输出：`GET /market/assets?type=diagram` 返回包含 builtin 的公共图集；`/diagram-sets` 空态有引导文案。

## 影响范围

- 后端：`pkg/api/market/service.go` `listPublicDiagrams` 谓词。
- 前端：`/market` 无需改（不显示 owner，NULL owner 渲染正常；fork 已支持 builtin）；`/diagram-sets` 空态文案。

## 约束

- builtin owner_id 为 NULL，Market 卡片不显示 owner，渲染无碍（已核验前端无 owner 字段）。
- diagramset `Fork` 已支持 builtin（`publicScopeWhere` 含 builtin，step2 直接读 `src.Source`）。

## 风险

- Market 图集数从 0 跳到 141，属预期（恢复可见性）。低风险。

## 验收

- `GET /market/assets?type=diagram` total = 141（builtin 全部上架）。
- Market 页可见示例图卡片、可 fork。
- `/diagram-sets`（mine）仍为 owner-scoped（admin 自建为 0 时空态有引导）。
- 数据零丢失（141 图 / 45 文不变）。
