# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date '+%Y%m%d%H%M %F %T %Z'` | 生成 task-id 时间前缀 | 成功，得到 `202606041215` |
| 2 | `git status --short --branch` | 检查工作区状态 | 成功，工作区干净 |
| 3 | `sed -n '716,728p' ... && sed -n '916,923p' ...` | 确认两处 Recents 图标代码 | 成功，均缺 `shrink-0` |
| 4 | `apply_patch` | 给两处 Recents `MessageSquare` 加 `shrink-0`，标题加 `min-w-0 flex-1` | 成功 |
| 5 | `npx tsc --noEmit` | 前端类型检查 | 成功 |
| 6 | `git diff -- web/app/src/components/cody/Cody.tsx` | 检查代码 diff | 成功，仅两处预期 class 修改 |
| 7 | `docker compose -f deployments/docker-compose.yml build frontend` | 重建现有 frontend 镜像 | 成功 |
| 8 | `docker compose -f deployments/docker-compose.yml up -d --no-deps frontend` | recreate 现有 3000 前端容器 | 成功 |
| 9 | `CS_BASE_URL=http://localhost:3000 ... node <<'NODE' ...` | 真实 3000 DOM 量测 Recents 图标尺寸 | 成功，12 条均为 `16x16` 且 `flex-shrink: 0`，`CONSOLE_ERRORS: 0` |
