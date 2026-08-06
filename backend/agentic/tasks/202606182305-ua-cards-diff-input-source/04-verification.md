# 验证记录

## 自动化测试

- `npm run test -- ua-cards-diff-overlay.test.ts ua-cards-diff-source-toggle.test.tsx`
  - 通过。
  - 2 个测试文件，8 个用例全部通过。
- `npx tsc --noEmit`
  - 通过。
- `npm run lint`
  - 通过。
  - 输出为仓库既有 warning，本任务未引入 lint error。
- `npm run build`
  - 通过。

## 部署验证

- 执行 `scripts/deploy-frontend-cached.sh`。
- 前端镜像 `code-scalpel:latest` 构建成功。
- 容器 `codescalpel-frontend` 已重建并启动。

## 症状级验证

目标页面：

```text
http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards
```

真实浏览器验证结果：

- 输入前：
  - `ua-cards-diff-source-button` 存在。
  - `ua-cards-diff-summary` 不存在。
  - Diff 开关为 disabled。
- 通过差异来源面板输入 `pkg/agent/tool.go` 并应用后：
  - 差异摘要出现。
  - 变更节点：10。
  - 受影响节点：41。
  - 相关关系：89。
  - 未映射文件：0。
  - Diff 开关可用。
  - localStorage 写入 `["pkg/agent/tool.go"]`。
  - URL 保持 `?view=cards`，旧 `diffFiles` / `changedFiles` 参数不会残留覆盖输入。
- 点击 Diff 开关后：
  - 图例显示 `已变化 (10)` 和 `受影响 (41)`。
- 点击清空后：
  - 差异摘要消失。
  - Diff 开关重新 disabled。
  - localStorage 对应键被移除。
- console error：0。

截图证据：

```text
/tmp/ua-cards-diff-source-applied.png
```
