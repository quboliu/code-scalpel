# 01 需求分析 — 把 templates(diagram) 模块融合进 diagram-sets

## 文档信息

- Task ID: 202605182307-merge-templates-into-diagramsets
- 任务级别: **P 级**（涉及多表 schema 变更 + 公共接口变更 + 多 API 兼容层）
- 日期: 2026-05-18

## 需求背景

经前期穷尽盘点，仓库存在两个概念重叠的"图相关"模块：

| 模块 | 入口 | 主表 | 现状 |
| --- | --- | --- | --- |
| ① 图表模板 | `/graph-templates` | `templates`（kind='diagram'）| **列表空**，因 `EnsureSystemTemplates` 已 dead code |
| ③ 图集 | `/diagram-sets` | `diagram_sets`（source_kind=builtin/user/ai_generated）| 143 builtin（137 from templates dirs + 6 P1） |

两者承载几乎相同的用户意图（"可复用的图样本"），但走两条完全独立的数据/API/UI 路径，造成：

- 同一份 d2/mermaid/graphviz 文件按"做模板"还是"做样本"理解，落到不同表
- 用户在 /draw 创建的图只进 diagram_sets，**永远不会成为"模板"**
- templates 表带的高级能力（版本管理、参数化 ParamPanel、与工作台 codeset 绑定、双向链接 doc-links、LLM 结构提取 extractions）在 diagram_sets 上完全缺失
- /graph-templates 这个 navbar 入口对普通用户而言是空壳

业务目标：**两个模块合并为一个，diagram_sets 主导，吸收 templates 的全部高级能力，下线 /graph-templates 入口**。

## 目标

主目标：

1. 物理表层面：`diagram_sets` 扩字段 + 新建 3 张关联表，吸收 templates 体系全部能力
2. API 层面：新增 `/diagram-sets/*` 完整 endpoint 集，旧 `/templates/*` 保留并打 Deprecation header
3. 前端层面：新增全屏详情页 `/diagram-sets/[id]` 承载 templates 的高级能力；列表页加新建入口；抽屉加跳详情链接
4. navbar 层面：删除 `/graph-templates` 入口，路由保留并 redirect 到 `/diagram-sets`
5. 不丢功能：templates 模块所有字段、API、UI 元素都有明确归宿（见 03-design.md 详细映射表）
6. 不造成混乱：8 条归一化规则统一术语和语义（见 03-design.md）

副目标：

7. 留 30 天 Deprecation 冷却期；过后另起任务做"M7 物理下线"（不在本次范围）
8. 数据迁移脚本写好备用：当前 templates 表实质为空，脚本是 no-op，但代码 + 单测落齐

## 非目标

- M7 物理下线 templates 表 + 旧 endpoint（30 天冷却期后另办）
- 修复 A/B/C 三个独立 bug（已识别但属另一任务，见 [task #18]）：
  - A: `/draw#load-diagram=:id` 死链
  - B: builtin 缺 thumbnail，列表无封面
  - C: 抽屉无内嵌渲染预览
- 不动 `/analysis-templates`（card_decks 体系，完全独立）
- 不动 `/doc-collections`（documents 体系，独立）
- 不动 ` templates(kind='document')`（前端无消费方，本来就是孤儿，与本融合无关）

## 输入

- 现有 6 张相关表：`templates / template_versions / template_categories / template_extractions / codeset_templates / document_links`
- 现有 4 套 handler：`pkg/api/template / pkg/api/extraction / pkg/api/doclink / pkg/api/workspace`
- 现有前端 2 个页面：`/graph-templates`（列表+详情）+ `/diagram-sets`（列表+抽屉）
- 现有 seed: `EnsureBuiltinDiagramSetsFromTemplates`（137 张图入 diagram_sets）+ `EnsureSystemDiagrams`（6 张 P1）
- 前期讨论纪要（在主对话中）：能力对照表 + 归一化规则 + 分阶段实施

## 输出

- diagram_sets 扩字段 SQL 迁移
- 3 张新表：`diagram_set_versions / diagram_set_extractions / codeset_diagram_sets`
- 后端：4 个新 handler module 接 diagram_set 体系
- 前端：全屏详情页 `/diagram-sets/[id]/page.tsx` + 列表"新建"按钮 + 抽屉跳详情入口
- navbar 改造 + redirect
- 旧 templates/* endpoint Deprecation header
- 完整 5 份交付文档 + commands.md

## 影响范围

| 层 | 影响 |
| --- | --- |
| 数据库 | 扩 diagram_sets 表 + 3 张新表（AutoMigrate）。不动 templates / template_versions / template_categories / template_extractions / codeset_templates / document_links 任何已有字段 |
| 后端 API | 新增 `/diagram-sets/*` 系列约 12 个 endpoint；旧 `/templates/*` 保留并打 Deprecation header（行为不变） |
| 后端 service 层 | 新建 `pkg/api/diagramset/versions.go / extractions.go / doclinks.go / workspace_binding.go`；旧 template service 保持原状 |
| 前端 page | 新增 `/diagram-sets/[id]/page.tsx`；改 `/diagram-sets/page.tsx` 加新建按钮；改 `DiagramDetailDrawer.tsx` 加跳详情按钮；改 `top-navbar.tsx` 删 graph-templates 入口；改 `/graph-templates/page.tsx` 和 `/graph-templates/[templateId]/page.tsx` 加 server-side redirect |
| 前端 api.ts | 新增 `api.diagramSets.versions / extractions / links / search / workspace` 等命名空间 |
| /draw 集成 | 不动（DiagramLibrary 入口仍可用） |
| 其他模块 | `/analysis-templates / /doc-collections / /draw / /codesets` 不动 |

## 约束条件

- 遵循 CLAUDE.md「调试纪律」：每个 milestone 必须有症状级证据（API 返回 + 数据库行 + 前端 SSR 200，不能用"编译通过"代替）
- 遵循 CLAUDE.md「文档语言规则」：所有落盘文档使用新加坡中文
- 遵循 CLAUDE.md「P 级附加要求」：本任务必须出风险评估 + 回滚方案 + 灰度建议 + 监控观察点（在 03-design.md）
- 兼容期内（M1-M6 之后到 M7 物理下线前）：旧 `/templates/*` 路径返回 200 且数据正确，仅响应头标 Deprecation
- 每个 milestone 独立可回滚（git revert 单次）
- builtin 行的可编辑性收口：name/description/tag/source 一律不可改

## 风险点

1. **AutoMigrate 在新表上跑挂** → 本地 1 次 down -v 后重新跑验证；不在生产直接 AutoMigrate
2. **diagram_set_versions seed 同步插入失败** → 包装在事务里；失败时整批回滚不留 partial
3. **旧 /templates/* 仍被前端某处调用未发现** → grep 全代码扫调用方；保留 endpoint 兼容期 30 天
4. **/codesets 工作台的"绑定模板"功能依赖旧 codeset_templates 表** → M2 新建 codeset_diagram_sets 表 + 兼容层；旧 binding service 同时支持读两个表
5. **embedding 索引在新行触发** → diagram_sets 已有 enqueueReindex，新增 version 不应重复触发；逻辑要明确
6. **数据迁移脚本顺序** → 当前 templates 表实际为空，no-op；脚本完整写好以备未来真要迁移时直接用
7. **前端类型系统 Template vs DiagramSet** → api.ts 加新类型 DiagramSetVersion / DiagramSetExtraction 等，避免和 Template 旧类型混

## 验收标准

P 级任务必须穷尽验收，共 25 项：

### 数据层（5 项）
1. `ALTER TABLE diagram_sets` 新增 5 列后，原 143 builtin 行 status 默认填 'active'，slug 默认填 slugify(name)
2. 三张新表 AutoMigrate 跑通，列与 templates 对应表一一对齐
3. seed 重跑后每个 builtin diagram_sets 行对应 diagram_set_versions(v1) 存在且 template_body=source
4. 旧 6 张表（templates / template_versions / ...）字段、约束、索引零变化
5. 二次启动幂等：143 / 20 / 7 / 0 不变，diagram_set_versions 不重复插

### 后端 API（10 项）
6. `GET /diagram-sets/:id/versions` 返回 builtin 的 v1
7. `POST /diagram-sets/:id/versions` 能产出 v2，latest_version_no 更新到 2
8. `GET /diagram-sets/:id/versions/:vid` 单版本可读
9. `POST /diagram-sets/:id/versions/:vid/extract` 触发提取，返回 extraction_id
10. `GET /diagram-sets/:id/extractions` 列出提取
11. `GET/PUT /extractions/:id` 单提取 CRUD
12. `GET /diagram-sets/:id/links/outgoing` `/backlinks` 双向链接
13. `POST /diagram-sets/:id/versions/:vid/links/sync` 同步链接
14. `POST /projects/:pid/workspace/diagram-sets` 绑定到 codeset，返回 binding
15. 所有旧 `/templates/*` 仍 200，且响应头含 `Deprecation: true`

### 前端（7 项）
16. `/diagram-sets/[id]` 全屏页面 SSR 200，渲染 ParamPanel + 版本时间线 + 「添加到 Codeset」 select
17. 在全屏详情页"保存存档"产出 v2，时间线刷新
18. 全屏详情页"恢复"按钮把 source 回到旧版本
19. `/diagram-sets` 列表页右上角"新建"按钮可见，弹表单（name + engine + slug 预览）
20. `DiagramDetailDrawer` 抽屉里出现「打开完整编辑器 →」按钮，跳 `/diagram-sets/[id]`
21. navbar 中"图表模板"入口消失
22. 浏览器访问旧 URL `/graph-templates` 自动 302 到 `/diagram-sets`

### 整体 + 监控（3 项）
23. /codesets 工作台中"已绑定的模板"区块能显示新表绑定的图集
24. 二次启动后 codeset_diagram_sets 内已有 binding 不被冲掉
25. 后端日志：旧 `/templates/*` 被调用时打一行 warn（带 caller path），便于 M7 物理下线前盘点剩余调用方
