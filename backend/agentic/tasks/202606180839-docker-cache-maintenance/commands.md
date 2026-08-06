# 命令记录

| 序号 | 命令/工具 | 用途说明 | 执行结果 |
| --- | --- | --- | --- |
| 1 | `date +%Y%m%d%H%M` | 生成 task-id 时间前缀 | 输出 `202606180839` |
| 2 | `docker system df` | 查看 Docker 镜像、容器、volume、BuildKit cache 占用 | 初始 Build Cache `35.07GB`，可回收 `20.77GB`；Images `56.5GB`，可回收 `45.09GB`；Local Volumes `18.26GB`，可回收 `18.17GB` |
| 3 | `df -h /` | 查看根分区余量 | 初始根分区 `494G`，已用 `212G`，可用 `258G`，使用率 `46%` |
| 4 | `git status --short --branch` | 确认工作区状态 | `main` 分支干净，跟踪 `origin/main` |
| 5 | `docker buildx prune --force --max-used-space 20GB` | 尝试按 20GB 上限清理 BuildKit cache | 释放 `0B`，空间上限策略未命中可删除项 |
| 6 | `docker system df` | 复查 Docker 占用 | Build Cache 仍为 `35.07GB`，可回收 `20.77GB` |
| 7 | `docker buildx du` | 定位 BuildKit cache 年龄与大小 | 发现存在 2-3 周前的可回收 cache，但大头集中在近期构建缓存 |
| 8 | `docker buildx prune --all --force --filter until=168h` | 清理 7 天以前的 BuildKit cache | 释放 `318.5MB` |
| 9 | `docker system df` | 最终复查 Docker 占用 | Build Cache `34.75GB`，可回收 `26.76GB`；Images `56.26GB`，可回收 `44.85GB`；Local Volumes 未动 |
| 10 | `df -h /` | 最终复查根分区余量 | 根分区 `494G`，已用 `213G`，可用 `257G`，使用率 `46%` |
| 11 | `git status --short --branch` | 最终复查工作区 | `main` 分支干净，后续仅新增本任务文档 |
