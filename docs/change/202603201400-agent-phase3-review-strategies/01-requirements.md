# 需求分析：Agent Phase 3 — 代碼審查 + 新策略

## 需求背景

Agent 當前有 3 個策略（架構審查、變更影響、新人導讀），缺少安全和性能維度。
本次新增 2 個策略 + 前端展示適配。

## 目標

1. 新增 `security_scan` 策略：並發安全、數據競爭、寫衝突
2. 新增 `performance_audit` 策略：調用熱點、高複雜度、深調用鏈
3. 前端策略卡片適配 5 個策略
4. i18n 支持新策略

## 驗收標準

1. `GetStrategy("security_scan")` 和 `GetStrategy("performance_audit")` 返回正確策略
2. `ListStrategies()` 返回 5 個策略
3. 前端顯示 5 張策略卡片
4. `go build` 和 `npm build` 通過
