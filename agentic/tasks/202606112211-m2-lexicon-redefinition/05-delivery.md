# 05 交付总结

## 文档信息

- Task ID: 202606112211-m2-lexicon-redefinition
- 需求标题: M2 术语册复现级概念词汇重定义
- 日期: 2026-06-11
- 负责人: Codex

## 1. 需求分析摘要

本任务将术语册从逐文件/函数实现注释改为复现级概念词汇：面向领域专家会使用的概念、方法、状态、方法论与模式，质量标准是词条可组装成 prompt 支撑另一个 LLM 复现原物。

## 2. 现状分析摘要

原实现已有证据采集层三层收口和按 scope 的确定性分桶，但词条结构缺 `category`/`usage`，prompt 仍偏候选词归一，导出缺 reconstruction prompt，存储也可能保留旧口径 dogfood 词条。

## 3. 设计方案摘要

采用端到端扩展方案：schema/DTO/API/UI 增加 `category` 和 `usage`；normalizer 校验缺字段拒收；prompt 重写为 scope 级蒸馏；markdown 导出增加按 scope 分节的 `Reconstruction Prompt`；CSV 追加新列；store 在归一成功后事务性替换当前项目版本并清掉旧口径词条。

## 4. 实施内容

- `lexicon_terms` 模型增加 `category`、`usage`，category 枚举为 `concept|method|state|methodology|pattern`。
- `NormalizedTerm`、API DTO、前端 `LexiconTerm` 类型同步新字段。
- Normalizer 增加 category/usage 校验，继续保留 empty/unanchored evidence 拒收。
- Prompt 改为蒸馏抽象模式、领域概念、方法论与状态词汇，明确禁止逐文件/逐函数职责说明。
- Store 写入改为事务性替换，并清理同项目旧口径词条。
- Markdown 导出增加 `Reconstruction Prompt`，CSV 增 `category`、`usage`。
- 前端术语册页展示 category 与 usage，并扩展搜索提示。
- 补充聚焦单测。

## 5. 验证结果

- `GOCACHE=/tmp/go-build-cache go test ./pkg/lexicon ./pkg/api/artifact`：通过。
- `GOCACHE=/tmp/go-build-cache go build ./...`：通过。
- `GOCACHE=/tmp/go-build-cache go test ./...`：通过。
- `cd web/app && npx tsc --noEmit`：通过。
- `cd web/app && npm run build`：通过；仅有既有 ESLint warnings。

## 6. 闭环结论

已完成用户列出的四项交付物和单测/构建验证要求；未跑 git/docker；报告已写入 `/tmp/m2-redef-report.md`。本任务闭环。
