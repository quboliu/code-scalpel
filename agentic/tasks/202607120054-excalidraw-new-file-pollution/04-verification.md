# 04 部署与验证

## 复现（修复前，红钉证据）
- DB 实查：新建「测试」「GPM图」source 与 postgresql 架构图前 150 字节逐字节一致 + 中段指纹命中；created→updated 相差 24~27s。
- ST D-7 对修复前部署跑红：B 文件落库内容含 A 的 `D7-POLLUTION-MARKER` 全部元素（含 text + rectangle，excalidraw 补全字段俱在）——完整复现用户症状链。

## 修复后验证（真实部署栈）
- 单测：excalidrawScene.test.ts 4/4（空串/空白→空场景；坏内容→undefined 不误清；合法通过）；`npm run check` 649/649 全绿。
- 重建部署后 **D 组 + N 组 6/6 全绿（52.6s）**：D-7 转绿；D-1/D-3/D-5/D-6 安全钉子无退化；N-1、N-2/3/4 会话恢复无退化（共享加载路径改动的回归面覆盖）。
- smoke 门禁：见下方追加。

## 存量数据处置
- 「测试」(dce97f39) 与「GPM图」(10fa12f6) 的 37KB 污染 source 已备份至本任务目录（backup-*.source.json），随后重置为空白画布（UPDATE 后 length=0 实证）。证据支持无真实创作损失（创建至污染仅 24~27s，且用户报告明确其本应为空白）。
- 07-01/07-04 的历史「未命名excalidraw」小文件疑似同类污染，但无法区分「污染」与「用户涂鸦」，不做自动处置——用户可自行检视删除。
