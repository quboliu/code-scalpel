# 04 验证记录

## 构建

- 首次命令：`NEXT_TELEMETRY_DISABLED=1 npm run build`
- 首次结果：失败。
- 失败原因：`for...of dedupedFiles` 直接迭代 `Map`，当前 TS target 不允许未开启 `--downlevelIteration` 的 Map 迭代。
- 修复：改为 `Array.from(dedupedFiles.entries())`。

- 最终命令：`NEXT_TELEMETRY_DISABLED=1 npm run build`
- 最终结果：通过。
- 备注：仍有既有 React Hook / a11y / `img` lint warning，本次文件树改造未新增构建失败。

## 补丁检查

- 命令：`git diff --check && git diff --stat`
- 结果：通过。
- 改动范围：`CardsFilesPanel.tsx`、`CardsSidebar.tsx`、`cards.module.css`、`locales.ts` 与任务文档。

## 部署

- 命令：`docker compose -f deployments/docker-compose.yml build frontend && docker compose -f deployments/docker-compose.yml up -d --no-deps frontend`
- 结果：frontend 镜像构建成功，`codescalpel-frontend` 已重新创建并启动。
- 页面检查：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards` 返回 `200`。

## 真实浏览器验证

- 工具：`frontend-verify` / Puppeteer，访问真实 `http://192.168.67.3:3000`。
- 页面：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- 操作：
  - 打开 Files tab。
  - 自动展开未展开的 folder row，直到出现 file row。
  - 双击第一个 file row。
- 观测：
  - folder row 数量：`53`
  - 展开后 file row 数量：`1`
  - 双击文件：`migrate_v1.1_vocab.go`
  - 双击后 active tab：`信息`
  - `ua-cards-code-viewer` 出现：是
  - Code Viewer 显示目标文件源码：是
  - Console errors：`0`
- 截图：`/tmp/ua-cards-file-explorer-tree.png`

## Docker 缓存体检

- 初始 `docker system df`：Build Cache `39.54GB`，reclaimable `25.24GB`，root 可用 `252GB`。
- `docker builder prune --force --filter until=24h` 未释放空间。
- `docker buildx prune --force --max-used-space 20GB` 第一次释放约 `4.796GB`。
- 最终部署后再次检查，Build Cache 回升到 `41.49GB`；再次执行 `docker buildx prune --force --max-used-space 20GB` 释放约 `6.416GB`。
- 最终状态：Build Cache `35.07GB`，private/reclaimable `20.77GB`，root 可用 `256GB`。
- 未执行 volume prune，未清理本项目数据卷。

## 结论

通过。Cards Files tab 已升级为 UA 风格文件树，folder 展开、文件双击导航和 Code Viewer 打开均通过真实浏览器验证。
