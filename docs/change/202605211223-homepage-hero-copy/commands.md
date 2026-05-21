# 命令与工具记录

## 文档信息

- Task ID: 202605211223-homepage-hero-copy
- 日期: 2026-05-21

## 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M && date +%F` | 获取 task-id 时间戳与日期 | ✅ 输出 `202605211223` 与 `2026-05-21` |
| 2 | `git status --short --branch` | 检查分支与工作区状态 | ✅ 当前分支 `feat/ui-upgrade`，工作区初始干净 |
| 3 | `rg -n "home\\.heroTitle\|home\\.description" web/app/src/lib/i18n.tsx` | 定位首页首屏文案 | ✅ 找到英文和中文文案 |
| 4 | `ps -ef \| rg 'next dev -H 0.0.0.0 -p 3002' \| rg -v rg || true` | 检查 3002 预览服务 | ✅ 3002 正在运行 |
| 5 | `mkdir -p docs/change/202605211223-homepage-hero-copy` | 创建本次任务目录 | ✅ 创建成功 |
| 6 | `apply_patch` | 新增 S 级需求、交付和命令记录文档 | ✅ 写入成功 |
| 7 | `apply_patch` | 重写首页英文与中文首屏文案 | ✅ 写入成功 |
| 8 | `npm run build` | 前端构建验证 | ✅ 通过 |
| 9 | `pkill -f "next dev -H 0.0.0.0 -p 3002" || true` | 构建后重启前清理旧 3002 dev server | ✅ 执行完成 |
| 10 | `npm run dev -- -H 0.0.0.0 -p 3002` | 重新启动 3002 预览服务 | ✅ 启动成功 |
| 11 | `apply_patch` | 更新交付总结与命令记录 | ✅ 写入成功 |
