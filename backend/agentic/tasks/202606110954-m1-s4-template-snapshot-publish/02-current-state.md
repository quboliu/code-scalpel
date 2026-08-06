# 02 现状分析

## 1. 当前实现位置

- `internal/bootstrap/assetcore`: 已有 step01-step04，step04 提供 `published_version_id` 迁移与 sqlite 测试惯例。
- `internal/models/doc_creation.go`: `DocumentTemplate` 只有 `DefaultVersionID`，代表当前默认版本。
- `internal/models/diagram_template.go`: `DiagramTemplate` 只有 `DefaultVersionID`，图范式 fork 当前拷贝默认版本。
- `pkg/api/doccreation/paradigm.go`: 写作范式 CRUD、列表、详情、默认版本、归档。
- `pkg/api/doccreation/service.go`: `ListTemplates` 与 `findTemplateVersionWithDB` 用可见性谓词读取 template version。
- `pkg/api/diagramparadigm/service.go`: 图范式 CRUD、列表、详情、默认版本、fork。
- `pkg/api/diagramparadigm/binding_service.go`: 图范式绑定、升级与加载 body。
- `pkg/api/market/service.go`: Market 读取 public 图范式。

## 2. 关键路径

- 编辑态: owner 创建版本、设置 `default_version_id`、详情/列表展示默认版本。
- 公开消费态:
  - Market 图范式列表按 `visibility='public'` 列出模板头。
  - 写作范式 @ 引用 `ListTemplates`/`findTemplateVersionWithDB` 按可见性读取任意版本。
  - 图范式绑定可绑定可见版本，升级用 `default_version_id`。
  - 图范式 fork 复制源默认版本。

## 3. 已知问题

- 两个 template 表没有 `published_version_id`，public 等于暴露 latest/default。
- public 数据没有发布帧指针不变式，无法区分「已发布帧」与「编辑态默认帧」。
- 当前没有显式范式 publish/unpublish 路由；测试通过直接更新 `visibility` 模拟撤回。
- Market 只有图范式资产类型，未发现写作范式作为 Market 资产直接暴露。

## 4. 上下游影响

- 上游: assetcore 启动迁移会在服务启动时执行，失败即服务启动失败。
- 下游: Market、doccreation 生成计划、图范式绑定与 drawchat 注入、fork 源内容。

## 5. 结论

需要补 step05、模型字段、显式 publish/unpublish 服务方法与路由，并将公开消费查询改为 `published_version_id`。owner 自己的详情/列表保持编辑态读取默认版本。
