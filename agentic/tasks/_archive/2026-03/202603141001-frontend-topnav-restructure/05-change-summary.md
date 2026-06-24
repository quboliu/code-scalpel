# 修改說明

## 改了什麼
將前端導航從側邊欄架構重構為頂部導航欄架構，重組路由為五大功能中心。

## 為什麼這麼改
提升導航效率，擴大內容區域寬度，使功能分區更清晰。

## 改動了哪些文件

### 新建文件
| 文件 | 說明 |
|------|------|
| `src/components/layout/logo.tsx` | SVG Logo 組件 |
| `src/components/layout/top-navbar.tsx` | 頂部導航欄組件 |
| `src/components/templates/template-list.tsx` | 模板列表共用組件 |
| `public/favicon.svg` | SVG 格式 Favicon |
| `src/app/(dashboard)/codesets/*` | 代碼集路由（~14 文件） |
| `src/app/(dashboard)/codesets/[id]/layout.tsx` | 代碼集詳情水平標籤頁佈局 |
| `src/app/(dashboard)/doc-templates/*` | 文檔模板路由（2 文件） |
| `src/app/(dashboard)/graph-templates/*` | 圖形模板路由（2 文件） |
| `src/app/(dashboard)/tasks/*` | 任務中心路由（5 文件） |
| `src/app/(dashboard)/graph-db/*` | 圖數據庫路由（8 文件） |

### 修改文件
| 文件 | 說明 |
|------|------|
| `src/app/(dashboard)/layout.tsx` | 重寫：側邊欄 → TopNavbar + 全寬內容 |
| `src/app/layout.tsx` | 添加 favicon 元數據 |
| `src/lib/i18n.tsx` | 新增/修改 ~50 個 i18n key |
| `next.config.js` | 添加重定向規則 |
| `src/app/login/page.tsx` | 登錄後重定向 /codesets |
| `src/app/register/page.tsx` | 註冊後重定向 /codesets |

### 刪除文件
| 目錄 | 說明 |
|------|------|
| `src/app/(dashboard)/projects/` | 被 codesets 替代 |
| `src/app/(dashboard)/templates/` | 被 doc-templates + graph-templates 替代 |
| `src/app/(dashboard)/observability/` | 被 tasks 替代 |

## 配置變更
- `next.config.js` 新增 `redirects()` 方法

## 接口變更
無。所有後端 API 調用不變。

## 回滾預案
`git revert` 回滾本次提交即可。不涉及數據庫或後端改動。

## 已知限制
- Graph DB 中心的 explorer/catalog/qa 頁面使用 iframe 嵌入現有頁面，後續可抽取共用組件替代
- 搜索框為裝飾性，未實現全局搜索功能
