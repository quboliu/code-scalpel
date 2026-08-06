# 02 现状分析

## 文档信息

- Task ID: 202606191147-ua-cards-learn-markdown-parity
- 需求标题: Cards Learn 面板 Markdown 渲染对齐 UA
- 日期: 2026-06-19
- 负责人: Codex

## 1. 当前实现位置

### 1.1 代码位置

- 入口: `/codesets/[id]/graph?view=cards`
- 关键服务: 无后端变更
- 关键页面: Cards 视图侧栏 Learn 面板
- 配置位置: 无

### 1.2 相关文件

| 文件 | 作用 | 是否需要改动 |
| --- | --- | --- |
| `CardsLearnPanel.tsx` | Learn 面板 UI 与 tour 控制 | 是 |
| `cards.module.css` | Cards 视图样式 | 是 |
| `ua-cards-learn-panel-parity.test.tsx` | Learn 面板对标测试 | 是 |
| UA `LearnPanel.tsx` | 对照源实现 | 否 |

## 2. 当前数据流 / 调用链

### 2.1 主链路

```text
CardsSidebar
  -> CardsLearnPanel
  -> buildCardsTourSteps 或 native tourSteps
  -> active step description 直接以纯文本 p 输出
```

### 2.2 关键调用说明

- 当前组件在 active tour 状态下展示 `currentStep.description`。
- `description` 直接放入 `<p>`，不会解析 Markdown。
- UA 原生实现使用 `ReactMarkdown`，并覆写 p、strong、code、ul、ol 的样式。

## 3. 当前实现机制

### 3.1 功能行为

- tour 未开始时展示步骤列表。
- tour 激活时展示当前步骤、进度条、语言提示、引用组件、dot 与前后按钮。

### 3.2 关键逻辑

- `controlledTourSteps` 可覆盖由模型推导的 `buildCardsTourSteps`。
- `onReveal` 负责点击引用组件后的定位。

### 3.3 已有保护/约束

- 组件已有测试覆盖 tour 控制和引用组件点击。
- 项目已有 `react-markdown` 依赖，不需要新增包。

## 4. 已知问题

- description 中 Markdown 标记会作为普通字符显示。
- 结构化说明能力低于 UA 原生 LearnPanel。

## 5. 与本次需求相关的内容

### 5.1 相关模块

- Cards Learn 面板
- Cards CSS module

### 5.2 相关接口

- 无。

### 5.3 相关配置

- 无。

### 5.4 相关表结构 / 存储结构

- 无。

## 6. 上下游影响

### 6.1 上游依赖

- `CardsTourStep.description` 继续为字符串。

### 6.2 下游影响

- Learn 面板渲染 DOM 从单个 `<p>` 变为 Markdown 子树。
- 文本内容保持兼容，测试应以语义断言为主。

## 7. 现状结论

- 当前方案是否满足需求: 不满足 UA Markdown 对标。
- 主要缺口: 缺少 ReactMarkdown 渲染与样式约束。
- 后续设计重点: 复用 UA 渲染思路，同时保持本项目 CSS module 风格。
