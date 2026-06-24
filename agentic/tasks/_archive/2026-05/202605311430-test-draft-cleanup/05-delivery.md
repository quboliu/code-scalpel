# 05 交付总结（测试草稿清理）

- Task ID: 202605311430-test-draft-cleanup
- 级别: **P**（生产 DB 写操作）
- 角色: Claude 执行（用户显式授权"全部 33 篇归档"）。

## 背景与目标

doc workbench 开发/验证期间在 demo admin（`admin@codescalpel.local`）账号下累积了大量测试草稿，污染草稿列表。目标：清理这些测试草稿，恢复干净列表。

## 现状分析

- 草稿存于 `documents` 表，归属每用户保留 collection（`document_collections.slug='creation-drafts'`）。
- 只读盘点：admin 的 creation-drafts 下共 **33 篇**，全部 `is_archived=false`，无任何真实用户内容——全是开发/验证产物：`无标题创作`（空/smoke）、`Puppeteer 模板来源…`、`S-3 验证文档`×多、`range-edit 冒烟`×3、`表格上线验证`、`UI选区验证`、`byte保真验证`、`多行选区验证`、`发布验证` 等。
- `documents` 表已有 `is_archived` 字段；`ListDrafts` 查询带 `documents.is_archived = false` 过滤（`pkg/api/doccreation/service.go:244`）——故软归档即可从列表隐藏。

## 方案（软归档，非硬删）

- 对 admin 的 creation-drafts 下 `is_archived=false` 的全部草稿执行 `UPDATE … SET is_archived=true`，范围用 collection slug + owner email 限定，事务内执行。
- **不硬删**：proposals / revisions / trace events / plans 全部保留；无 FK 级联风险；完全可逆。

## 风险评估（P 级附加）

| 风险 | 评估 | 缓解 |
| --- | --- | --- |
| 误伤真实用户内容 | 低——盘点确认 33 篇全是测试数据，且 demo 部署仅 admin 一个用户 | 范围限定 owner=admin + slug=creation-drafts；执行前快照全部 id |
| 不可逆 | 无——软归档可逆 | 设回 `is_archived=false` 即恢复；id 清单已持久化 |
| 数据丢失 | 无——不删行 | 仅改布尔标志 |
| 误改其它 collection/用户 | 低 | UPDATE 用 collection+owner JOIN 严格限定；事务内先 UPDATE 后验证再 COMMIT |

## 回滚方案

全部恢复（id 清单见同目录 `archived-draft-ids.txt`，33 个）：

```bash
docker exec codescalpel-postgres psql -U postgres -d codescalpel -c \
 "UPDATE documents SET is_archived=false WHERE id IN ('$(paste -sd"','" archived-draft-ids.txt)');"
```

## 灰度/分批

不适用——一次性 33 行、范围明确、可逆。事务内 BEGIN→UPDATE→COMMIT 原子执行。

## 监控观察点

- 执行后真实 API `GET /doc-creation/drafts` 应返回 `draftCount=0 / total=0`。
- 若用户报告"草稿不见了但想找回"，按回滚方案恢复。

## 验证结果

- DB 层：`UPDATE 33`；归档后 `is_archived=false` 计数 = 0。
- **真实 API 复验**（非只看 DB）：`GET /doc-creation/drafts`（admin token，live :8080）返回 `{draftCount:0, total:0}`。

## 闭环结论

✅ 已闭环。33 篇测试草稿全部软归档，草稿列表清空，数据可逆保留。回滚 id 清单已落盘 `archived-draft-ids.txt`。
