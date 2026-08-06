# 01 需求分析：Workbench 命名迁移表与冻结门禁

## 背景

TODO-002 已冻结产品语言：`Studio` 是 `/studio` 正式全局创作工作台，`Workbench` 只保留为 legacy alias / 历史代码命名。当前后端仍有 `workbench`、`Workbench`、`/workbench`、`workbench_doc`、`workbench-doc`、`CodeScalpelWorkbenchDoc` 等命中；不能立即破坏兼容路径和历史数据字段，但也不能让旧词继续扩散。

## 目标

- 盘点当前 tracked 后端命中，并按 ADR 0032 要求分类。
- 新增 `docs/workbench-to-studio-migration.md`，记录旧名、新名、兼容策略、公开性、OpenAPI 影响和迁移窗口。
- 新增脚本门禁，禁止新增未登记的 `workbench` 命中。
- 将门禁接入后端 CI。
- 不做大规模 runtime rename；本任务只建立治理 seam。

## 非目标

- 不删除或改写前端 `/workbench*` legacy redirect。
- 不重命名 `workbench_doc` metadata、`workbench-doc` tag、`CodeScalpelWorkbenchDoc` User-Agent 等可能被历史数据或外部链路依赖的值。
- 不迁移数据库历史数据。
- 不改 OpenAPI 合同。

## 用户故事

作为后续开发者，我需要在提交前知道是否新增了不合理的 Workbench 正式命名，并能从迁移表判断旧命名该迁到 Studio、Space、Document creation 还是 Settings。

## 验收

- 当前已知命中有迁移分类。
- 新增未登记 `workbench` 命中会让脚本非零退出。
- 现有已登记命中可以通过脚本。
- CI 会运行冻结门禁。
- TODO 总表更新为 TODO-003 完成。
