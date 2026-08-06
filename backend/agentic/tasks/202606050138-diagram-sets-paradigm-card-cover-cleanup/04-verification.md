# 04 部署与验证

## 构建 / 静态检查

- `npx tsc --noEmit`：exit 0。
- `docker compose build frontend`（含 `next build` 门禁）：Built，exit 0（与 codeset 任务合批一次重建）。
- `docker compose up -d frontend`：重启主栈 frontend。

## 症状级验证（frontend-verify，live `/diagram-sets`「Diagram Paradigms」Tab）

- pointer 点 Diagram Paradigms tab → `activeTab="Diagram Paradigms"`、`hasVersionFooter=true`、`gradientBands=0`。
- 截图 `/tmp/diagram-sets-paradigm-after.png`：卡片「未命名图范式」渲染 —— 左上中性灰图标块 `GitFork` **清晰可见（非白底白图标）**、标题 + private 徽标 + `mermaid` EngineBadge + 「v2 · 2 个版本」页脚；**无彩虹色条**。
- CONSOLE_ERRORS = 0。

## 功能等价

visibility Badge、EngineBadge、版本页脚、hover Fork 按钮均保留；标题行 `pr-14` 让位，Fork 按钮与 Badge 不重叠。
