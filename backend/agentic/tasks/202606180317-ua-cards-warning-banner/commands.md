# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认上一切片提交推送后工作区状态 | 成功，`main...origin/main` 干净 |
| 2 | `find ... Understand-Anything` | 定位 UA 参考源码 | 成功，使用仓库内 `reference/项目参考/Understand-Anything` |
| 3 | `sed -n ... 06-ua-parity-matrix.md` | 回看 UA 功能对照矩阵 | 成功，确认 WarningBanner 尚未完成 |
| 4 | `rg -n "WarningBanner|warning|validation|..." ...` | 搜索 UA WarningBanner 与 Cards 现状 | 成功 |
| 5 | `sed -n ... WarningBanner.tsx / App.tsx / store.ts` | 阅读 UA WarningBanner 接入方式 | 成功 |
| 6 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，`202606180317` |
| 7 | `mkdir -p agentic/tasks/202606180317-ua-cards-warning-banner` | 创建任务目录 | 成功 |
| 8 | `apply_patch` | 创建需求、现状、设计、验证、交付和命令文档 | 成功 |
| 9 | `apply_patch` | 修改 Cards model，新增 issue 类型和构建诊断 | 成功 |
| 10 | `apply_patch` | 新增 `CardsWarningBanner` 并接入 `CardsGraphView`、locale、CSS | 成功 |
| 11 | `apply_patch` | 补充 Cards model 测试和 UA parity matrix 状态 | 成功 |
| 12 | `git diff --check` | 检查补丁空白问题 | 成功 |
| 13 | `cd web/app && npm run test -- ua-cards-model geojson-api` | 跑 Cards model 与 geojson API 测试 | 成功，2 个测试文件、3 个用例通过 |
| 14 | `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build` | 前端生产构建 | 成功；存在仓库既有 lint warning，无阻断错误 |
| 15 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend ...` | 构建并部署 3000 前端，随后 curl 冒烟 | 成功，`codescalpel-frontend` 启动，Cards 页面返回 `HTTP/1.1 200 OK` |
| 16 | `node - <<'NODE' ... frontend-verify ...` | 对 3000 Cards 与 Map 做真实浏览器验证 | 成功；当前真实数据无 issue，横幅不显示；console error 为 0 |
| 17 | `view_image /tmp/ua-cards-warning-banner.png` | 查看浏览器验证截图 | 成功，页面没有视觉回退 |
| 18 | `apply_patch` | 新增 `ua-cards-warning-banner` 组件测试 | 成功 |
| 19 | `git diff --check` | 再次检查补丁空白问题 | 成功 |
| 20 | `cd web/app && npm run test -- ua-cards-model ua-cards-warning-banner geojson-api` | 跑模型、横幅组件和 geojson API 测试 | 成功，3 个测试文件、5 个用例通过 |
| 21 | `apply_patch` | 补齐验证记录与交付总结 | 成功 |
