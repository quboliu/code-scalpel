# 需求分析：Phase 1-5 集成遗留 + 前端适配

## 目标

1. 将 `synthesizeWithEvaluation` 集成到所有 executeFreeForm 的 Synthesize 路径
2. 在 executeFreeForm 达到 MaxSteps 时自动触发 Session Relay
3. 前端增加 relayed 状态颜色、接力链展示、新 i18n key
4. `getStatusColor` 支持 relayed 状态
