# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,220p' /home/quboliu/.agents/skills/diagnose/SKILL.md` | 读取 diagnose skill 工作流 | 成功 |
| 2 | `git status --short && rg -n "cohes|内聚|cohesion|cohesive|modularity|coupling|聚" .` | 搜索内聚性相关实现 | 成功，确认 GeoJSON 已有 `spread` |
| 3 | `sed -n '240,330p' pkg/api/graph/map_geojson.go` | 查看 package district 的 `spread` 输出 | 成功 |
| 4 | `sed -n '1,260p' web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/GraphInfoPanel.tsx` | 查看新详情框实现 | 成功 |
| 5 | `sed -n '1,260p' web/app/src/app/(dashboard)/codesets/[id]/graph/map/_map/MapLibreView.tsx` | 查看地图索引和点击链路 | 成功 |
| 6 | `date +%Y%m%d%H%M` | 生成任务 ID 时间前缀 | 成功，得到 `202606151938` |
| 7 | `mkdir -p ... && cp ... && cp ... commands.md` | 创建任务文档目录并复制模板 | 失败，模板目录没有 `commands.md` |
| 8 | `ls -la agentic/tasks/202603100322-_template agentic/tasks/202606151938-graph-info-cohesion-metric` | 确认模板与任务目录状态 | 成功 |
| 9 | `rg -n "function buildGraphIndex|spread|GraphInfoPackage|packageId" ...` | 定位 `spread` 前端传递路径 | 成功 |
| 10 | `sed -n '260,620p' GraphInfoPanel.tsx` | 查看 insight context 与指标区 | 成功 |
| 11 | `git show ffd1b544^:.../MapLibreView.tsx \| rg -n "内聚|分散度|spread|SelectedPkg|selectPackage|Package" -C 2` | 对比旧版包面板逻辑 | 成功，找回旧阈值和文案 |
| 12 | `apply_patch` | 写入需求、现状、设计文档 | 成功 |
| 13 | `apply_patch` | 修改 `GraphInfoPanel.tsx`，恢复内聚性指标展示 | 成功 |
| 14 | `cd web/app && npx tsc --noEmit` | TypeScript 检查 | 成功 |
| 15 | `git diff -- GraphInfoPanel.tsx` | 复核前端 diff | 成功 |
| 16 | `make test-frontend` | 运行前端测试 | 成功，26 个测试文件、154 个用例通过 |
| 17 | `sed -n '1,220p' .agents/skills/frontend-verify/SKILL.md` | 读取 frontend-verify skill | 成功 |
| 18 | `docker compose -f deployments/docker-compose.yml up -d --build frontend` | 重新构建并部署 live frontend | 成功，容器启动 |
| 19 | `curl -fsS http://192.168.67.3:8080/health && curl -fsSI http://192.168.67.3:3000/codesets/.../graph \| head -n 1` | 部署后健康检查和页面访问检查 | 成功，healthy 与 HTTP 200 |
| 20 | `sed -n '1,260p' .agents/skills/frontend-verify/verify.cjs` | 查看验证 harness 凭证和 helper 行为 | 成功 |
| 21 | `node - <<'NODE' ... frontend-verify ...` | 首次 Puppeteer 验证包面板 | 失败，缺少登录凭证 |
| 22 | `rg -n "NEXT_PUBLIC_DEFAULT_LOGIN|DEFAULT.*PASSWORD|admin@codescalpel" deployments/docker-compose.yml .env .env.local` | 查找 demo 登录配置 | 成功，确认 compose 中存在默认账号 |
| 23 | `CS_API_URL=... CS_PASSWORD="$(...)" node - <<'NODE' ...` | Puppeteer 验证点击 package 空白区域 | 失败，扫描逻辑未找到可点击区域 |
| 24 | `CS_API_URL=... CS_PASSWORD="$(...)" node - <<'NODE' ... SCAN_STATS ...` | 扫描 MapLibre 当前视口可点击 district 点 | 成功，console error 为 0 |
| 25 | `CS_API_URL=... CS_PASSWORD="$(...)" node - <<'NODE' ...` | 用扫描点做完整断言 | 失败，`page.mouse.click` 未触发 MapLibre click |
| 26 | `CS_API_URL=... CS_PASSWORD="$(...)" node - <<'NODE' ... TARGET_DEBUG ...` | 调试 DOM 命中和 MapLibre 事件 | 成功，确认 canvas 无遮挡，MapLibre 事件路径可打开面板 |
| 27 | `CS_API_URL=... CS_PASSWORD="$(...)" node - <<'NODE' ... page.click('canvas.maplibregl-canvas', { offset }) ...` | 用真实 canvas offset 点击验证内聚性展示 | 成功，面板显示“内聚性22% / 功能分散 · 内聚低”，console error 为 0 |
| 28 | `view_image /tmp/graph-info-cohesion-canvas-click.png` | 视觉检查最终截图 | 成功，确认指标在左侧信息框中 |
| 29 | `git diff --check` | 最终 diff 空白检查 | 成功 |
| 30 | `git status --short && git diff --stat` | 提交前查看变更范围 | 成功 |
| 31 | `git add ... && git commit -m "fix(graph): 恢复包内聚性指标展示" ...` | 提交本次修复 | 成功，提交 `9df9b71d` |
| 32 | `git push && git status --short && git log -1 --oneline` | 推送并确认工作树状态 | 成功，推送到 `main`；GitHub 返回既有 Dependabot 漏洞提示 |
