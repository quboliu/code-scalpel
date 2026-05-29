# 05 交付总结与闭环

## 变更说明

全站品牌 logo 替换为新设计稿（金色书法标「刀锋字首 + 图谱脉络」），并放弃中文名。

### 资产（`web/app/public/`）

- `brand-icon.png`（1024² 白磁贴 app icon，navbar 标）
- `apple-touch-icon.png`（180²）
- `favicon.ico`（16/32 多尺寸）
- `brand-icon-512.png`（PWA 备用）
- `brand-wordmark.png`（横向透明金标，登录页/大图备用，本轮未接线）
- 删除旧 `favicon.svg`

资产由设计稿米底位图重建：抠净金标 → 合成到程序生成的白色圆角磁贴，白磁贴盖住封闭区
米色残留与投影光晕，规避 fuzzy 抠图瑕疵。

### 接线

- `logo.tsx`：内联渐变刀片 SVG → `<img src="/brand-icon.png" alt="Code Scalpel">`，保留 className 入参，navbar 仍 32px。
- `layout.tsx`：`metadata.icons` → `{ icon: '/favicon.ico', apple: '/apple-touch-icon.png' }`。

### 中文名

放弃。仓库本就无「码脉」，故零文本改动；品牌保持英文「Code Scalpel」全部不变。

## 闭环验收

- 已完成：全站 logo 替换、旧 favicon.svg 清除（404）、新资产 HTTP 200、`next build` 通过、
  容器热替换、3000 落地页截图确认 navbar 新 logo 生效。
- 已部署到 192.168.67.3:3000（commit 落地后）。

## 已完成项 / 未完成项

- ✅ navbar 标、favicon、apple-touch-icon 全部替换
- ✅ 放弃中文名（保持英文）
- ⏳（可选，待用户反馈）若嫌小尺寸偏淡：navbar 标调大 / 为 favicon 做「针尖特写」加粗版
- ⏳（可选）拿到原始透明/矢量件后同名替换资产无损升级；`brand-wordmark.png` 可接入登录页大 logo

## 备注

小尺寸偏淡是所选书法标的固有特性，非缺陷；已在 04 记录。
