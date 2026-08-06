# 05 交付总结：旧图范式收编（第二批）

- **task-id**：202607160307-diagram-paradigm-consolidation
- **状态**：已闭环（三阶段全部部署验证，全量 ST 结果见 04 §五）

## 变更说明

用户裁决「汲取-融合-彻底丢弃，不做适配层不双轨长存」。运行产物取证（生产库直查）坐实旧 engine-bound 图范式系统零使用（0 模板 / 0 绑定 / 0 上架），统一范式已 407 全覆盖——收编落地为**零迁移纯删除 + 消费路径对等升级**：

1. **后端**（S1）：整删 `pkg/api/diagramparadigm` 与 14 条路由；drawchat 注入源切统一范式并新增 `implicitDiagramReference`（带 `diagram_set_id` 的生成自动合参该图已链的统一范式——旧「手动绑定才注入」从未被使用，新行为无须绑定即带章法，只升不降）；composer @图范式 kind、Market `diagram_paradigm` 类型、worker artifact 旧 loader（切统一表）全链退役；迁移链 fresh-DB 安全化。
2. **前端**（S2，commit 5b38db3）：组件目录/domains/borrow 通道/composer kind 链整删；`/diagram-sets` 收敛单视图，范式入口统一为 ✦ 翻转开关；openapi 契约同步（gen 净删 599 行）；i18n 六语言清理。
3. **阶段 B**（0136）：物理 DROP 两张空表 + `diagram_sets` 4 个绑定列，ledger 实证 applied。

## 闭环验收

后端 gate（含 authz 门 321 条对账）×3 全绿；前端 check 708/708 + pre-push 完整 gate 过；ST smoke 4/4（真实 LLM 走新注入）；浏览器走查三界面 console error 0；旧路由 404；psql 实证表列已删；部署后日志零旧表错误。详见 04。

## 系统性收益

- 范式体系从「三代并存」收敛到**两套**（统一 Paradigm + 写作范式），全仓 `DiagramTemplate` 仅剩命名撞车的保留项（drawtools 检索工具、`{{diagram_template_count}}` 占位符——均与 DiagramSet 相关，已在 02 红线名单注明）。
- drawchat 与 generation/doccreation 的范式注入路径完全同构（同一 `paradigmreference.Resolver`）。

## 遗留与后续

1. **第三批：写作范式（DocumentTemplate）收编**——同一「汲取-融合-丢弃」原则；本次取证 `document_templates` 2 行、文档绑定 0，前端已是孤儿组件，面比第二批更小。待用户点火。
2. 统一范式 Market 发布（router.go TODO Phase A）——旧类型退役无功能损失（上架 0），但统一范式上架 Market 仍是空白，Phase A 另行立项。
3. ADR 0014 建议标注 superseded（文档层，未随本 commit 强改，可在第三批一并收口）。
