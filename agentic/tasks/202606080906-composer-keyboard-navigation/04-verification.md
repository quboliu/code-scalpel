# 验证记录

## 单元测试

命令：

```bash
npm test -- src/__tests__/components/composer-keyboard-navigation.test.tsx src/__tests__/components/composer-reference-selection.test.tsx src/__tests__/components/composer-triggers.test.ts src/__tests__/components/composer-commands.test.tsx src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts
```

结果：

- 通过。
- 8 个测试文件通过。
- 34 个测试用例通过。

覆盖点：

- `clampComposerHighlight` 和 `moveComposerHighlight` 的边界行为。
- `ArrowDown` / `ArrowUp` 移动 highlight 并 clamp。
- 候选数量缩小时 highlight 自动 clamp。
- `Esc` 关闭当前浮层。
- `Enter` 选择 `@` 引用候选。
- `Tab` 选择 `/` 命令候选。
- 无候选 selection 消费时，普通 `Enter` 提交。
- `Shift+Enter` 不提交。
- IME composition 期间不提交、不选择。

## 构建

命令：

```bash
npm run build
```

结果：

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
- Compose 同时刷新依赖镜像缓存路径中的 `server` / `decompiler`，最终均成功启动。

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
2. 在 Doc Workbench Composer 输入 `@`。
3. 确认引用候选浮层出现。
4. 按 `Esc`。
5. 确认引用候选浮层关闭。
6. 输入 `/`。
7. 确认命令候选浮层出现。
8. 按 `ArrowDown` 后按 `Enter`。
9. 确认选择第二条命令并落 `auto_tag` command chip。
10. 确认命令候选浮层关闭。
11. 收集 console error。

结果：

- `@` 候选浮层出现：数量 1。
- `Esc` 后候选浮层数量：0。
- `/` 命令浮层出现：数量 1。
- `ArrowDown + Enter` 后 command chip 数量：1。
- command chip 文本：`auto_tag`。
- 命令选中后浮层数量：0。
- console error 数量：0。
- 截图：`/tmp/composer-keyboard-command.png`。

## 结论

本切片完成了代码级测试、生产构建、容器重建、HTTP 服务检查和真实页面症状级验证。键盘 navigation 规则抽出后，Esc 关闭、方向键移动、Enter 选择命令和 command chip 落位均保持正常。
