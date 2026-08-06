# 01 需求分析

## 文档信息

- Task ID: 202606261341-hf-frontend-rebuild-design
- 需求标题: HF 新前端 v1 设计定稿
- 日期: 2026-06-26
- 负责人: Codex
- 关联需求/工单: 用户发起的 `$grill-with-docs` 新前端重做讨论

## 1. 需求背景

用户要从零重做 Code Scalpel 前端。设计语言完全参考本地 HuggingFace clone，业务能力对接现有后端，并覆盖旧前端除图谱 map/cards 和废弃 Studio 外的首版功能。

## 2. 目标与非目标

### 2.1 目标

- 定稿新前端一级导航、Codeset 详情 IA、Market/Search/Settings 等关键边界。
- 明确 v1 负向范围，避免实施时误承诺后端不存在或延期的能力。
- 更新领域词表，记录 Studio/Tack 不再作为产品词出现。
- 产出可供后续 goal 实施引用的设计契约。

### 2.2 非目标

- 本任务不实现前端代码。
- 本任务不新增后端接口。
- 本任务不实现图谱 map/cards/世界坐标/路网可视化。
- 本任务不做 Market 内完整 Fork/Reference 借用 workflow 或统一后端搜索索引。

## 3. 用户故事

1. 作为项目作者，我希望新前端有统一的 HF 风格信息架构，以便后续实现不会在旧 UI 上修补。
2. 作为实现 agent，我希望 v1 范围明确，以便不会把无后端支持的能力误写进首版。
3. 作为使用者，我希望 Codeset、Document、Diagram、Skill 等入口清晰，以便按资产和工作流找到功能。
4. 作为维护者，我希望 Studio 和 Tack 旧词消失，以便产品语言与后端 CONTEXT 保持一致。

## 4. 输入与输出

### 4.1 输入

- 后端 `CONTEXT.md`、`docs/hf-design-system.md`、`docs/hf-design-benchmark.md`。
- 后端 API route 代码。
- 旧前端路由和功能审计。
- 本地 `hugging-face-clone` 参考项目。
- Claude Code 三轮 review / rebuttal。

### 4.2 输出

- `docs/design/hf-frontend-rebuild-v1.md`
- `CONTEXT.md` 词表/歧义补充
- 本任务文档

## 5. 影响范围

- 新前端信息架构与后续实施顺序。
- 后端文档中的产品语言和负向范围。
- 不影响数据库、后端接口和运行时配置。

## 6. 约束条件

- 设计语言借 HF，业务骨架不借 HF。
- 旧前端只作为功能证据，不作为 UI/交互参考。
- v1 不出现 Studio/Tack。
- 功能真源为后端实际路由、旧前端实际页面和 v1 范围的交集。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| 误把 map/cards 之外的图谱能力描述成可视化 | 产生空壳或返工 | 高 | 明确 v1 无任何图谱可视化，只做 Graph Intelligence 表格/文本套件 |
| Market 被误认为完整社区 workflow | 用户看到不能用的 Fork/Reference 借用 | 高 | 明确 v1 只读画廊，Market 内完整 Fork/Reference 借用延期 |
| 全局搜索被误做成 ranked index | 需要新增后端能力 | 中 | v1 只做分区搜索/fan-out 分组 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | IA 单一真相 | 设计文档给出唯一一级导航和 Codeset nav 树 | US-1 |
| AC-2 | 负向范围明确 | 文档明写无图谱可视化、无 Studio/Tack、Market 只读 | US-2 |
| AC-3 | 词表同步 | CONTEXT.md 记录关键产品语言边界 | US-4 |
| AC-4 | 可实施 | Claude 最终 review 不再提出阻断项 | US-2 |

## 9. 结论

- 可进入现状分析与设计落盘。
- 需要在实施 goal 中按此契约拆垂直切片。
