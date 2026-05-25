# 04 部署与验证 — Draw excalidraw 渲染修复

## 文档信息

- Task ID: 202605200237-fix-draw-excalidraw-render
- 日期: 2026-05-20

## 编译

```bash
go build ./pkg/agent/tools/drawtools/...   # PASS
docker compose build server frontend       # 均 PASS
```

## 后端验证

重启 server 后复现 `POST /draw-agent/chat`（engine=excalidraw）。新 cheatsheet
生效 —— LLM 现产出骨架格式：

```text
{"type":"ellipse","id":"start","label":{"text":"开始"}}
{"type":"rectangle","id":"input","label":{"text":"输入账号密码"}}
{"type":"diamond","id":"check","label":{"text":"校验"}}
```

文字进 `label.text`、形状带 `id` —— 正是 `convertToExcalidrawElements` 可消费的
骨架格式。即使 LLM 偶发产出旧式内联 `text` / `startBinding`，前端
`toExcalidrawSkeleton` 会兜底容错。

## 前端验证

- `docker compose build frontend` 通过 → 改动代码已部署
- `normalizeElements`：骨架元素走 `convertToExcalidrawElements`（补全 seed/version、
  生成绑定文字与箭头），完整元素走 `restoreElements`；`convertToExcalidrawElements`
  不可用或抛错时回退 `restoreElements`，不会比修复前更差

## 综合验收

| ID | 项 | 状态 |
| --- | --- | --- |
| AC1 | excalidraw 对话生成画布出图 | ⏳ 待用户浏览器症状级确认 |
| AC2 | go build + docker build 通过 | ✅ |
| AC3 | 完整 excalidraw 图加载不回退（走 restoreElements 分支） | ✅（代码路径分流保证） |

## 浏览器症状级验证（待用户）

`http://192.168.67.3:3000/draw` → excalidraw 引擎 → 对话「画一个登录流程」
→ 画布应显示带文字的形状与连接箭头。

按 CLAUDE.md 调试纪律：画布渲染是浏览器内症状，VM 内无法驱动浏览器观测，
故本验证留待用户在宿主机确认；后端骨架格式 + 前端构建已确定性就绪。
