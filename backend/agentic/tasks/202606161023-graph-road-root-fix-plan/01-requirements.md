# 需求分析

## 背景

用户在截图 `PixPin_2026-06-16_18-41-23.png` 中发现：`NewHandler` 与 `Handler` 是 `RETURNS` 关系端点，但高亮线在无关符号 `GetUploadURL` 附近折了一下，视觉上像无关符号成为中间节点。

此前已完成诊断：

- `agentic/tasks/202606161016-graph-road-intermediate-symbol-diagnosis/05-delivery.md`
- Claude 评审输出：`agentic/tasks/202606161006-graph-road-visual-review-prompt/claude-review-output.md`

## 目标

形成最终执行方案，要求从根因上修复连线误导，不采用只调透明度、只加圆角、只绕局部案例的补丁。

## 非目标

本任务只产出执行方案，不改业务代码，不部署。

## 用户故事

作为图谱地图用户，我点击一个符号后，看到的一跳关系路径不应经过无关符号中心，也不应让无关符号看起来像关系路径上的中间节点。

## 验收标准

1. 明确根因与 Claude 反馈的关系。
2. 给出最终架构修复方向。
3. 给出实施切片、测试与验证方案。
4. 明确哪些做法属于不接受的修修补补。
