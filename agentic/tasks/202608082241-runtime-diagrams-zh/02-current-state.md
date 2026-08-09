# 现状分析

task-id：`202608082241-runtime-diagrams-zh`

## 当前文章

`01-业务全景与总体架构.md` 的 5.2.1–5.2.4 已分别引用四张 1536×1024 英文 PNG：

- `01-runtime-process-map-source-verified.png`
- `01-gin-api-goroutine-model-source-verified.png`
- `01-analysis-worker-concurrency-source-verified.png`
- `01-go-gmp-scheduling-source-verified.png`

四图的项目结构已经在上一任务 `202608081323-runtime-structure-diagrams` 中按源码、Compose 与只读运行快照审计，并保存事实账本和最终 checksum。

## 问题

图中文字以英文为主，适合保留准确术语，但连续说明句对中文面试复习不够友好。直接替换英文图会失去逐图比对条件，因此采用并列双版本。

## 风险

Image Gen 本地化可能造成：

- 误译专业术语；
- 中文错字或额外文字；
- 文本重排导致卡片或连线漂移；
- 漏译说明性文字；
- 无意改变节点数量、父子关系或箭头方向。

每张图必须以英文原图作为 edit target，并用术语保留表和拓扑不变量逐项检查。
