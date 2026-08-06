# 04 验证记录

## Targeted 测试

```bash
/usr/local/go/bin/gofmt -w pkg/api/doccreation/service.go pkg/api/doccreation/service_test.go && /usr/local/go/bin/go test ./pkg/api/doccreation
```

首次结果：

```text
FAIL TestApplyProposalMarksStructuredReplaceSectionConflict
proposal status = pending, want conflicted
```

原因：在事务内把 proposal 更新为 `conflicted` 后返回 `ErrProposalConflict`，事务回滚导致状态更新没有持久化。

修复：`ApplyProposal` 捕获 `ErrProposalConflict` 后，在事务外通过 `markOwnedProposalConflicted` 持久化 owned proposal 的 `conflicted` 状态。

最终结果：

```text
ok  	github.com/quboliu/code-scalpel/backend/pkg/api/doccreation	0.074s
```

## 独立 smoke 栈验证

```bash
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build server
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml up -d server
DOC_CREATION_API_BASE=http://127.0.0.1:8280/api/v1 DOC_CREATION_FRONTEND_BASE=http://127.0.0.1:3200 scripts/doccreation-drafts-smoke.sh
WORKBENCH_DOC_API_BASE=http://127.0.0.1:8280/api/v1 WORKBENCH_DOC_FRONTEND=http://127.0.0.1:3200 node scripts/workbench-doc-smoke.mjs
```

结果：

- server 镜像重建通过。
- 健康检查第 3 次 `api=200`。
- API smoke 通过：`pass=24 fail=0 total=24`。
- 浏览器 smoke 通过：manual-first 空态、草稿选择、版本快照、版本对比均通过。

## 覆盖范围

- 结构化 `append_section` patch apply。
- `replace_section` heading 缺失冲突标记。
- legacy proposal 无 `markdown_patch` 时继续按 `preview_markdown` fallback。
- 既有 plan/proposal/revision smoke 兼容。

## 结论

Stage 3 proposal/Markdown patch 已完成后端闭环。proposal 现在保存 `markdown_patch`，apply 优先按结构化 patch 生成下一版正文，冲突会持久化为 `conflicted`。
