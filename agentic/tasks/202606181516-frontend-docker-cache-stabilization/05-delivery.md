# 交付总结

本任务为诊断闭环，未修改代码或配置。

## 需求分析摘要

用户关心前端部署时是否每次都重新安装依赖，以及这是否浪费流量、空间和时间。问题范围定位在前端 Docker build 的 `npm ci` 依赖层、BuildKit npm cache mount 与 builder cache 空间。

## 现状分析摘要

当前 Dockerfile 已经把 `COPY package*.json` 和 `npm ci` 放在源码复制之前，结构上支持依赖层缓存。部署时看到 `npm ci` 重新执行，是因为当时可用 layer cache 未命中；但随后同一代码状态下连续构建，`npm ci` 和 `npm run build` 都命中 `CACHED`。

## 设计方案摘要

不做无证据的 Dockerfile 改动。保留现有缓存结构，记录结论：热缓存不会重装；冷缓存、缓存被 GC、基础镜像变化或 lockfile 变化时会重装，这是正确且可预期的行为。

## 实施内容

- 复核 Dockerfile、`.dockerignore`、Compose frontend 配置和 daemon GC 配置。
- 连续执行前端 Docker build，确认热缓存命中。
- 检查 builder cache 与最终镜像大小。
- 记录后续建议：Node 18 engine warning 应单独升级评估；builder cache 可监控，但不应在本任务中手动大清理。

## 验证结果

- 连续构建显示 `npm ci CACHED`。
- 连续构建显示 `npm run build CACHED`。
- builder cache 约 33.6GB，可回收约 33.6GB。
- 前端最终镜像约 371MB。

## 闭环结论

“每次都完全从头安装依赖”这个判断不成立。准确结论是：热缓存下不会重新安装；冷缓存或缓存失效时会重新执行 `npm ci`，但 npm 下载缓存可降低网络消耗。当前不需要改 Dockerfile；后续更值得单独处理的是 Node 版本升级和 builder cache 监控/GC 策略。
