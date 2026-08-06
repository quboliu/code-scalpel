# 05 交付总结与闭环

task: 202606021500-builtin-diagrams-market-home

## 问题

用户反馈「/diagram-sets 是空的，图搞哪儿去了」。

## 根因（一手证据）

资产模型重设计后：`/diagram-sets` 改为 owner-scoped「我的图」（`scope=mine`，排除 builtin），公共浏览迁到 `/market`。但 Market 的 `listPublicDiagrams` 仍硬编码 `source_kind='user' AND published_version_no IS NOT NULL`，**排除了 builtin**。

→ 141 张平台 seed 的 builtin 示例图（`owner_id=NULL`）在新 UI 任何页面都不可见（仅后端 `scope=public` 仍返回 141）。这与 ADR 0013 R2「builtin = public 平台账户持有、公共浏览统一在 Market」冲突，是重设计遗留的可见性回退。

## 变更

1. **后端** `pkg/api/market/service.go`：`listPublicDiagrams` 谓词改为
   `source_kind='builtin' OR published_version_no IS NOT NULL`（与 `diagramset.publicScopeWhere` 同构）。builtin 作为平台持有的 public 资产上架 Market。
2. **前端** `/diagram-sets`：图 Tab 空态由「没有匹配的图集」改为引导组件 `EmptyMine`——说明示例库已移到 Market，提供「去 Market 浏览」「新建图」入口。
3. **前端** `/market`：读取 `?type=diagram` 查询参数初始化分类筛选，支持深链直达。

无 schema 变更、无数据迁移。

## 闭环验收

- ✅ `GET /market/assets?type=diagram` = **141**（修复前 0）。
- ✅ `/market` 页可见示例图卡片 + Fork 按钮，0 console error。
- ✅ `/diagram-sets`（mine）仍 owner-scoped（total=0），空态有清晰引导，0 console error。
- ✅ 数据零丢失：141 图 / 45 文不变。
- ✅ builtin 可 fork（`Fork` 源谓词含 builtin，已具备）。

## 部署

main 已构建并 recreate 到 live（project=deployments）server + frontend；21 容器健康。

## 状态

**已闭环上线。**
