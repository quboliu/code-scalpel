# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | Explore agent | 盘点 hero 结构 / CSS / keyframes / 字体 / 暗色策略 | 定位 page.tsx hero、globals.css L422、font-mono、`.dark` class |
| 2 | Read page.tsx / globals.css | 确认插入点与既有 keyframes | hero section L63、keyframes L401-422 |
| 3 | `bash ops/rebuild.sh frontend` | 重建 + 热替换前端容器（不碰 DB） | next build 成功，容器 Started |
| 4 | `curl -w '%{http_code}'` 探活 | 首页 / favicon HTTP 探活 | 首页 200、favicon 200 |
| 5 | `chromium --headless=new --screenshot` | 落地页症状级视觉验收 | 主内容干净，边角隐约滚动代码 |
| 6 | `curl / \| grep` ticker 内容 | DOM 核验滚动层已 SSR 渲染 | 命中多份重复内容行 |
| 7 | `magick -crop -resize 300%` | 放大左下角确认极淡代码可见 | 多主题代码行清晰可辨、向中心渐隐 |
