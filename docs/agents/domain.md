# 领域文档

说明 engineering skill 在探查代码库时如何消费本仓库的领域文档。

## 探查前先读

- 仓库根的 **`CONTEXT.md`**；或
- 仓库根的 **`CONTEXT-MAP.md`**（如存在）——它会指向每个上下文各自的 `CONTEXT.md`，按主题取相关的读。
- **`docs/adr/`**——读涉及当前工作领域的 ADR。multi-context 仓库还需查阅 `src/<context>/docs/adr/` 下的上下文级决策。

如以上文件不存在，**静默继续**：不要主动提示缺失，不要建议预先创建。生产者 skill（`/grill-with-docs`）会在术语或决策真正定型时按需创建。

## 文件结构

本仓库为 single-context 布局：

```
/
├── CONTEXT.md
├── docs/adr/
│   ├── 0001-xxx.md
│   └── 0002-xxx.md
└── ...
```

## 使用 glossary 的词汇

当输出（issue 标题、重构建议、假设、测试名）涉及领域概念时，必须使用 `CONTEXT.md` 中定义的术语，不得漂移到 glossary 明确避免的同义词。

如发现某概念尚未入 glossary，那是个信号——要么你在引入项目未使用的语言（应重新考虑），要么存在真实缺口（标记给 `/grill-with-docs`）。

## 标记 ADR 冲突

若输出与某条 ADR 抵触，必须显式标出，不得静默覆盖：

> _与 ADR-0007（事件溯源订单）相冲突——但值得重新讨论，因为……_
