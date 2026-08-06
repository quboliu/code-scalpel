# 需求分析：M0 地基清尾

## 背景

v2 概要设计（docs/design/v2-overall-design.md）里程碑 M0：在新增任何 v2 能力之前，把智能层与基座的 strangler 残留、命名漂移、长期挂账全部收口。用户决策（2026-06-11）：M1 Git 双通道降为最低优先级置后（里程碑重排为 Git=M8），M0 先行。

## 目标

完成概设 D1 收口项与技术债清偿：

1. **S1**：删除 planner 旧路径，provider 不支持 tool_use 时配置校验明确拒绝（不做降级伪装）。
2. **S2**：drawchat 陈旧注释清理（取证证实旧单发路径已删，仅余过期注释）。
3. **S3**：Unified QA 常开——删除 `UNIFIED_QA_ENABLED` 开关与旧 text-to-Cypher QA 路径。
4. **S4**：visibility 词表清尾——注释更正、`listPublicDiagramParadigms` 重复字面量 bug 修正、测试 DDL default `'system'` 更正。
5. **S5**：advisor → cody 全面更名（后端包/路由/Engine/DTO 适配层删除 + 前端 store/组件/API 路径）。
6. **S7**：space-backfill 跑完剩余 39 行后退役该 worker 模式。

随任务附带两处文档修正：概设里程碑重排（M1 Git → M8）；概设处置总表两行按取证更正（drawchat 已收口、模板双目录为配对设计非重复）。

## 非目标

- 不引入任何 v2 新功能（pkg/scm、术语册等一概不动）
- 不动统一资产模型（那是 M1）
- 模板双目录不合并（经取证证伪，非技术债）

## 影响范围

- 后端：pkg/agent（planner 删除、advisor 更名）、pkg/api/graph（QA 收口）、pkg/api/market、pkg/api/advisor→cody、router.go、internal/config、cmd/worker（backfill）
- 前端：useAdvisorStore、components/advisor、API 路径
- 部署：docker-compose.yml（UNIFIED_QA_ENABLED 删除）
- 数据：project_space_revisions 39 行 backfill（一次性操作，主栈）

## 风险

- S5 更名改 API 路由，前端调用必须同步，靠 live 冒烟兜底（无线上用户，无兼容包袱）
- S3 删旧 QA 路径前必须确认 unified 路径功能对等（对等才 cutover 纪律）
- S1 删 planner 后不支持 tool_use 的 provider 直接不可用——这是设计意图（D1），需在错误信息中明确指引

## 验收（症状级）

- `planner.go` 不存在；`grep runPlannerBased` 零命中
- Graph QA 在无任何环境开关下走统一循环并正常应答（live 冒烟）
- 代码库（含注释与测试 DDL）`grep "'system'"` 与 visibility 相关零残留
- `/cody/*` API 生效，前端 Cody 对话 live 冒烟通过；代码库 advisor 标识符零残留（历史任务文档除外）
- `project_space_revisions` 待迁移行数为 0；space-backfill 模式代码已删除
- 主栈部署后全功能冒烟通过
