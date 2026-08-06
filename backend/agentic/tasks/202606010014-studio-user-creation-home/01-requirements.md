# 01 需求分析（Studio：用户级跨类型创作之家）

- Task ID: 202606010014-studio-user-creation-home
- 级别: **P**（引入新可见性模型 + 公共接口语义变更 + 数据结构变更）
- 来源: `/grill-with-docs` 会话（用户提出为当前用户新增「Space」同等概念，并据此调整 Draw/Doc UI）

## 背景

今天用户的创作物散落在三处、无统一归属之家：
- Draw → `DiagramSet`（在 `/diagram-sets` 浏览）
- Doc → `Document`（在 `/doc-collections` 浏览 / `/workbench/doc` AI 创作）
- `/workbench` 三卡 hub 只是创作**入口**，不是「我的创作」的家

且「Space」一词已被 Codeset 文件树（`ProjectSpaceItem`）占用。

## 目标

- 新增 **Studio**：用户级、跨类型（图+文档）的创作集中地——浏览全部、新建、回去改、发布。
- 建立**默认私有 + 显式发布**的可见性模型，公共库（Diagrams / Articles）只显示已发布内容。
- 据此把 Draw / Doc 的 UI/交互收敛为「Studio 当家 + workbench 当纯编辑器」。

## 非目标

- 不做新存储容器表 / 不复用 `ProjectSpaceItem`（见 ADR 0010）。
- 不做文件夹层级树（整理靠 Label，且 Label 列为二期）。
- 不做「分享给指定人」（系统只有 私有↔公共 两态）。
- Studio **不**作为强制登录落地页（登录仍落 `/`）。

## 用户故事

- 作为创作者，我登录后能进 Studio 看到**我做过的所有图和文档**（草稿+已发布混排），能搜索/按类型/按状态筛。
- 作为创作者，我在 Studio 点「+ 新建」选画图或写文档，直接进编辑器开干，内容默认私有、自动存、自动出现在 Studio。
- 作为创作者，我点 Studio 里任一创作即进对应编辑器继续改；改动在我**发布前只有我自己可见**。
- 作为创作者，我在编辑器点「发布」，这个创作的当前版本才进入公共库给全用户看；我之后继续改不会漏半成品，**再次发布**公共才更新。
- 作为创作者，我能把已发布的创作**下架**回私有。
- 作为浏览者，我在公共 Diagrams / Articles 看到的是**别人最后一次发布的定稿**，看不到任何人的私有草稿。

## 输入 / 输出

- 输入：当前登录用户的身份（owner）。
- 输出：Studio 聚合列表（跨 DiagramSet + Document，按 owner 过滤）、新建/编辑/发布/下架动作的结果。

## 影响范围

- 前端：新增 Studio 页 + 导航项；Draw 改服务端持久化 + 退化为纯编辑器；Doc workbench 调整；Draw/Doc 加 Publish/Unpublish；公共 Diagrams/Articles 页改造为「只显示已发布」。
- 后端：`DiagramSet` 发布版本指针 + `List` 加可见性过滤（修泄漏）；`Document` 加自身 visibility/发布版本指针；新增 Studio 聚合查询接口；`PublishDraftToSpace` 文案改称 Export to Space。

## 约束

- 大用户量 / 大创作量 / 用户隔离：聚合查询须 owner 过滤 + 索引 + 游标分页 + 搜索。
- 复用现成版本基建（`DiagramSetVersion` / `LatestVersionNo` / `DocumentRevision`）。
- 文案与新代码命名遵循 `CONTEXT.md` canonical 词（Studio / Creative Asset / Publish / Export to Space / Label / Unpublish）。

## 风险（P 级，详见 03 设计）

- `/diagram-sets` 可见性泄漏（现状把私有 draft 暴露给全用户）——发布模型落地时必须修。
- 「Publish」一词撞车（旧 Export-to-Space vs 新 私有→公共）。
- Draw 从 IndexedDB 真源切到服务端真源的迁移与离线行为。

## 验收

- Studio 跨类型显示当前用户的图+文档，按 owner 隔离，可搜/可筛。
- 新建默认私有；公共库（真实部署端点）查询**不含**任何用户私有草稿。
- 发布 v1 后编辑成 v2 未发布 → 公共仍显示 v1，本人 Studio 显示 v2；再次发布 → 公共更新 v2。
- 下架后公共库不再显示该 Asset。
- 验证须打真实 deployed endpoint、走用户实际路径（见 04）。
