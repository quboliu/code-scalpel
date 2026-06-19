# 04 验证记录

## 1. 静态与单元验证

### 1.1 验证脚本语法

- 命令: `node --check scripts/verify-ua-cards-parity.cjs`
- 结果: 通过。

### 1.2 Focused tests

- 命令: `npm test -- ua-cards-keyboard-shortcuts.test.tsx ua-cards-shortcut-registry.test.tsx ua-cards-dashboard-shell.test.tsx`
- 工作目录: `web/app`
- 结果: 通过，3 个测试文件、9 个用例全部通过。

### 1.3 生产构建

- 命令: `npm run build`
- 工作目录: `web/app`
- 结果: 通过。构建期间仅出现项目既有 lint warning，本次改动无新增构建错误。

## 2. 部署验证

### 2.1 前端部署

- 命令: `scripts/deploy-frontend-cached.sh`
- 结果: 通过。前端镜像使用缓存依赖层重新构建，`codescalpel-frontend` 容器已重建并启动。

### 2.2 服务状态

- 命令: `curl -fsS -o /tmp/code-scalpel-home.html -w '%{http_code}\n' http://localhost:3000`
- 结果: 返回 `200`。
- 命令: `docker ps --format ... | rg 'codescalpel-frontend|codescalpel-server'`
- 结果: `codescalpel-frontend` 监听 3000，`codescalpel-server` healthy 并监听 8080。

## 3. 症状级验证

### 3.1 Cards live smoke

- 命令: `scripts/verify-ua-cards-parity.cjs`
- 目标: `http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- 结果: 通过。
- 关键检查:
  - `keyboard shortcuts operate panels`: 通过。
  - `/` 聚焦搜索框: 通过。
  - `?` 打开并再次关闭帮助层: 通过。
  - `f` 打开筛选面板并可 `Escape` 关闭: 通过。
  - `e` 打开导出菜单并可 `Escape` 关闭: 通过。
  - `p` 打开路径查找弹窗并可 `Escape` 关闭: 通过。
  - console errors: 0。
- 输出文件: `/tmp/ua-cards-keyboard-live-smoke.json`。

### 3.2 截图验证

- 命令: `.agents/skills/frontend-verify/verify.cjs shot ...`
- 结果: 通过，console errors 为 0。
- 截图: `/tmp/ua-cards-keyboard-live.png`。

## 4. 结论

本任务验证通过。Cards 视图已部署到 3000，核心键盘交互进入 live smoke 门禁。
