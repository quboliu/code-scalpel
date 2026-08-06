# 01 需求分析：旧图范式系统收编（第二批）

- **task-id**：202607160307-diagram-paradigm-consolidation
- **任务级别**：P（删数据库表、删公共 API、改 drawchat 注入路径）
- **需求来源**：2026-07-16 用户裁决（AskUserQuestion 原话）——「废弃收编，不要适配，而是汲取旧范式有价值的内容，融合到新范式体系中，然后彻底丢弃旧的」；本日用户指令「继续搞第二批：旧图范式收编」。
- **跨仓**：backend 为主（本目录），frontend 同 task-id 目录联动。

## 一、背景

1. 范式体系三代并存（202607142230 定案统一双链模型后遗留）：旧 engine-bound 图范式（DiagramTemplate，`pkg/api/diagramparadigm/`）与统一范式（Paradigm）双轨。202607160057 镜像空间、202607160213 高级感重塑均以统一范式为主体，旧「图范式」Tab 在 strangler 保留期。
2. **运行产物取证（2026-07-16 直查生产库 codescalpel-postgres）**：
   - `diagram_templates` **0 行**、`diagram_template_versions` **0 行**
   - `diagram_sets` 403 行中 `bound_diagram_template_version_id` 非空 **0 行**
   - Market 可上架（public+published+active）**0 个**
   - 对照：统一范式 `paradigms(target_kind=diagram)` **407 个**、`paradigm_asset_links(asset_kind=diagram)` **407 条**（抽取管道全覆盖）
3. 结论：**「汲取有价值内容」的对象为零**——旧系统是零使用的死代码 + 空表。收编简化为「纯删除 + 消费路径对等切换」，无数据迁移。

## 二、目标与非目标

### 目标

1. **彻底删除旧图范式系统**：后端 `pkg/api/diagramparadigm/` 包、`/api/v1/diagram-paradigms*` 与 `/api/v1/diagrams/:id/paradigm*` 路由、`diagram_templates`/`diagram_template_versions` 表（含 AutoMigrate 注册与 DROP）、DiagramSet 上 4 个绑定列、Market `diagram_paradigm` 资产类型、OpenAPI 契约对应 path/schema、相关测试。
2. **前端同步删除**：diagram-sets 列表页「图范式」Tab（DiagramParadigmWorkspace 全家）、diagram 详情页 ParadigmBindingStatus 绑定面板、`api.diagramParadigms`/`api.diagramParadigmBinding` domains 与类型、Market 类型注册、专属 i18n、相关单测/ST 用例。
3. **零功能损失的对等切换**：drawchat 生成时的范式注入源从旧 `LoadBoundParadigmBody`（绑定版本注入，实际使用为 0）切换到**统一范式**（该图 `paradigm_asset_links` 反查合参注入 + composer 显式 `@范式` 引用，与 generation/doccreation 的 paradigmreference 路径对齐）。旧「图级持久绑定」语义由统一双链天然表达（图挂范式链）。
4. 孤儿组件顺手清理：`doc-collection/ParadigmWorkspace` 全家（零挂载，前端探索已实证）——属于旧代 UI 残留，一并删。

### 非目标

1. **不动写作范式（DocumentTemplate）**：第三批另立（本次取证 document_templates 2 行、绑定 0，届时同法处置）；`/doc-creation/paradigms` 路由本次保留。
2. 不实现统一范式 Market 发布（router.go TODO Phase A）：旧类型上架数为 0，退役不构成功能损失；Phase A 另行立项。
3. 不改统一范式自身的模型与 API。

## 三、用户故事

1. 我打开 `/diagram-sets` 不再看到与统一范式打架的「图范式」Tab；范式入口只有一个：✦ 翻转开关进范式空间。
2. 我在 studio 画图时引用范式（`@范式` 或图上已挂的范式链），生成结果遵循章法——注入走统一范式，行为与文档生成一致。
3. 作为维护者，代码库里搜「paradigm」只有一套系统，不再有 DiagramTemplate 迷惑后来人。

## 四、约束、风险与 P 级附加要求

- **风险评估**：
  - R1 删表：生产表为空（实证），DROP 无数据损失；风险≈0。
  - R2 删公共 API：外部调用方仅前端（同批删除）；OpenAPI 漂移门禁强制契约同步。
  - R3 drawchat 注入切换：旧路径实际注入次数为 0（绑定 0），切换后行为变化面为零；新增统一范式注入属升级。回归靠 ST smoke（D 组画图钉子）+ 全量 test:st 验收。
  - R4 误删统一范式代码：删除清单以两路 Explore 引用面报告为准，`ParadigmSoulStrip`/`api.paradigms`/`pkg/api/paradigm` 为保护名单。
- **回滚方案**：两仓各一个独立 commit，`git revert` 即回滚代码；表恢复 = 回滚后 AutoMigrate 自动重建（空表，无数据回填需求）。`rollback.sql` 落盘 DROP 的逆操作（CREATE 由 AutoMigrate 承担，SQL 仅记录列恢复语句备查）。
- **灰度/分批**：阶段 A（本任务）删代码删路由 + drawchat 切换 + 部署观察；阶段 B（同任务收尾）ST 全量绿后执行 DROP TABLE / DROP COLUMN。表在阶段 A 期间保留（无人读写），即 strangler 最后保留窗。
- **监控观察点**：部署后 ① drawchat 生成成功率（ST smoke + 手工一次真实生成）；② 服务端日志无 diagram_templates 相关查询错误；③ `/api/v1/market/assets` 正常（类型退役后无 500）；④ 前端 console error 0。

## 五、验收

1. 后端：`make gate` 绿（含 OpenAPI 漂移、覆盖率棘轮不降）；`grep -ri "diagramparadigm\|diagram_template\|DiagramTemplate"` 仅剩历史任务文档命中。
2. 前端：`npm run gate` 绿；`/diagram-sets` 单视图收敛；ST smoke 4/4；studio 画图真实生成一次成功（带统一范式引用）。
3. 生产库：阶段 B 后 `\dt diagram_template*` 无表；`diagram_sets` 无 bound_* 列。
4. frontend-verify 走 `/diagram-sets` 与 studio 路径，console error 0。
