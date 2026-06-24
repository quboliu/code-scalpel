# 03 方案设计

新增 `pkg/api/documenttemplate` 包，独立管理 document templates。复用现有表，不新增表。权限：system template 只读；private template 仅 owner 可修改。版本创建递增 `version_no`，默认版本切换只允许指向同一 template 的 active version。
