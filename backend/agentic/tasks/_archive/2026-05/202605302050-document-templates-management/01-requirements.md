# 01 需求分析

## 目标

- 提供完整 `/document-templates` 管理页。
- 新增独立 `/document-templates` API，支持 list/create/detail/update/create version/default/archive。
- system template 只读；private template owner 可改。
- 前端新增页面与导航入口。

## 验收标准

- API CRUD/版本管理可用。
- `/document-templates` 页面可查看模板、创建 private 模板、编辑元数据、新建版本、切默认版本、归档。
- Workbench Doc 现有模板选择不破坏。
