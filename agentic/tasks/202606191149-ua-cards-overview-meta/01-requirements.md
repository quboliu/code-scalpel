# 需求分析

## 背景

Cards 视图的 Project Overview 目前主要展示从 Map GeoJSON 派生出的包、文件、符号、关系等统计。Understand Anything 原生 dashboard 的 Project Overview 会直接读取 `graph.project`，展示项目名称、描述、分析时间、语言与框架。Cards 需要补齐这部分真实项目元信息，避免用户只看到派生统计。

## 目标

- 调研 CardsGraphModel 是否已承载 `project.name`、`description`、`languages`、`frameworks`、`analyzedAt` 或 UA native graph project meta。
- 若已有数据未展示，则接入展示；若模型未承载，则做可选数据模型扩展，不硬编码假数据。
- Project Overview 展示真实项目名称、描述、分析时间、语言和 framework。
- 缺失 project meta 时保持现有统计 fallback，不空白、不崩溃。
- 保持中英文 locale，默认中文文案自然。
- 更新或补充测试，覆盖有 project meta 和缺失 fallback 两类情况。

## 非目标

- 不改 LearnPanel。
- 不改 live smoke 脚本。
- 不改后端接口、数据库结构或生产部署配置。
- 不引入假项目元信息或根据项目 ID 硬编码名称。

## 用户故事

- 作为 Cards 用户，我打开 Project Overview 时，若后端或 UA graph 提供了真实项目元信息，我能看到真实项目名称、描述、语言、框架和分析时间。
- 作为旧数据用户，我的项目尚未提供 project meta 时，Overview 仍能显示现有统计摘要，不出现空白或报错。
- 作为中英文用户，我切换 locale 后，Project Overview 的元信息标签能使用对应语言。

## 输入输出

- 输入：`MapGeoJSON` 顶层 `properties.project` 或其他已存在的 UA project meta 来源；CardsGraphModel；locale。
- 输出：Cards Project Overview 面板上的真实项目元信息展示，以及缺失数据时的统计 fallback。

## 影响范围

- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsModel.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphTypes.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/cardsUaGraphGuards.ts`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/components/panels/CardsProjectOverviewPanel.tsx`
- `web/app/src/app/(dashboard)/codesets/[id]/graph/cards/lib/locales.ts`
- Cards 相关测试

## 约束

- 严格限定在 Cards Project Overview / 模型元信息 / locale / 测试边界。
- 不 revert 并行 worker 或主线的任何改动。
- 文档使用新加坡中文。
- commit message 必须包含 `task: 202606191149-ua-cards-overview-meta`，不 push。

## 风险

- Map GeoJSON 当前后端未必提供 `properties.project`，因此模型扩展必须可选。
- 日期字符串可能非法，展示时必须保底到原始字符串或不展示，不能抛错。
- 语言和框架列表可能为空，需用派生语言统计或隐藏对应 section 保持现有体验。

## 验收标准

- 有 project meta fixture 时，Overview 展示项目名称、描述、分析时间、语言、框架。
- 缺失 project meta fixture 时，Overview 仍展示 `Code Scalpel Cards` 与统计摘要，并继续从文件扩展名展示语言。
- focused tests 通过；能跑 build 则跑 build，并记录结果。
