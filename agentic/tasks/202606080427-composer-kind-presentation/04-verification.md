# 04 验证记录

## 验证范围

本次验证覆盖 Composer `@` 引用 kind presentation helper、`MentionPopover` 快路径、`BrowseModal` 浏览全部路径，以及前端容器重建后的真实页面渲染。

## 自动化测试

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| Composer 目标测试 | `npm test -- src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts` | 通过，3 个测试文件、8 个测试 |
| Diff 检查 | `git diff --check` | 通过，无空白错误 |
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

- `/workbench/doc` 截图成功，`CONSOLE_ERRORS: 0`。
- `/workbench/doc` 页面 Composer textarea 存在，几何约 `277x78`。
- 在 Composer 输入 `@` 后，`MentionPopover` 出现，几何约 `277x288`，候选行包含 `Codeset`、`Diagram set`、`Writing paradigm` 等 kind badge，`CONSOLE_ERRORS: 0`。
- 点击 `Browse all…` 后，`BrowseModal` 出现，几何约 `1152x780`，左侧 kind 展示包含 `Project context`、`Rendered diagram`、`Writing pattern` 等描述，`CONSOLE_ERRORS: 0`。

验证过程中有两次临时脚本错误：

- 第一次 MentionPopover 量测脚本发生 shell 字符串误展开，输出不作为结论。
- 第一次 BrowseModal 量测脚本把 Node 变量误用到浏览器上下文，已修正并重跑通过。

## 结论

本轮变更的自动化测试、production build、容器部署、真实前端页面冒烟均通过。
