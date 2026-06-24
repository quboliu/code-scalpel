# 04 验证

## 构建 / 部署

- `ops/rebuild.sh frontend`：`docker compose build frontend` → `next build` **成功**（含 TS 类型检查）→
  `up -d --no-deps --force-recreate frontend`，未碰 DB / 其他服务。
- 容器 `codescalpel-frontend` 重新 Started；`curl http://192.168.67.3:3000/` → **HTTP 200**。

## 资产与接线核验

- 部署产物内（docker exec）：`public/brand-icon.png`、`public/favicon.ico`、
  `public/apple-touch-icon.png` 均存在；旧 `public/favicon.svg` **已不存在**。
- HTTP 探活：`/favicon.ico` 200、`/brand-icon.png` 200、`/apple-touch-icon.png` 200；
  旧 `/favicon.svg` → **404**（确认已彻底移除）。
- 全仓 grep 确认无其他 `favicon.svg` 引用残留。

## 症状级视觉验收（无头 Chromium 截图）

- `chromium --headless --screenshot` 抓 `http://192.168.67.3:3000/` 落地页：
  navbar 左上已显示**新金色书法标（白圆角磁贴 + 金标）+「Code Scalpel」**，
  旧「渐变刀片」图标消失。放大 navbar 区域确认金标针/流线/彩珠清晰、白磁贴呈干净 app 徽章感。

## 已知质量限制（非缺陷）

- 这套精致书法标在 16–28px 先天偏淡；navbar（32px）有品牌文字承载识别，整体可接受。
- 源为米底位图，已用「白磁贴重建」规避封闭区残留/光晕；拿到原始透明/矢量件后同名替换
  `public/brand-icon.png` 等即可无损升级，无需改代码。

## 结论

满足验收：全站 logo 已替换为新设计、旧资产清除、品牌保持英文「Code Scalpel」、无中文名。
