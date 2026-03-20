# 方案設計：Agent Phase 3

## 新策略設計

### security_scan（安全掃描）
工具序列：
1. `list_packages` — 項目結構總覽
2. `get_goroutine_launches` — goroutine 啟動點分析
3. `detect_write_conflicts` — 並發寫衝突
4. `detect_circular_deps` — 循環依賴（可能導致死鎖）
5. `get_complexity_report` — 高複雜度函數（安全隱患集中區）

### performance_audit（性能審計）
工具序列：
1. `list_packages` — 項目結構總覽
2. `get_call_hotspots` — 調用熱點
3. `get_complexity_report` — 高複雜度函數
4. `get_coupling_report` — 耦合度（影響性能的依賴關係）
5. `get_goroutine_launches` — 並發模式

## 變更清單

1. `pkg/agent/strategy.go`：新增 2 個策略函數 + 更新 map 和列表
2. `pkg/agent/engine_test.go`：更新測試
3. 前端 `agent/page.tsx`：新增 2 張策略卡片
4. `i18n.tsx`：新增 4 個鍵
