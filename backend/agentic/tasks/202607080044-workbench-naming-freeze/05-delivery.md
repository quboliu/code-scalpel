# 05 交付：Workbench 命名新增冻结

## 交付内容

- 新增 `docs/workbench-to-studio-migration.md`：
  - 按 `legacy_route_alias`、`legacy_doc_history`、`product_copy_to_rename`、`seed_key_to_migrate`、`dto_or_operation_to_alias`、`test_or_script_legacy` 分类当前命中。
  - 明确 `workbench_doc`、`workbench-doc`、`workbench-doc-diagram`、`CodeScalpelWorkbenchDoc/1.0` 不能无迁移窗口直接替换。
- 新增 `scripts/check-workbench-naming.sh`：
  - 扫描 tracked 核心文件。
  - 用 allowlist 控制文件级最大命中数。
  - 新增未登记命中时 fail-closed。
- 新增 `scripts/workbench-naming-allowlist.txt`：
  - 当前基线为 62 个文件、188 条匹配行。
  - 删除旧命中不会失败，新增命中需要更新迁移表和 allowlist。
- CI 接入 `naming-guard` job。
- 修正 `docs/design/hf-frontend-rebuild-v1.md` 中“不得出现 Studio”的遗留矛盾。

## 闭环结论

TODO-003 已闭环：后端新增正式 Workbench 命名现在有门禁保护。后续可以进入 TODO-004，用浏览器验证把 `/studio` 和 legacy alias 的真实用户路径钉住。
