# 验证记录

## 单元测试

命令：

```bash
npm test -- src/__tests__/components/composer-triggers.test.ts src/__tests__/components/composer-commands.test.tsx src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts
```

结果：

- 通过。
- 6 个测试文件通过。
- 19 个测试用例通过。

覆盖点：

- `@` 与 `/` 在行首或空白后触发。
- 使用光标前最近的触发符。
- `foo@bar`、`a/b` 不误触发。
- 空白、英文/中文标点分隔后关闭触发。
- 按传入 caret 判断，而不是整段文本末尾。
- 删除触发片段后返回新正文和新 caret。

## 构建

首次命令：

```bash
npm run build
```

首次结果：

- 失败。
- 原因：`Composer.tsx` 中 `useState<Trigger>` 仍引用已删除的本地类型名。
- 处理：改为 `useState<ComposerTrigger>`。

重跑结果：

- 通过。
- Next.js 生产构建完成，`/workbench/doc` 等 32 个静态页面生成完成。

## 部署

命令：

```bash
docker compose -f deployments/docker-compose.yml up -d --build frontend
```

结果：

- 通过。
- `code-scalpel:latest` 已重新构建。
- `codescalpel-frontend` 已重建并启动。
- Compose 同时刷新了依赖镜像缓存路径中的 `server` / `decompiler`，最终均成功启动。

## 服务检查

命令：

```bash
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Status}}\t{{.Ports}}'
curl -fsS -I http://localhost:3000
curl -fsS http://localhost:8080/health
```

结果：

- `codescalpel-frontend`：`Up`，映射 `3000->3000`。
- `codescalpel-server`：`Up (healthy)`，映射 `8080->8080`。
- 前端：`HTTP/1.1 200 OK`。
- 后端：`{"service":"code-scalpel-api","status":"healthy"}`。

## 前端症状级验证

工具：

- `frontend-verify` skill。
- Chromium + puppeteer，对真实 `http://localhost:3000/workbench/doc` 验证。

验证动作：

1. 注入真实登录态，打开 `/workbench/doc`。
2. 在 doc rail 的 Composer textarea 输入 `@`。
3. 确认引用候选浮层出现，并记录 DOM 几何。
4. 输入 `foo@bar`。
5. 确认没有候选浮层，避免邮箱误触发。
6. 输入 `/`。
7. 确认命令候选浮层出现，并记录 DOM 几何。
8. 输入 `a/b`。
9. 确认没有候选浮层，避免路径误触发。
10. 收集 console error。

结果：

- `@` 候选浮层出现：`w=277, h=288, x=1154, y=515`。
- `/` 命令浮层出现：`w=277, h=288, x=1154, y=515`。
- `foo@bar` 候选浮层数量为 0。
- `a/b` 候选浮层数量为 0。
- console error 数量为 0。
- 截图：`/tmp/composer-trigger-at.png`、`/tmp/composer-trigger-slash.png`。

## 结论

本切片完成了代码级测试、生产构建、容器重建、HTTP 服务检查和真实页面症状级验证。触发解析规则被抽出后，现有 `@` / `/` 用户行为保持正常。
