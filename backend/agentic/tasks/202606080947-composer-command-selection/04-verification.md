# 验证记录

## 验证范围

本次验证覆盖：

- `useCommandSelection` 的命令身份解析、内置命令消费语义、Skill arm-the-turn 语义、缺失索引保护。
- `Composer.tsx` 接入新 hook 后的既有 Composer 行为。
- 前端 production build。
- 前端容器重建部署。
- 真实 `/workbench/doc` 页面中的 `/` 命令选择症状。

## 自动化测试

| 项目 | 命令 | 结果 |
| --- | --- | --- |
| Composer 目标测试 | `npm test -- src/__tests__/components/composer-command-selection.test.tsx src/__tests__/components/composer-overlay-state.test.tsx src/__tests__/components/composer-keyboard-navigation.test.tsx src/__tests__/components/composer-reference-selection.test.tsx src/__tests__/components/composer-triggers.test.ts src/__tests__/components/composer-commands.test.tsx src/__tests__/components/composer-reference-presentation.test.tsx src/__tests__/components/composer-reference-tray.test.tsx src/__tests__/components/composer-browse-modal.test.tsx src/__tests__/components/composer-candidates.test.ts` | 通过，10 个测试文件、46 个测试 |
| 前端 production build | `npm run build` | 通过，Next build 完成 |
| diff 空白检查 | `git diff --check` | 通过，无输出 |

## 部署验证

执行：

```bash
docker compose -f deployments/docker-compose.yml up -d --build frontend
```

实际结果：

- `code-scalpel:latest` 构建成功。
- `codescalpel-frontend` 已重建并启动。
- compose 同步重建并重启了 `codescalpel-server` 与 `codescalpel-decompiler`。
- `codescalpel-server` 状态为 `healthy`。
- `codescalpel-decompiler` 状态为 `healthy`。
- `http://localhost:3000` 返回 `HTTP/1.1 200 OK`。
- `http://localhost:8080/health` 返回 `{"service":"code-scalpel-api","status":"healthy"}`。

## 症状级前端验证

使用 `frontend-verify` harness 对真实部署页面验证：

- 打开 `/workbench/doc`。
- 定位可输入的 Composer textarea。
- 输入 `/`。
- slash popover 展示 built-in 与 skill 命令。
- 选择 `/auto_tag`。
- 检查 `CommandChip` 是否出现。

实际观测：

- 页面上找到 1 个可输入 Composer textarea。
- slash popover 中出现 `/clear`、`/auto_tag`、`/format`、`/reasoning`、`/structure` 等命令。
- 选中行文本为 `/auto_tag读取文档内容自动抽取 3-5 个核心主题标签（auto namespace）skill`。
- command chip 文本为 `auto_tag`。
- command chip 几何约 `93x30`。
- chip 内有 `aria-label="取消命令"` 的清除按钮。
- `CONSOLE_ERRORS: 0`。

## 结论

本次命令选择抽取没有改变 `/` 命令的用户可见行为。目标测试、production build、容器部署与真实页面症状级验证均通过。
