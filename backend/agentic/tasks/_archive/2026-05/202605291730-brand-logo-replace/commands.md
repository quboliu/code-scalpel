# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `identify` 源图 / `which convert magick` | 探源图分辨率与图像工具 | 1448×1086 等；ImageMagick 可用，无 potrace/inkscape |
| 2 | Explore agent | 盘点全站 logo / 品牌名落点 | logo 仅 logo.tsx + favicon.svg；「码脉」零结果 |
| 3 | `magick ... floodfill -trim`（金标抠底） | 主标金色版抠米底测试 | 浅底干净；深底有封闭区残留+光晕 |
| 4 | `magick ... roundrectangle` + composite | 重建白磁贴 app icon | 干净，规避瑕疵 |
| 5 | `magick` 生成 brand-icon/apple-touch/favicon.ico/512 | 产出最终资产到 public/ | 成功 |
| 6 | `git rm public/favicon.svg` + grep 引用 | 删旧 favicon 并查残留 | 删除；无其他引用 |
| 7 | `bash ops/rebuild.sh frontend` | 重建+热替换前端容器 | next build 成功，容器 Started |
| 8 | `curl` 探活 / `docker exec ls` | 资产 HTTP + 产物核验 | 新资产 200；favicon.svg 404 |
| 9 | `chromium --headless --screenshot` | 落地页症状级视觉验收 | navbar 新 logo 生效 |
