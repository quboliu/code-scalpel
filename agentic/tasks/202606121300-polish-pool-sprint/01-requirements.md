# 01 需求分析：散件打磨池并行冲刺

## 背景
M0/M1/M2/M4/M7 闭环、M5 取消、M3/M6/M8 冻结后，活跃主线收缩为散件打磨池。用户指令：除 Dependabot（暂不管）与 legacy G6 退役（压到最后单独讨论）外，其余打磨项全部并行做掉，codex 主力。

## 目标（四个并行包）
- **A（#44）**：术语册 scope 三层显式切换 chip（项目级置顶）+ 项目级收敛展示（默认精华+展开全部），纯前端。
- **B**：文（README）/表（diagram）两轨升级接入统一 Harness（与术语册同级），支持范式（paradigm/模板）注入。
- **C**：M7 帧率仪器化（L1/L2 档位 FPS 指标可观测）+ 增量局部重排接线完善 + 剧变阈值（8）可配置化。
- **D 小件捆绑**：① Cody 系统提示词「顾问助手」文案校订；② 非 SSE QA 路径收口（与 SSE 路径行为对齐）；③ assets published_version_id 补 FK+索引；④ 符号册 1600 条截断阈值参数化+超限显式告知；⑤ asset.published 事件 payload 类型化；⑥ 旧 JSON 导入记忆 "global" 伪用户归属清洗；⑦ 事件总线与直连触发链收敛评估（仅产出评估报告，不动代码）。

## 非目标
Dependabot 漏洞修复；legacy G6 退役；M3/M6/M8 任何内容。

## 验收
各包 build+test 过 + 部署后症状级验证（前端项走 frontend-verify，后端项走真实 API/数据验证）。
