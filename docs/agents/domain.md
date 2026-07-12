# 领域文档消费规则

本仓采用多上下文布局。工程技能在走查或修改代码前，按以下顺序取得领域事实：

1. 读取根目录 `CONTEXT-MAP.md`，定位与任务相关的 context。
2. 读取该 context 的 `CONTEXT.md`；目前登记的是 `src/components/studio/CONTEXT.md`。
3. 检查根 `docs/adr/` 及 context 内的 `docs/adr/`，只读取触及当前范围的 ADR。

上述文件不存在时静默继续，不为填补目录而预先制造领域文档；领域术语或决策真正明确后，再由生产者技能按需建立。

## 领域词汇

Issue 标题、重构建议、诊断假设与测试名称必须使用相关 `CONTEXT.md` 定义的词汇。若所需概念未在 glossary 中出现，先判断是否误用了项目没有采用的同义词；确认是领域缺口后，再记录给 `/grill-with-docs`。

## ADR 冲突

输出若与既有 ADR 冲突，必须明确标注冲突的 ADR 与重新开启决策的理由，不得静默覆盖。
