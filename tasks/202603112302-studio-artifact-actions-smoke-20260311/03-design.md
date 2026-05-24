# 方案设计：202603112302-studio-artifact-actions-smoke-20260311

## 候选方案对比

### 方案 A：直接引入 Playwright

优点：

- 浏览器控制与断言能力更强
- 下载、表单、等待机制更成熟

缺点：

- 超出当前任务最小范围
- 新增依赖与运行门槛
- 与仓库现有 smoke 基线割裂

### 方案 B：扩展现有 DevTools Protocol 脚本

优点：

- 保持当前命令和脚本入口不变
- 仅增强已有 smoke，改动范围最小
- 能快速形成对 artifact 动作的保护网

缺点：

- 需要手工补一些页面操作帮助函数
- 可读性与稳定性不如专用测试框架

### 方案 C：为页面增加专门的测试 hook / data-testid

优点：

- 脚本定位更稳定

缺点：

- 需要修改业务代码
- 本次目标是优先补 smoke，不应为了测试便利扩大前端改动

## 最终方案与选择理由

选择方案 B：**扩展现有 `scripts/studio-browser-smoke.mjs`。**

理由：

1. 当前脚本已被验证可用，是现成基线。
2. 本次目标是补关键动作回归，不是更换测试技术栈。
3. artifact 详情页动作成功后有明确成功提示，足以作为稳定断言信号。
4. 可以把新增逻辑限制在 smoke 脚本内，避免入侵业务代码。

## 变更点清单

### 1. 扩展 smoke 脚本会话能力

新增或增强以下能力：

- 点击任意带文本按钮/标签
- 填写 textarea
- 按 label 设置 select 值
- 等待页面出现指定文本

### 2. 扩展 artifact detail 验证

在打开 artifact 详情页后，依次执行：

1. 验证基础文案
2. 点击“活动”标签
3. 提交 feedback comment 并等待成功提示
4. 提交 revision comment 并等待成功提示
5. 触发下载产物并等待成功提示
6. 触发下载报告并等待成功提示

### 3. 增强结果摘要和证据

在 `studio-smoke-result.json` 中增加 artifact 动作级结果，包括：

- feedback_submit
- revision_submit
- artifact_download
- report_download

同时输出动作执行后的 artifact 页面 HTML。

## 接口 / 数据结构 / 配置变更

### 接口

- 无新增接口
- 仅复用现有 artifact API

### 数据结构

- 仅扩展 smoke 结果 JSON 的结构化字段

### 配置

- 不新增配置项，继续沿用现有 smoke 环境变量

## 兼容性影响

- 不影响线上运行时行为
- 不影响前端页面交互
- 仅影响 smoke 输出结构；若有脚本消费旧 JSON，需要确认是否依赖旧字段，但当前仓库内未见此类依赖

## 回滚方案

若脚本增强后不稳定，可回滚：

1. `scripts/studio-browser-smoke.mjs`
2. 本任务文档目录

## 验证方案

实施后至少执行：

1. `npm --prefix web/app run build`
2. `npm --prefix web/app run smoke:studio`

并确认：

- 两个场景仍通过
- artifact 动作级结果均通过
- `.tmp/studio-smoke/` 下新增结果和 HTML 证据文件

## 风险控制

- revision/comment 文本使用带时间戳的唯一值，避免误判旧数据
- 下载以成功 notice 为主证据，不依赖本地文件系统产物
- 若任何动作失败，结果 JSON 中必须明确标记失败原因
