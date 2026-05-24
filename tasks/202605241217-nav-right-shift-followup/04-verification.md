# 部署与验证

## 文档信息

- Task ID: 202605241217-nav-right-shift-followup
- 日期: 2026-05-24

## 构建/编译检查

- 命令：`npm run build`
- 目录：`web/app`
- 结果：通过。

## 集成与部署验证

- 命令：`docker compose -f deployments/docker-compose.yml build frontend`
- 结果：通过，frontend 镜像已重建。

- 命令：`docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`
- 结果：通过，`codescalpel-frontend` 已重新创建并启动。

## 症状级验证

### 用户截图红框量测

使用 PIL 量测用户截图红色虚线框：

- 主页截图 `PixPin_2026-05-24_23-58-38.png` 宽度 3024，红框左边界约 `x=1186`。
- HuggingFace 参考图 `PixPin_2026-05-25_00-23-31.png` 宽度 2910，红框约为 `x=1234..2895, y=14..111`。
- 关键差异：HuggingFace 是全宽 header，右侧功能区靠近页面右边；上一版仍被 `max-w-7xl` 限在页面中部。

### 2910px HuggingFace 同尺度浏览器验证

使用 Chromium + Puppeteer 访问 `http://192.168.67.3:3000/`，设置中文 locale，并在 HuggingFace 截图同宽度 2910px 下截图。

结果：

- `/` 的 header：`x=0, right=2910, w=2910`
- `/` 的 logo：`x=64, right=207`
- `/` 的 `header nav`：`x=2098, right=2650, w=552`
- `/` 的右侧控制区：`x=2674, right=2846, w=172`
- `/codesets` 的同项坐标与主页一致。
- 导航与右侧控制区间隙：24px
- 右侧控制区右边距：64px

截图证据：

- `tasks/202605241217-nav-right-shift-followup/home-nav-hf-aligned-2910.png`
- `tasks/202605241217-nav-right-shift-followup/codesets-nav-hf-aligned-2910.png`
- `tasks/202605241217-nav-right-shift-followup/browser-verification-hf-2910.json`

### 桌面宽度兼容验证

同样用浏览器自动化检查 `/codesets`：

| 宽度 | navX | navRight | rightX | rightRight | 间隙 | 右边距 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| 1280 | 500 | 1052 | 1076 | 1248 | 24 | 32 |
| 1440 | 660 | 1212 | 1236 | 1408 | 24 | 32 |
| 1536 | 724 | 1276 | 1300 | 1472 | 24 | 64 |
| 2048 | 1236 | 1788 | 1812 | 1984 | 24 | 64 |
| 2910 | 2098 | 2650 | 2674 | 2846 | 24 | 64 |

结论：右侧功能组已贴近页面右边，主页与功能页一致，且在验证宽度下未与右侧语言/用户控制区重叠。

## 未完成或替代验证

- 未运行全量 Vitest。原因：本次只调整 Tailwind 布局 class，核心风险为视觉位置，已用生产构建、Docker 部署和浏览器 DOM/截图验证覆盖。
