# commands

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `sed -n '1,240p' docs/adr/0022-memory-and-sedimentation.md` | 阅读 M4 ADR 0022 | 成功 |
| 2 | `rg --files` / `find pkg ...` / `rg -n ...` | 初步定位 artifact/routine/memory/hooks/frontend 相关实现 | 成功 |
| 3 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 成功，202606120436 |
| 4 | `mkdir -p ... && cp ...` | 创建任务文档目录与模板 | 成功 |
| 5 | `gofmt -w ... && GOCACHE=/tmp/codex-gocache go test ./pkg/artifact ./pkg/routine/handlers ./pkg/api/agent` | 格式化并跑后端定向单测 | 成功 |
| 6 | `npm ci --no-audit --no-fund` | 安装前端依赖 | 成功 |
| 7 | `npx tsc --noEmit` | 前端 TypeScript 检查 | 首次失败，修复 Button variant 与 memory type 兼容后成功 |
| 8 | `npm run build` | Next 生产构建 | 成功；仅剩仓库既有 lint warnings |
| 9 | `GOCACHE=/tmp/codex-gocache go build ./...` | Go 全量构建 | 成功 |
| 10 | `GOCACHE=/tmp/codex-gocache go test ./...` | Go 全量测试 | 成功 |
| 11 | `python3 ... socket bind` / `ss -ltn` / `npm run start -- -p 3000` | 尝试启动本地前端服务做症状级验证 | 失败：沙箱禁止 socket/netlink/listen，`next start` 报 `listen EPERM` |
| 12 | `rg -n "t\\.Skip|Skip\\(" ...` | 确认新增测试没有 t.Skip | 成功，无匹配（rg 退出 1 表示无匹配） |
| 13 | `apply_patch` | 修改 artifact/routine/memory API/frontend 与任务文档 | 成功 |
| 14 | `sed -n '1,220p' .agents/skills/frontend-verify/SKILL.md` | 读取 frontend-verify 纪律并评估症状级验证方式 | 成功；本地服务因沙箱无法监听，未能实际截图 |
| 15 | `apply_patch /tmp/m4-p3-report.md` | 写 M4 P3 报告 | 成功 |
