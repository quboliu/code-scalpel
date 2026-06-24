# 03 方案设计

## 文档信息

- Task ID: 202605301007-workbench-doc-manual-first
- 日期: 2026-05-30

## 方案

- 扩展 `createDraftMutation` 入参，兼容旧的 string title 和新的 `{ title, markdown }`。
- `EmptyWorkbench` 增加本地 state：标题草稿和 Markdown 草稿。
- 用户点击“开始写作”时，如标题或正文有内容，创建草稿并传入对应 markdown。
- 保留“新建空白草稿”按钮，继续走无入参创建。

## 设计取舍

- 采用点击创建而非每个 keystroke 自动 POST，避免空状态误触创建大量草稿。
- 这仍满足 Manual-first 的产品语义：用户先写，提交时立即成为正式草稿且内容不丢失。
- 后续如需要严格“首字符即创建”，可在有 autosave/debounce 策略后再推进。

## 验证方案

- 本轮应至少执行前端类型检查或窄范围检查。
- 若环境限制导致无法验证，必须记录为未闭环。
