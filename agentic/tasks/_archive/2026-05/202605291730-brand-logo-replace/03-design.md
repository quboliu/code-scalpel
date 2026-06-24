# 03 方案设计 — 位图资产重建 + 接线

## 资产处理（关键决策有证据支撑）

源是米底位图，三张：app icon 方版（1254²）、主标金色版（1448×1086）、黑白版。
直接 fuzzy 抠底实测有两个瑕疵（已用 ImageMagick 合成到深底验证）：
- 针眼/「e」字环等**封闭区域**的米色填充 floodfill 进不去；
- 柔和投影留淡光晕。

### 采用方案：重建白底圆角 App Icon

1. 主标金色版 → 四角 floodfill 抠米底 → 干净透明金标（浅底无瑕疵）。
2. 程序生成 1024² 白色圆角磁贴（半径 226，极轻 `#ECEAE4` 边框）。
3. 金标缩放居中合成到磁贴 → **白磁贴自动盖住金标封闭区残留与光晕**，一次性消除所有抠图瑕疵，
   且就是用户选定的「方形 App Icon」外观。

由此派生：
- `public/brand-icon.png`（1024² 主资产，navbar 标用）
- `public/apple-touch-icon.png`（180²）
- `public/favicon.ico`（16/32 多尺寸）
- `public/brand-icon-512.png`（PWA 备用）
- `public/brand-wordmark.png`（横向透明金标，登录页/大图备用，本轮不接线）

### 已知质量上限

精致书法标在 16–28px 先天偏淡；navbar 有「Code Scalpel」文字承载识别，可接受。
navbar 已是 32px（h-8）无需调大。拿到原始透明/矢量件后同名替换即可无损升级。

## 接线变更

1. `logo.tsx`：内联 SVG → `<img src="/brand-icon.png" alt="Code Scalpel" className={...}>`，
   保持 `className` 入参与默认值，navbar 仍传 `h-8 w-8`。
2. `layout.tsx`：`icons` 改为 `{ icon: '/favicon.ico', apple: '/apple-touch-icon.png' }`。
3. 删除 `public/favicon.svg`（已确认无其他引用）。

## 中文名

放弃，零改动；保持英文 Code Scalpel。

## 兼容性 / 回滚

- 纯前端资产 + metadata，无接口/数据变更。
- 回滚：git revert 本次 commit（恢复旧 SVG logo + favicon.svg 引用）。

## 验证方案（见 04）

- docker 镜像内 `next build` 通过（含 TS）。
- 重建 frontend 容器、3000 探活、产物核验新资产存在、旧 favicon.svg 不在产物中。
- 浏览器症状级：navbar / 标签页 favicon 显示新 logo（强刷避缓存）。
