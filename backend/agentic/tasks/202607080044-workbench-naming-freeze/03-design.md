# 03 设计：命名冻结 Module

## 最终方案

新增一个后端 naming policy module：

- Interface：`scripts/check-workbench-naming.sh`
- Adapter：`scripts/workbench-naming-allowlist.txt`
- 文档真源：`docs/workbench-to-studio-migration.md`
- CI seam：`.github/workflows/ci.yml` 的 `naming-guard` job

## 门禁规则

脚本扫描 tracked 文件中的以下 token：

```text
workbench|Workbench|/workbench|workbench_doc|workbench-doc|CodeScalpelWorkbench
```

扫描范围：

```text
CONTEXT.md README.md api cmd internal pkg scripts docs .github
```

排除：

- `docs/workbench-to-studio-migration.md`
- `scripts/check-workbench-naming.sh`
- `scripts/workbench-naming-allowlist.txt`

这些文件是治理工具本身，必然包含旧词。CI 文件 `.github/workflows/ci.yml` 会保留 1 条脚本路径命中，用 allowlist 登记。

## Allowlist 形态

使用“文件级 + 最大命中行数”：

```text
path<TAB>max_count<TAB>category<TAB>note
```

原因：

- 比逐行 allowlist 更稳，不会因为文档换行或注释重排频繁破。
- 比纯文件 allowlist 更严，新增同文件命中会让 count 超限并失败。
- 删除旧命中不会失败；这鼓励逐步清理。

## 分类规则

| 分类 | 含义 | 下一步 |
| --- | --- | --- |
| `legacy_route_alias` | 兼容旧路由或文档记录旧路由 | TODO-004 验证 alias，后续按发布窗口删除。 |
| `legacy_doc_history` | 历史 ADR、onboarding、research、面试材料 | 不作为目标态引用；必要时补 “historical” 注记。 |
| `product_copy_to_rename` | 面向用户或 LLM 的文案/注释 | 小切片改成 Studio / Bucket / Settings。 |
| `seed_key_to_migrate` | seed prompt、skill 描述、system template 文案 | 需要确认 seed 刷新策略和线上数据影响后迁移。 |
| `dto_or_operation_to_alias` | metadata、tag、marker、User-Agent、operation 名 | 需要别名期与数据迁移，不在本任务直接改。 |
| `test_or_script_legacy` | 冒烟脚本和历史测试 fixture | 随真实路径迁移和 TODO-004 验证更新。 |

## 候选方案

| 方案 | 内容 | 结论 |
| --- | --- | --- |
| A | 纯文档迁移表 | 不足，不能防新增。 |
| B | 文件级 allowlist + count 门禁 | 采用。能防新增，又便于维护。 |
| C | 逐行 exact allowlist | 太脆，文档正常编辑会产生噪音。 |
| D | 本轮直接全量 rename | 不采用。`workbench_doc`、`workbench-doc` 等可能是历史数据合同，不能无迁移窗口直接改。 |

## 风险

- 文件级 count 无法发现同一文件内“一行旧词被另一行旧词替换”的语义漂移。这个风险由 code review 和迁移表补足。
- CI 只覆盖 tracked 文件；未暂存本地草稿不参与检查。提交前需要先 `git add` 再运行脚本，CI 会检查最终提交结果。

## 回滚

删除 CI job、脚本、allowlist 和迁移表即可；不涉及数据与运行时代码。
