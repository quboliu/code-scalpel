# 方案設計

## 最終方案
採用用戶提供的 HuggingFace/Notion 風格頂部導航欄方案，重組為五大功能中心。

## 變更點清單

### Phase 1：基礎設施
- 創建 Logo SVG 組件
- 添加 favicon
- 提取模板共用組件

### Phase 2：頂部導航欄
- 創建 TopNavbar 組件
- 重寫 dashboard layout

### Phase 3：Codesets 重命名
- 遷移 /projects → /codesets
- 創建 codeset 水平標籤頁
- 更新內部鏈接
- 添加重定向規則

### Phase 4：模板拆分
- 拆分為 doc-templates 和 graph-templates
- 共用模板列表組件

### Phase 5：任務中心
- 拆分 observability 為四個子頁面
- 創建 tasks layout 帶 tab 導航

### Phase 6：圖數據庫中心
- 新增 graph-db 路由
- 復用 graph/catalog/qa 邏輯

### Phase 7：i18n + 收尾
- 更新/新增 i18n key
- 更新 landing page 鏈接

## 兼容性影響
- 舊路由通過 next.config.js redirects 自動重定向
- API 端點不變

## 回滾方案
- Git revert 即可回滾所有前端變更
- 不涉及後端或數據庫變更
