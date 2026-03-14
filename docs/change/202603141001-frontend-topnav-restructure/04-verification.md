# 部署與驗證

## 構建/編譯檢查
- `npm run build` 通過，無編譯錯誤
- 所有 31 個路由頁面成功編譯

## 路由驗證結果
以下路由已在構建輸出中確認存在：
- `/codesets` — 代碼集列表（原 /projects）
- `/codesets/new` — 新建代碼集
- `/codesets/[id]` — 代碼集詳情 + 水平標籤頁
- `/codesets/[id]/upload|graph|files|qa|profile|studio` — 子功能頁
- `/doc-templates` — 文檔模板列表
- `/doc-templates/[templateId]` — 文檔模板詳情
- `/graph-templates` — 圖形模板列表
- `/graph-templates/[templateId]` — 圖形模板詳情
- `/tasks` — 任務中心總覽
- `/tasks/jobs` — 分析任務列表
- `/tasks/generation` — 生成任務列表
- `/tasks/services` — 服務監控
- `/graph-db` — 圖數據庫代碼集選擇器
- `/graph-db/[codesetId]/explorer|catalog|query|qa|insights` — 子功能頁

## 重定向驗證
next.config.js 配置了以下永久重定向：
- `/projects` → `/codesets`
- `/projects/:path*` → `/codesets/:path*`
- `/templates` → `/doc-templates`
- `/templates/:path*` → `/doc-templates/:path*`
- `/observability` → `/tasks`

## 鏈接一致性驗證
- grep 確認無殘留的 `/projects`、`/templates`、`/observability` 硬編碼鏈接
- 登錄/註冊頁面重定向已更新為 `/codesets`

## 限制
- 需要本地 `npm run dev` 手動驗證頁面互動功能
- Graph DB 的 explorer/catalog/qa 子頁面使用 iframe 嵌入，取決於認證 cookie 是否可跨路由共享
