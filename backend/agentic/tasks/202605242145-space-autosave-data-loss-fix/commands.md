# 命令与工具记录

## 文档信息

- Task ID: 202605242145-space-autosave-data-loss-fix
- 日期: 2026-05-24

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `ls ~/WorkSpace/DataVolume/pics/` + Read 截图 PixPin_2026-05-25_09-26-34.png | 确认症状（默认 Live 显示 placeholder） | ✅ 看到空白 + "开始编写..." |
| 2 | `docker ps` / `docker inspect codescalpel-frontend` | 确认前端容器状态与镜像时间戳 | ✅ 容器 healthy，镜像新鲜 |
| 3 | `docker exec codescalpel-frontend grep '加载中…' /app/.next/static/...` | 确认 round 2 修复进了 bundle | ✅ "加载中…" 命中 |
| 4 | `grep 'initialMarkdown:' bundle` | 确认 round 3 `draft || content` 进了 bundle | ✅ `let e=a\|\|r; initialMarkdown:e` 命中 |
| 5 | `curl POST /api/v1/auth/login` 用 admin@codescalpel.local | 获取 JWT token 用于后续 API 调试 | ✅ 拿到 token |
| 6 | `curl GET /api/v1/projects/<pid>/space/content?path=profile-card.md` | 拿真实 API 响应 | ✅ **content="" size=0 version_no=10** —— 症状层证据 |
| 7 | `curl GET /api/v1/projects/<pid>/space/items/<iid>/revisions` | 看修订历史 | ✅ v9=11299 → v10=0；change_summary="更新 Space 文件"（前端硬编码） |
| 8 | `curl GET .../space/content?path=loadtest/big-50m.md` / `samples/d2/01-node-edge.d2` | 验证其他文件没被刷空 | ✅ 都 version_no=1，未受影响 |
| 9 | `docker exec postgres psql -c "SELECT ... revision_no, size_bytes ..."` | DB 层确认修订表 | ✅ 与 API 一致 |
| 10 | `docker exec postgres psql -c "SELECT content_text WHERE version_no=9" > /tmp/profile-card-v9-recovery.md` | 备份 v9 内容用于恢复 | ✅ 11300 bytes（含末尾换行） |
| 11 | `python3 - <<'PY' verify utf-8 bytes` | 字节级对账：11299 UTF-8 == v9 size_bytes | ✅ 精确匹配 |
| 12 | Agent(subagent_type=Explore) 深度查 mount 时序 | 一路证据补充 | ✅ 提到 Plate value mount-only 假设 |
| 13 | `codex exec --model gpt-5.5 -- bug-context.md` 后台 | 第二路证据 | ✅ 找到 Plate v48 `usePlateEditor` memo deps 不含 value + Slate React 仅 mount 首帧 useState 设 editor.children + React Query v5 `isLoading = isPending && isFetching` 的源码引用 |
| 14 | `agy -p bug-context.md` 后台 | 第三路证据 | ✅ 找到 useSpaceFile 持久挂载 → draft 跨 path 污染、推荐 path-id remount key |
| 15 | `npx vitest run src/__tests__/space/` | 跑 Space 模块 25 个测试 | ✅ 全部通过 |
| 16 | `docker compose up -d --build frontend` | 重新构建 + 重启前端 | ⏳ 后台 |
| 17 | `curl PUT /api/v1/projects/<pid>/space/content?path=profile-card.md` 带 v9 内容 + base_revision_id=v10 | 数据恢复 | ⏳ 待 frontend 部署后执行 |
| 18 | `curl GET .../space/content` 验证 size>=11299 | 验证恢复成功 | ⏳ |
| 19 | `git add tasks/.../ + 关联代码 + commit + push` | 提交 | ⏳ |
