# 04 验证记录

## 1. 静态验证

- 命令: `node --check scripts/verify-ua-cards-parity.cjs`
- 结果: 通过。

## 2. 桌面 profile 回归

- 命令: `scripts/verify-ua-cards-parity.cjs`
- 目标: `http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- Viewport: `1500x920`
- Profile: `desktop`
- 结果: 通过。
- 关键结果:
  - 桌面 canvas、view switch、快捷键、Files、Knowledge、Learn、Filter 全部通过。
  - Knowledge nodes: 2148。
  - console errors: 0。
- 输出文件: `/tmp/ua-cards-desktop-after-mobile-smoke.json`。

## 3. 移动 profile 验证

- 命令: `CS_VIEWPORT=390x844 scripts/verify-ua-cards-parity.cjs`
- 目标: `http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards`
- Viewport: `390x844`
- Profile: `mobile`
- 结果: 通过。
- 关键结果:
  - `mobile shell and canvas appear`: 通过，main `390x733`，bottom nav `390x58`。
  - `mobile tabs and search operate`: 通过，搜索输入保留 `go`，Files/Info pane 几何有效。
  - `mobile drawer tools operate`: 通过，抽屉与 controls 几何有效，Path Finder 可打开并关闭。
  - `mobile knowledge mode selects node`: 通过，Knowledge nodes 2148，选中节点 1。
  - console errors: 0。
- 输出文件: `/tmp/ua-cards-mobile-live-smoke.json`。

## 4. 截图验证

- 命令: `CS_VIEWPORT=390x844 .agents/skills/frontend-verify/verify.cjs shot ...`
- 结果: 通过，console errors 0。
- 截图: `/tmp/ua-cards-mobile-live.png`。

## 5. 结论

本任务验证通过。同一 live smoke 脚本现在可覆盖桌面与移动端 Cards UA 交互 profile。
