# 04 验证

## 构建/静态
- `go build ./...`：通过。
- `go test ./pkg/api/graph/`：ok（含 TestBuildRooms / TestArrangeSymbols 等，新增 glyphScale 不破契约）。
- 前端 `npx tsc --noEmit`：exit 0。
- 前端 `next lint`（两改动文件）：No ESLint warnings or errors。

## 部署
`docker compose -p deployments -f deployments/docker-compose.yml up -d --build --no-deps server frontend`（仓库主目录）。
server healthy、frontend up。

## 后端产物对账（dogfood 项目 geojson）
- 6284/6284 symbol 全带 glyphScale；483 文件中**非一致文件 = 0**（同文件徽章尺寸一致 → 问题 1）。
- glyphScale 分布 min/median/max = 0.55 / 1.13 / 2.4；密文件(196 syms)=0.55、中位≈1.13、疏文件大（问题 2）。

## 症状级（frontend-verify，live localhost:3000，多模态读图）
- `shots/v1-badges.png`：徽章圆圈+字母清晰铺开；同文件徽章一致（渲染采样 glyphScale 出现重复 1.645），
  疏文件(models 常量)徽章大、密文件(bootstrap 函数)中等 → 问题 1+2 达标。renderedSymbols 全显未被剔除。
- `shots/v3-focus-near.png`：点击符号 → 选中所在文件琥珀亮边 + 填充、选中徽章光环、背景压暗、
  蓝色焦点边从徽章射出 → 问题 3a 达标。指标 focusEdges>0 / rings>0 / buildingFocusOutline>0 / arrows>0。
- `shots/v3-focus-network.png`：拉远后清晰的 glyph→glyph 网络（选中 hub→邻居徽章、带箭头）→ 问题 3b 达标。
- `shots/v5-package.png`（回归）：点 district → 包高亮 + 分散度面板（53 文件/17 岛/80%）正常。
- 回归：ESC 清除后 focusEdges/rings/buildingFocusOutline 全归 0、清除按钮消失；包选择 filter 正确设置。
- **所有脚本 CONSOLE_ERRORS = 0**。

## 残留/取舍
- 单符号且文件块极小的文件 glyphScale 触底 0.55（块本身小，徽章随块缩放，合理）。
- 巨型生成文件(analyzer pb.go)被选中时，块极大、选中徽章在近景里相对小（靠光环+亮边+焦点边定位，可读）。
- 常显态关系线整体密度是老问题，本次未动（按需求范围）。
