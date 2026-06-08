# 01 需求分析

## 背景

用户已确认 `Composer Context Resolution Module` 的三条底层约束：版本化范式引用统一使用版本 id；Fork-first 允许平台 `system/builtin` 资源例外；新 Module 拥有解析、可见性、预算与解析结果语义，各 surface 只做 Adapter。

## 目标

把已经确认的新领域词补入 `CONTEXT.md`，避免后续架构讨论和实现继续使用漂移命名。

## 非目标

- 不修改业务代码。
- 不设计具体 Go Interface。
- 不改变 ADR 0015 的前端 Composer registry 规则。

## 验收

1. `CONTEXT.md` 增加 `Composer 上下文解析（Composer Context Resolution）` 词条。
2. 词条明确 version id、Fork-first system/builtin 例外、inline/handle 与 surface Adapter 分工。
3. 文档格式检查通过。
