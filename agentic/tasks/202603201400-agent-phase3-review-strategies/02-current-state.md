# 現狀分析：Agent Phase 3

## 策略系統

- `pkg/agent/strategy.go`：3 個策略，硬編碼在 `builtinStrategies` map
- `ListStrategies()` 返回硬編碼列表
- 前端 `STRATEGIES` 常量也硬編碼 3 張卡片

## 可用但未被策略使用的工具

- `get_goroutine_launches`：goroutine 啟動分析（安全掃描可用）
- `detect_write_conflicts`：寫衝突檢測（安全掃描可用，變更影響已使用）
- `get_call_hotspots`：調用熱點（性能審計可用）
- `get_complexity_report`：複雜度報告（性能審計可用）
- `get_callers` / `get_callees`：調用鏈（性能審計可用）
