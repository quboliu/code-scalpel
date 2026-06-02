# 05 交付总结与闭环

task: 202606021800-market-reference-diagram-paradigm

## 目标达成

补齐资产平台双轨（ADR 0013）的 **Reference（借用指针）**——fork 已实装的另一半。v1 切片 = 图 ↔ public 图范式：借用别人公开的图范式绑定到自己的图，跟随上游（钉版本 + 可升级提示），上游撤回走快照兜底。

## 变更（3 切片）

### S1 后端（commit f6e31de）
- DiagramSet 加 `bound_paradigm_body_snapshot` / `_snapshot_engine` / `_snapshot_version_no` 三列 + 幂等迁移；借用/升级时同步写命中版本 body 快照。
- `bindVisibleTemplate`（visibility IN system,public OR owner）放开 binding 读路径到可借用他人 public 范式；`findVisibleTemplate`（其它读路径）、`findMutableTemplate`（借用不可编辑）保持受限。
- `LoadBoundParadigmBody` 加快照兜底：上游撤回/删除/归档后回落快照（引擎仍双校验，漂移既不注入也不兜底）。
- `GetDiagramParadigmBinding` 补 `upstream_withdrawn` + `snapshot_version_no`。
- 3 个 Reference 单测 + 修复既有 drawchat 测试 schema 漂移。

### S2 前端借用入口
- Market `diagram_paradigm` 卡片加「借用 Use」按钮（与 Fork 并列，tooltip 区分借用=跟随 vs Fork=拷贝）。
- 新增 `BorrowParadigmDialog`：选我的同引擎图（scope=mine + engine 过滤）→ 取范式 default_version → PUT binding。
- `DiagramParadigmBindingResponse` TS 接口补 upstream_withdrawn/snapshot_version_no；i18n（中英）。

### S3 前端绑定面板
- 新增 `ParadigmBindingStatus`：图详情页（仅 owner 可见）展示当前绑定范式 + 版本 + 「可升级」按钮（升级）/「已是最新」/「上游已撤回停留快照 v{n}」+ 解绑。
- 挂在 `/diagram-sets/[id]` 属性参数与存档点之间；i18n（中英）。

## 闭环验收

- ✅ build + 单测（含 3 Reference）+ tsc 全绿。
- ✅ 迁移 live 跑通；API e2e：借用→绑定+写快照→撤回→快照兜底态，全部期望命中。
- ✅ puppeteer：Market 借用按钮 + 图详情绑定面板渲染，0 console error，无 raw i18n key。
- ✅ 测试数据清理，基线 141/45 恢复。

## 决策落实（v1）

- Q1 范围：图↔public 图范式 ✓
- Q2 跟随：钉版本 + 可升级提示（复用 CanUpgrade/Upgrade）✓
- Q3 悬垂：保留最后版本快照兜底 ✓

## 非目标（后续）

- 文档↔写作范式 reference（v2）；@项目引用 public codeset（v3）；跨引擎 reference（防漂移保持禁止）。

## 状态

**已闭环上线。** Fork（拷贝）+ Reference（借用）双轨在图范式上完整成形。
