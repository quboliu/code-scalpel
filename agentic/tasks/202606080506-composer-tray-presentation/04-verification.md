# 04 验证记录

## 验证范围

本次验证覆盖 `ReferenceTray` 通过共享 kind presentation 渲染已选中 `@` chip、chip 移除行为、前端 build、容器部署与真实页面交互。

## 自动化测试

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| Composer 目标测试 | `npm test -- src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts` | 通过，4 个测试文件、9 个测试 |
| Diff 检查 | `git diff --check` | 通过，无空白错误 |
| 集中度检查 | `rg -n "referenceKindTone\|referenceKindIcon\|referenceKindPresentation" web/app/src/components/composer/ReferenceTray.tsx web/app/src/components/composer/BrowseModal.tsx web/app/src/components/composer/MentionPopover.tsx web/app/src/components/composer/referencePresentation.tsx` | 通过，`ReferenceTray` 只调用 `referenceKindPresentation` |
| 前端 production build | `npm run build` | 通过 |

## 部署验证

执行：

```bash
docker compose -f deployments/docker-compose.yml up -d --build frontend
docker ps --filter name=codescalpel-frontend --filter name=codescalpel-server --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
curl -fsS -I http://localhost:3000
curl -fsS http://localhost:8080/health
```

结果：

- `codescalpel-frontend` 使用 `code-scalpel:latest` 启动，端口 `3000` 可达。
- `codescalpel-server` 使用 `code-scalpel-server:latest` 启动，状态为 `healthy`。
- `http://localhost:3000` 返回 `HTTP/1.1 200 OK`。
- `http://localhost:8080/health` 返回 `{"service":"code-scalpel-api","status":"healthy"}`。

## 症状级前端验证

使用 `frontend-verify` 对真实部署页面验证：

- 打开 `/workbench/doc`。
- 在 Composer 输入 `@`。
- 选择第一个候选 `zod (default sample)`。
- 已选中引用落入 `ReferenceTray` chip。

实际观测：

- chip 数量为 1。
- chip 文本为 `zod (default sample)`。
- chip class 包含 codeset 的 sky tone。
- chip 含 icon。
- chip 含 `aria-label="移除引用"` 的 remove button。
- `CONSOLE_ERRORS: 0`。

## 结论

本轮变更的自动化测试、production build、容器部署、真实前端交互验证均通过。
