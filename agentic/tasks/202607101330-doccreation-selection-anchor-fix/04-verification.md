# 04 部署与验证

task: 202607101330-doccreation-selection-anchor-fix

- 单测：selection_anchor_test.go 4 条全绿（顶层锚点合并落库 / plan_json 原键保留 / 坏锚 400 / 无锚 replace_range fail-closed）；`go test ./pkg/api/doccreation/` 全包绿
- 部署：docker compose build server && up -d，/ready healthy
- 症状级（真实栈 ST 重跑）：**B-MD-1 转绿**（选区变化、其余全文逐字未变）+ B-MD-2 绿（12s 2/2）
- gate：随批次 push 前置门运行（见 commit）
