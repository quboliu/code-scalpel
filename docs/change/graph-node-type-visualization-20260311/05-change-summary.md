# 修改說明

## 改了什麼

在知識圖譜瀏覽器中，根據節點的實體類型（Package/Function/Method/Class 等 13 種）賦予不同的**形狀**和**顏色**，替代原先按 package 統一分配顏色的方式。

## 為什麼這麼改

原先所有節點外觀完全一致（圓形 + package 顏色），用戶無法直觀辨識節點的語義角色。後端 API 已返回 `type` 字段，前端未利用。

## 改動了哪些文件

| 文件 | 改動內容 |
|-----|---------|
| `web/app/src/app/(dashboard)/projects/[id]/graph/page.tsx` | 新增 `NODE_TYPE_STYLES` 常量定義 13 種類型的形狀+顏色；修改 `renderVisibleGraph` 按 type 設置節點形狀和顏色；移除 `PACKAGE_COLORS` 和 `packageColorMap`；新增底部浮動圖例；搜索結果增加類型顏色點和類型名；節點詳情面板 type 行改為彩色 Badge |

## 配置變更 / 接口變更 / 數據變更

無。純前端視覺改動。

## 回滾預案

還原 `graph/page.tsx` 單文件即可。

## 已知限制

- 形狀語義來自 @antv/g6 的內建節點類型（circle/rect/diamond），如需更精細區分（如用圖標），需要自定義 G6 節點
- 節點大小在不同形狀間略有差異，力導圖布局可能需要微調 `nodeSize` 參數
