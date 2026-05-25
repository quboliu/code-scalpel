# 修改說明：Agent Phase 3

## 改了什麼

新增 2 個預定義分析策略：

1. **security_scan（安全掃描）**：goroutine 啟動分析 → 並發寫衝突 → 循環依賴 → 高複雜度
2. **performance_audit（性能審計）**：調用熱點 → 高複雜度 → 模塊耦合 → 並發模式

前端新增 2 張策略卡片（Lock 紅色、Activity 紫色），grid 改為 2/3 列自適應。

## 改動文件

| 文件 | 說明 |
|------|------|
| `pkg/agent/strategy.go` | 新增 2 個策略函數 + 更新列表 |
| `web/app/.../agent/page.tsx` | 新增 2 張卡片 + grid 調整 |
| `web/app/src/lib/i18n.tsx` | 新增 8 個鍵（中英各 4） |
