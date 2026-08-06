# 需求：AssetDescriptor / AssetRegistry 最小深 Module

- task-id：`202607080331-asset-descriptor-registry`
- TODO：`TODO-010`
- 范围：后端 `pkg/assets` + Market 聚合流程

## 目标

把 Market 当前按 asset kind 手写的商业动作与能力规则，收口到 `pkg/assets` 的资产描述 Module。第一版只服务 Market，不做全站 Composer / Studio / publish / fork 的一次性大迁移。

## 不变量

- 现有 Market 五类资产行为保持。
- `actions/capabilities` 的语义来源必须从 Market DTO 附近移到 `pkg/assets`。
- Market 主聚合流程不能继续为每类资产写一段独立 if；新增资产类型时应新增注册项，而不是改主流程。
- 不引入数据库总表，不改变现有表结构。
- 不降低 JWT、owner、visibility、published pointer 现有约束。
