# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `git status --short --branch` | 确认上一任务提交推送后的工作区状态 | 成功，`main...origin/main` 干净 |
| 2 | `rg -n "diffOverlay|diff-overlay|changedNode|affectedNode|DiffToggle|diffMode|changed|affected" ...` | 搜索前后端是否已有 Cards 可用 diff overlay 数据源 | 成功；Cards 无直接可消费 diff 数据，命令输出包含大量无关 tsbuildinfo，后续已收敛搜索范围 |
| 3 | `sed -n ... DiffToggle.tsx / store.ts` | 阅读 UA DiffToggle 和 store 行为 | 成功 |
| 4 | `rg -n "diff|changed|affected|previous|baseline|incremental" ...` | 搜索当前 Cards 和后端增量/diff 相关实现 | 成功，确认存在后端增量布局和 snapshot diff 概念，但未接 Cards 前端 |
| 5 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，`202606180303` |
| 6 | `apply_patch` | 创建本任务流程文档和命令记录 | 成功 |
| 7 | `apply_patch` | 新增 Cards diff overlay hook、DiffToggle 组件，并接入 Header / GraphView / locale / CSS | 成功 |
| 8 | `git diff --check` | 检查补丁空白问题 | 成功 |
| 9 | `cd web/app && npm run test -- ua-cards-model geojson-api` | 跑 Cards 模型与 geojson API 相关前端测试 | 成功 |
| 10 | `cd web/app && NEXT_TELEMETRY_DISABLED=1 npm run build` | 前端生产构建 | 成功；存在仓库既有 lint warning，无阻断错误 |
| 11 | `docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend ...` | 构建并部署 3000 前端，随后 curl 冒烟 | 成功，`codescalpel-frontend` 启动，Cards 页面返回 `HTTP/1.1 200 OK` |
| 12 | `sed -n '1,220p' .agents/skills/frontend-verify/SKILL.md` | 按 skill 规则读取真实前端验证说明 | 成功 |
| 13 | `node - <<'NODE' ... frontend-verify ...` | 第一次浏览器验证 Cards diff 入口 | 失败；脚本把总览 layer 点击误判为选中，实际是进入下一层 |
| 14 | `node - <<'NODE' ... frontend-verify ...` | 按真实 layer → package → file 交互链路重跑浏览器验证 | 成功；diff 禁用态正确，点击不清选择，Map 冒烟通过，Console error 为 0 |
| 15 | `view_image /tmp/ua-cards-diff-toggle-shell.png` | 查看浏览器验证截图 | 成功，视觉状态符合预期 |
| 16 | `apply_patch` | 补齐验证记录与交付总结 | 成功 |
