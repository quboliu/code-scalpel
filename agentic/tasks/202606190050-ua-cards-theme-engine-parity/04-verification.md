# 验证记录

## 自动化验证

- `npm run test -- ua-cards-theme-engine.test.ts`
  - 通过，1 个测试文件、3 个测试通过。
  - 覆盖 UA 原生变量、accent 派生变量、`--ua-*` 别名、light 主题派生、短 hex 解析。
- `npm run test -- ua-cards-dashboard-shell.test.tsx`
  - 通过，1 个测试文件、2 个测试通过。
  - 覆盖 shell slot、`data-theme`、`--color-root`、`--glass-bg`、`--ua-root`。
- `npm run lint`
  - 通过；仅有既有 warning。
- `npm run build`
  - 通过，Next.js 生产构建成功。
- `npx tsc --noEmit`
  - 首次与 `npm run build` 并行执行时失败，原因为 `.next/types/**/*.ts` include 指向的 Next 生成文件在 build 刷新期间短暂缺失。
  - build 完成后重跑通过。

## 部署验证

- `scripts/deploy-frontend-cached.sh`
  - 成功。
  - 复用已存在的 `code-scalpel-deps:286086dcce9c6d69`，没有重新 `npm ci`。
  - `codescalpel-frontend` 已重建并启动在 3000。

## 症状级验证

- 使用 `frontend-verify` 打真实 3000 页面：
  - 页面：`/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
  - 检查 Cards root inline style：
    - `--color-root: #0a0a0a`
    - `--ua-root: #0a0a0a`
    - `--glass-bg: rgba(20, 20, 20, 0.8)`
    - `--glow-accent-strong: rgba(212, 165, 116, 0.4)`
    - `--color-edge: rgba(212, 165, 116, 0.3)`
    - `--kbd-bg: rgba(212, 165, 116, 0.1)`
    - `--font-heading: var(--font-serif)`
    - `--color-node-file: #4a7c9b`
  - 打开主题菜单成功，preset 数量为 6，accent 数量为 8。
  - Console error：0。
  - 截图：`/tmp/ua-cards-theme-engine-parity.png`。

## 结论

本切片已通过目标测试、lint、生产构建、重跑类型检查、部署和真实浏览器验证。Cards 主题系统已补齐 UA theme engine 变量派生能力，同时保持 scoped 隔离和现有 `--ua-*` 兼容。
