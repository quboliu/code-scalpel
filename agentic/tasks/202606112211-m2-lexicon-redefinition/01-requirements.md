# 01 需求分析

## 文档信息

- Task ID: 202606112211-m2-lexicon-redefinition
- 需求标题: M2 术语册复现级概念词汇重定义
- 日期: 2026-06-11
- 负责人: Codex
- 关联需求/工单: ADR 0020 `2026-06-12` 定义修订，`fix/m2-lexicon-quality`

## 1. 需求背景

### 1.1 业务背景

Code Scalpel 的术语册是 M2「图文表册」中的册轨，目标不是复述代码文件或函数职责，而是产出可供人和 LLM 理解项目的领域词汇层。用户明确要求质量标准改为「术语组装成 prompt 能支撑另一个 LLM 复现原物」。

### 1.2 触发原因

当前分支已经完成证据采集层三层收口：项目边界过滤、路径规范化、evidence 锚定拒收。本任务在该基础上重做归一与蒸馏目标，按 ADR 0020 §三-2「复现级概念词汇」的新定义修订实现。

### 1.3 当前痛点

- 词条缺少 `category` 和 `usage`，无法区分概念、方法、状态、方法论、模式，也无法表达本项目如何体现该词。
- 现有 prompt 偏「候选词归一」与「本项目含义」，容易生成逐符号或逐文件注释。
- 导出只给术语表，缺少可直接投喂 LLM 的 reconstruction prompt 段。
- 存储按稳定键 upsert，可能在同一项目新版本重跑后保留旧定义口径词条。

## 2. 目标与非目标

### 2.1 目标

- `lexicon_terms` 增加 `category` 与 `usage` 两列，并贯穿模型、DTO、API、前端展示和导出。
- 蒸馏 prompt 改为面向 scope 的抽象模式、领域概念、方法论与状态词汇，明确禁止逐符号注释。
- 词条校验缺 `category` 或 `usage` 时拒收，且不削弱 evidence 锚定拒收。
- `lexicon.md` 增加按 scope 分节的 `Reconstruction Prompt`，CSV 增加 `category` 与 `usage`。
- 桶策略保持按 scope 分组，并沿用 MaxTokens 预算与确定性拆桶纪律。
- 补充后端单测，并完成 Go 与前端构建验证。

### 2.2 非目标

- 不做自动复现测试。
- 不跑 git，不跑 docker。
- 不重做证据采集层，不放宽项目边界过滤、路径规范化和 evidence 锚定拒收。
- 不为已有 dogfood 旧数据做复杂迁移；旧定义数据按本次重跑作废。

## 3. 用户故事

1. 作为架构读者，我希望术语册给出领域专家会使用的概念、方法、状态、方法论和模式词汇，以便快速理解项目的抽象设计。
2. 作为使用术语册喂给 LLM 的用户，我希望每个 scope 有可直接投喂的 reconstruction prompt 段，以便用词条复现原物的关键结构。
3. 作为术语册引擎维护者，我希望缺 `category`、缺 `usage` 或证据不锚定的词条被拒收，以便质量不会被自由发挥污染。
4. 作为前端用户，我希望术语册页面展示 category 与 usage，以便区分词条类型和本项目体现。
5. 作为数据消费者，我希望 API 与 CSV 包含 category 和 usage，以便下游 MCP 或导出流程可复用同一结构。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 本任务说明和 ADR 0020 §三-2 修订要求。
- 系统输入: 证据桶，包含图谱符号、模块结构、README/Space 文本候选及 evidence。
- 依赖输入: 现有 LLM provider、artifact lexicon 轨、Space 发布器。

### 4.2 输出

- 页面/接口输出: `GET /projects/:id/lexicon` 返回 `category` 与 `usage`；前端术语册页展示这两列。
- 数据输出: `lexicon_terms.category`、`lexicon_terms.usage`；`lexicon.md` reconstruction prompt；`lexicon.csv` 新列。
- 日志/指标输出: 保持既有 artifact meta 中词条数量、bucket 数、provider 和 dropped term quality 统计。

## 5. 影响范围

### 5.1 涉及模块

- `internal/models` 数据模型
- `pkg/lexicon` 抽取、归一、存储、导出与测试
- `pkg/api/artifact` DTO 和查询服务
- `pkg/artifact` lexicon handler 导出链路
- `web/app` 前端 API 类型和术语册页面

### 5.2 涉及接口

- `GET /projects/:id/lexicon` 响应字段扩展。
- Space 导出的 `lexicon.md` 与 `lexicon.csv` 内容格式扩展。

### 5.3 涉及配置

- 无新增配置。

### 5.4 涉及数据/存储

- `lexicon_terms` 新增 `category` 和 `usage`。
- 同 `(project_id, analysis_version)` 重跑时替换该版本旧词条，避免旧定义残留。

### 5.5 涉及部署/运维

- AutoMigrate 自动加列；无独立部署脚本变更。

## 6. 约束条件

- 技术约束: 不削弱 evidence 锚定拒收；沿用 MaxTokens 预算与确定性拆桶。
- 时间约束: 当前任务内完成最小闭环。
- 兼容性约束: API 字段增加保持向后兼容；导出列增加为格式扩展。
- 安全/权限约束: 不改变项目读取权限。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| Prompt 过度自由发挥 | 词条脱离证据 | 中 | 继续强制 evidence 锚定，缺证据拒收 |
| 旧词条残留 | 新旧定义混杂 | 中 | 写入前按 `(project_id, analysis_version)` 清理旧词条 |
| category 枚举不稳定 | 前端/导出含脏值 | 中 | 后端归一校验仅允许五类 |
| 前端列增多导致表格拥挤 | 可读性下降 | 中 | 控制列宽，usage 使用较宽文本列 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | 词条结构扩展 | 模型、存储、DTO、前端、CSV 都包含 category/usage | 4,5 |
| AC-2 | 词条质量拒收 | 缺 category/usage 或 evidence 不锚定的 LLM 输出不入库 | 3 |
| AC-3 | Prompt 重定义 | prompt 明确要求复现级概念词汇，禁止逐符号注释，并要求 category/definition/usage/evidence | 1,3 |
| AC-4 | Reconstruction 导出 | markdown 按 scope 输出 Reconstruction Prompt，包含 term + usage 组装段落 | 2 |
| AC-5 | 验证闭环 | `GOCACHE=/tmp/go-build-cache go build ./...`、`GOCACHE=/tmp/go-build-cache go test ./...`、前端 `npx tsc --noEmit`、`npm run build` 执行并记录 | 1-5 |

## 9. 结论

- 是否进入现状分析: 是。
- 需确认事项: 无；用户已明确不做自动复现测试且禁止 git/docker。
- 是否存在阻塞: 暂无。
