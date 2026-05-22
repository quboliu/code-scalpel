# 命令与工具记录

## 文档信息

- Task ID: 202605220351-codewiki-golang-go-analysis
- 日期: 2026-05-22

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `web.open https://codewiki.google/github.com/golang/go` | 直接打开目标页面 | 页面可访问，但主要内容需前端渲染 |
| 2 | `date +%Y%m%d%H%M` | 获取任务时间前缀 | 通过，得到 `202605220351` |
| 3 | `curl -L --max-time 20 https://codewiki.google/github.com/golang/go` | 抓取原始 HTML | 通过，确认仅有 Code Wiki 壳、元信息和前端资源 |
| 4 | `which chromium-browser chromium google-chrome node npx` | 检查本机浏览器与 Node 工具 | 通过，存在 `/usr/bin/chromium`、`node`、`npx` |
| 5 | `rg --files -g 'package.json' -g 'playwright.config.*' -g 'docs/change/**'` | 查看仓库相关文件与变更文档布局 | 通过，确认已有 `docs/change` 目录和模板 |
| 6 | `chromium --headless --disable-gpu --no-sandbox --virtual-time-budget=10000 --dump-dom https://codewiki.google/github.com/golang/go` | 尝试用 Chromium 直接渲染并导出 DOM | 失败，Qt xcb 插件无法初始化 |
| 7 | `pkill -f 'chromium --headless' || true` | 清理卡住的 Chromium 进程 | 已执行 |
| 8 | `QT_QPA_PLATFORM=offscreen chromium --headless=new --disable-gpu --no-sandbox --disable-dev-shm-usage --virtual-time-budget=10000 --dump-dom https://codewiki.google/github.com/golang/go` | 使用 offscreen 模式再次尝试渲染 | 未稳定产出正文，改用 CDP |
| 9 | `node -e "try { console.log(require.resolve('playwright')) } catch (e) { console.error('no playwright') ; process.exit(1) }"` | 检查根目录是否安装 Playwright | 未安装 |
| 10 | `node -e "try { console.log(require.resolve('playwright')) } catch (e) { console.error('no playwright') ; process.exit(1) }"`（在 `web/app`） | 检查前端目录是否安装 Playwright | 未安装 |
| 11 | `node -e "for (const p of ['puppeteer','puppeteer-core']) { try { console.log(p, require.resolve(p)) } catch(e) {} }"` | 检查 Puppeteer 是否可用 | 未安装 |
| 12 | `git ls-remote https://github.com/aeroxy/codewiki-cli.git HEAD` | 尝试查找可复用 Code Wiki CLI | 失败，TLS handshake 失败 |
| 13 | `git ls-remote https://github.com/ItamarZand88/CLI-Anything-WEB.git HEAD` | 尝试查找可复用网页 CLI 工具 | 失败，TLS handshake 失败 |
| 14 | `curl -L --max-time 30 '<gstatic Code Wiki 前端 bundle URL>' | rg -o ...` | 尝试从前端 bundle 中查找接口和关键词 | 部分输出但噪音极大，未作为正文依据 |
| 15 | `pkill -f 'curl -L --max-time 30' || true` | 停止长时间 bundle 抓取 | 已执行 |
| 16 | `node <<'NODE' ... CDP script ... NODE` | 启动 Chromium CDP 并尝试提取页面正文 | 第一次连接到 `about:blank`，未获取正文 |
| 17 | `node <<'NODE' ... CDP Page.navigate ... NODE` | 通过 CDP 导航目标页并提取 `document.body.innerText` | 通过，获取标题、真实正文长度、完整目录片段和页面文本 |
| 18 | `node <<'NODE' ... extract toc ... NODE` | 提取标题、更新时间、commit、目录和 heading | 通过，得到更新时间 `May 20, 2026`、commit `7eeacc9` 和目录 |
| 19 | `node <<'NODE' ... extract overview and first section ... NODE` | 提取总览段落和第一节正文摘要 | 通过，获取总览和 `Go Build System and Toolchain` 第一节主要内容 |
| 20 | `find docs/change/202603100322-_template -maxdepth 1 -type f -print` | 查看交付文档模板 | 通过 |
| 21 | `git status --short` | 确认工作区状态 | 通过，执行时工作区干净 |
| 22 | `mkdir -p docs/change/202605220351-codewiki-golang-go-analysis` | 创建本次任务交付目录 | 通过 |
| 23 | `apply_patch` | 创建 `05-delivery.md` 与 `commands.md` | 通过 |
| 24 | `git status --short` | 查看新增交付文档 | 通过，仅有本任务目录未跟踪 |
| 25 | `git remote -v` | 查看远端配置 | 通过，远端为 `origin git@github.com:quboliu/code-scalpel.git` |
| 26 | `git branch --show-current` | 查看当前分支 | 通过，当前分支为 `feat/overview-enhancement` |
| 27 | `apply_patch` | 补充命令记录 | 通过 |
| 28 | `git add docs/change/202605220351-codewiki-golang-go-analysis` | 暂存本次交付文档 | 通过 |
| 29 | `git commit -m "docs(codewiki): document golang go codewiki analysis" -m "task: 202605220351-codewiki-golang-go-analysis"` | 提交本次调研文档 | 通过 |
| 30 | `git push origin feat/overview-enhancement` | 推送当前分支 | 通过 |
