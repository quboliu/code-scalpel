# 需求：Market 资产动作契约

- task-id：`202607080124-market-actions-contract`
- TODO：`TODO-005`
- 范围：后端 Market 列表项响应补充 `actions` 与 `capabilities`

## 目标

Market 前端不再从资产类型和前端 runtime adapter 推断按钮可见性。后端在资产列表项上给出当前产品可兑现的动作与能力，前端只消费这个接口并执行既有 adapter。

## 不变量

- `view` 是所有 Market 资产的基础动作。
- 没有后端/前端真实实现的动作不得出现在资产实例上。
- `actions` 描述当前 UI 可暴露的操作。
- `capabilities` 描述资产长期能力，不等同于按钮列表。
- 返回字段必须稳定为数组，空能力返回 `[]`。
