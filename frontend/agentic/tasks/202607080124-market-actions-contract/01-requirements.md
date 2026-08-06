# 需求：Market 前端消费资产动作契约

- task-id：`202607080124-market-actions-contract`
- TODO：`TODO-005`
- 范围：前端 Market Quick-look、Market 类型、OpenAPI/codegen、商业 e2e

## 目标

Market 资产卡片和 Quick-look 的按钮可见性由后端 `actions` 决定。前端 runtime adapter 只负责执行动作，不再单独决定按钮是否出现。

## 不变量

- 没有 `actions` 或 `actions` 不包含某动作时，前端必须 fail closed。
- runtime adapter 不存在时，即使后端返回动作，也不能显示无法执行的按钮。
- OpenAPI 和生成类型必须同步新增字段。
