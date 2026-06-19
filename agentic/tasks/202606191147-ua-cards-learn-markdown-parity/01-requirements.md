# 01 需求分析

## 文档信息

- Task ID: 202606191147-ua-cards-learn-markdown-parity
- 需求标题: Cards Learn 面板 Markdown 渲染对齐 UA
- 日期: 2026-06-19
- 负责人: Codex
- 关联需求/工单: Cards 视图全量对标 Understand Anything

## 1. 需求背景

### 1.1 业务背景

Cards 视图正在以 Understand Anything 为参考实现完整交互对齐。Learn 面板是 UA 原生的项目导览入口，导览文本承载结构化说明。

### 1.2 触发原因

对照 UA 源码发现，UA LearnPanel 使用 `ReactMarkdown` 渲染 tour step description；当前 Cards Learn 面板只把 description 当纯文本显示。

### 1.3 当前痛点

- Markdown 中的重点、行内代码和列表无法被正确展示。
- 与 UA 原生 Learn 面板的内容表达能力不一致。

## 2. 目标与非目标

### 2.1 目标

- Learn 面板 active tour description 支持 Markdown 渲染。
- 保持当前中文默认、英文切换、tour 控制和 reference pill 行为不变。
- 补充自动化测试，覆盖 Markdown 语义元素。

### 2.2 非目标

- 不改造 tour 数据生成算法。
- 不新增后端接口。
- 不调整 Learn 面板整体交互流程。

## 3. 用户故事（User Stories）

1. 作为代码图谱浏览者，我希望导览说明能显示重点、代码和列表，以便更清楚理解项目结构。
2. 作为 Cards 视图维护者，我希望 Learn 面板行为与 UA 原生实现保持一致，以便后续继续对标时减少偏差。

## 4. 输入与输出

### 4.1 输入

- 用户输入: 点击 Learn 面板、启动 tour、切换 tour step。
- 系统输入: `CardsTourStep.description` 文本。
- 依赖输入: `react-markdown` 依赖。

### 4.2 输出

- 页面/接口输出: Learn 面板中渲染后的 Markdown 内容。
- 数据输出: 无新增数据。
- 日志/指标输出: 无新增日志。

## 5. 影响范围

### 5.1 涉及模块

- Cards Learn 面板
- Cards 样式
- Cards Learn 面板测试

### 5.2 涉及接口

- 无。

### 5.3 涉及配置

- 无。

### 5.4 涉及数据/存储

- 无。

### 5.5 涉及部署/运维

- 前端重新构建并部署。

## 6. 约束条件

- 技术约束: 必须复用现有 `react-markdown`，避免引入新依赖。
- 时间约束: 作为 UA 对标连续推进中的薄切片，应保持小闭环。
- 兼容性约束: 不破坏已有纯文本 description。
- 安全/权限约束: 不开启 HTML 原文渲染，避免引入 XSS 面。

## 7. 风险点

| 风险点 | 影响 | 概率 | 应对方式 |
| --- | --- | --- | --- |
| Markdown 默认标签样式破坏侧栏密度 | Learn 面板视觉退化 | 中 | 用 CSS module 约束 p、code、ul、ol 的尺寸和间距 |
| 测试环境解析 Markdown 后文本断言变化 | 测试不稳定 | 低 | 增加语义元素断言，不依赖完整 HTML 快照 |

## 8. 验收标准

| 编号 | 验收项 | 通过标准 | 关联用户故事 |
| --- | --- | --- | --- |
| AC-1 | Markdown 渲染 | description 中的 strong、code、list 能以 DOM 语义元素出现 | 1 |
| AC-2 | 旧行为保持 | tour 控制、dot、reference pill、finish action 测试继续通过 | 2 |
| AC-3 | 构建部署 | 前端测试、构建、3000 部署验证通过 | 1, 2 |

## 9. 结论

- 是否进入现状分析: 是
- 需确认事项: 无
- 是否存在阻塞: 否
