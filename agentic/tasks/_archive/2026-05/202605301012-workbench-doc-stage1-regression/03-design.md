# 03 方案设计

## 文档信息

- Task ID: 202605301012-workbench-doc-stage1-regression
- 日期: 2026-05-30

## 方案

新增 `scripts/workbench-doc-smoke.mjs`：

- 使用 `puppeteer-core` + `CHROMIUM_PATH`。
- 登录前端，读取 localStorage token。
- 通过 API 创建一个唯一标题的草稿，并 PATCH 两次制造 revision 历史。
- 打开 `/workbench/doc`，选择该草稿。
- 验证页面包含三栏关键文案和测试草稿标题。
- 点击版本区“查看”，验证出现“版本快照”。
- 点击可用的“对比当前”，验证出现“对比当前版本”。
- 如果空状态存在，检查 manual-first 标题/正文输入控件；如果不存在，记录为 skip。

## 验证方案

- 本轮执行 `node --check scripts/workbench-doc-smoke.mjs`。
- 后续 Stage 1 独立栈运行：`WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 node scripts/workbench-doc-smoke.mjs`。
