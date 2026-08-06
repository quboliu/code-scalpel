# 04 验证记录

## 验证范围

本次验证覆盖 `useCommands` hook 的 skill command 拉取、命令行构建、armed command label fallback、`Composer` 接入、前端 build、容器部署与真实 `/` 命令交互。

## 自动化测试

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| Composer 目标测试 | `npm test -- src/__tests__/components/composer-commands.test.tsx src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts` | 首次通过；中断后一次复跑遇到 `BrowseModal` 测试时序失败；单独复跑和再次合集复跑均通过 |
| Diff 检查 | `git diff --check` | 通过，无空白错误 |
| 集中度检查 | `rg -n "api\\.composer\|SkillCommand\|skillCommands\|setSkillCommands\|skillsLoading\|buildCommandRows\|commandLabel" web/app/src/components/composer/Composer.tsx web/app/src/components/composer/useCommands.ts` | 通过，API 与 skill state 只在 `useCommands.ts` |
| 前端 production build | `npm run build` | 第一次失败，缺 `CommandRow` type import；修复后通过 |

## 部署验证

执行：

```bash
docker compose -f deployments/docker-compose.yml up -d --build frontend
docker ps --filter name=codescalpel-frontend --filter name=codescalpel-server --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
curl -fsS -I http://localhost:3000
curl -fsS http://localhost:8080/health
```

结果：

- `codescalpel-frontend` 使用 `code-scalpel:latest` 启动，端口 `3000` 可达。
- `codescalpel-server` 使用 `code-scalpel-server:latest` 启动，状态为 `healthy`。
- `http://localhost:3000` 返回 `HTTP/1.1 200 OK`。
- `http://localhost:8080/health` 返回 `{"service":"code-scalpel-api","status":"healthy"}`。

## 症状级前端验证

使用 `frontend-verify` 对真实部署页面验证：

- 打开 `/workbench/doc`。
- 在 Composer 输入 `/`。
- slash popover 出现 built-in 与 skill 命令。
- 选择 skill command `auto_tag`。
- `CommandChip` 正常出现。

实际观测：

- command chip 数量为 1。
- chip 文本为 `auto_tag`。
- chip 几何约 `93x30`。
- chip 含 slash 图标。
- chip 含 `aria-label="取消命令"` 的 clear button。
- `CONSOLE_ERRORS: 0`。

## 结论

本轮变更的目标测试、production build、容器部署、真实前端交互验证均通过。中途出现的测试时序失败与 TypeScript import 问题均已记录并处理。
