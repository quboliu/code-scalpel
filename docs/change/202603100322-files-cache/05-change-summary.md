# 05 修改说明

## 文档信息

- Task ID: `202603100322-files-cache`
- 需求标题: 文件树与文件内容缓存
- 日期: 2026-03-10

## 1. 改了什么

- 为 `files.Service` 增加了项目级进程内缓存
- 缓存内容包括：
  - 本地 ZIP 路径
  - 文件树响应
  - ZIP 条目索引
  - 文件内容缓存
- `upload-complete` 成功后会主动失效对应项目缓存
- 新增文件缓存 hit/miss metrics

## 2. 为什么这么改

- 当前文件浏览路径每次都会重新下载 ZIP 和重建索引，热点访问成本太高
- 进程内短时缓存可以在不引入 Redis 的前提下，立刻复用热点项目的文件浏览结果
- 上传完成后主动失效，可以避免短时缓存长期返回旧内容

## 3. 改动文件清单

- [service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/files/service.go)
- [service.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/upload/service.go)
- [router.go](/home/quboliu/WorkSpace/code-scalpel/pkg/api/router.go)
- [metrics.go](/home/quboliu/WorkSpace/code-scalpel/pkg/metrics/metrics.go)
- [04-verification.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-files-cache/04-verification.md)
- [05-change-summary.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-files-cache/05-change-summary.md)
- [06-closure.md](/home/quboliu/WorkSpace/code-scalpel/docs/change/202603100322-files-cache/06-closure.md)

## 4. 配置 / 接口 / 数据变更

- 配置变更：无
- 接口变更：无业务 API 变更
- 数据库变更：无
- 新增 metrics：
  - `codescalpel_files_cache_requests_total{kind,result}`

## 5. 风险与回滚

- 风险：
  - 当前缓存仅在单 API 实例内生效
  - TTL 窗口内仍依赖上传完成事件做主动失效
- 回滚方式：
  1. 回退 `files.Service` 缓存逻辑
  2. 回退 upload 对缓存失效的调用
  3. 回退文件缓存 metrics
  4. 重建并重启 `server`

## 6. 已知限制

- 当前缓存没有跨实例共享
- 当前内容缓存只缓存已访问过的文件，不做全量预热
- 当前 TTL 为代码内固定短时值，不支持环境变量配置
