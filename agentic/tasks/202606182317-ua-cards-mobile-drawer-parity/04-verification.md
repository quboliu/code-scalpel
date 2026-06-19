# 验证记录

## 自动化验证

- `npm run test -- ua-cards-mobile-controls.test.tsx`
  - 通过。
  - 1 个测试文件，1 个用例通过。
- `npx tsc --noEmit`
  - 通过。
- `npm run lint`
  - 通过。
  - 仅有仓库既有 warning，本任务未引入 lint error。
- `npm run build`
  - 通过。

## 部署验证

- 执行 `scripts/deploy-frontend-cached.sh`。
- 前端镜像 `code-scalpel:latest` 构建成功。
- 容器 `codescalpel-frontend` 已重建并启动。

## 移动端症状级验证

目标页面：

```text
http://192.168.67.3:3000/codesets/971fb8c1-fad7-4a8a-b181-33132db7f064/graph?view=cards
```

验证 viewport：

```text
390x844
```

真实浏览器验证结果：

- 移动端顶部菜单按钮可打开 drawer。
- Drawer 面板宽度约 343px，高度 844px。
- Drawer 内容出现 UA 式分区：
  - 阅读模式
  - 视图
  - 差异覆盖
  - 节点类型
  - 层级
  - 工具
- Graph / Info / Files 三个移动 pane 均存在。
- Bottom nav 存在。
- 差异来源按钮可打开 `ua-cards-diff-source-panel`。
- 重新打开 drawer 后点击路径按钮：
  - drawer `aria-hidden` 变为 `true`。
  - Path modal 通过 `ua-cards-path-from` 选择器确认出现。
- console error：0。

截图证据：

```text
/tmp/ua-cards-mobile-drawer-parity.png
```

## 调试记录

首次验证脚本在差异来源弹层仍打开时直接点击路径按钮，点击被弹层遮挡，且用页面文本判断 Path modal 造成误判。随后改为先关闭并重新打开 drawer，再用 `ua-cards-path-from` 作为 Path modal 证据，验证通过。
