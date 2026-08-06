# 04 部署与验证 — Draw V3 「我的图集」入口 + 另存为

## 文档信息

- Task ID: `202605180825-draw-diagram-sets-entry`
- 日期: 2026-05-18
- 环境: `drawv3-smoke` docker compose

## 一、构建/编译检查

### tsc 类型检查

```bash
cd web/app && npx tsc --noEmit
```

结果：5 个错误，**全部预存在**（codesets/graph 模块），本任务零新增。

### Next 生产 build

```bash
docker compose -p drawv3-smoke -f deployments/docker-compose.drawv3-smoke.yml build frontend
```

✅ `Image code-scalpel:drawv3 Built`。

## 二、接口冒烟（POST /api/v1/diagrams）

### 第一次冒烟 — 发现 tags 字段格式错

```bash
TOKEN=$(curl -s POST /api/v1/auth/login ...)
curl -X POST /api/v1/diagrams -d '{...,"tags":["smoke","test"]}'
# → 400 {"error":"json: cannot unmarshal string into Go struct field CreateDiagramSetRequest.tags of type diagramset.DiagramTagInput"}
```

**修正**：

- Explore subagent 给的字段信息错误（说 tags 是 `string[]`），实际后端 dto 是 `[]DiagramTagInput{tag, weight}`
- 改 `CreateDiagramSetRequest.tags` 类型为 `{tag: string; weight?: number}[]`
- SaveAsDialog 提交时 `.map(t => ({ tag: t }))` 包装

### 第二次冒烟 — 通过

```bash
curl -X POST /api/v1/diagrams -d '{"name":"saveas-smoke-2","engine":"mermaid","source":"...","tags":[{"tag":"smoke"},{"tag":"test"}]}'
```

返回 201：

```json
{
  "id": "708832bb-d422-4b62-b029-5f39107c2bc1",
  "name": "saveas-smoke-2",
  "engine": "mermaid",
  "source": "flowchart TD\nA-->B",
  "description": "task 2 smoke",
  "source_kind": "user",
  "tags": [
    {"namespace":"user","tag":"smoke","weight":1,"locked":false},
    {"namespace":"user","tag":"test","weight":1,"locked":false}
  ],
  "created_at": "2026-05-18T12:29:19Z"
}
```

`source_kind=user` 服务端强制 ✅、tags 按 `user` namespace 写入 ✅、weight 默认 1 ✅。

## 三、puppeteer 端到端 smoke（新增 `scripts/draw-v3-saveas-smoke.mjs`）

### 跑法

```bash
node scripts/draw-v3-saveas-smoke.mjs
```

### 结果：8 pass · 0 fail · 8 total

| # | 验收项 | 证据 | 状态 |
| --- | --- | --- | --- |
| 1 | 登录成功（demo admin）| localStorage.token 存在 | ✅ |
| 2 | TopToolbar 含「我的图集」按钮 (**C1**) | `a[aria-label="我的图集"]` 找到 | ✅ |
| 3 | 跳转到 `/diagram-sets` (**C2**) | url 检查 `http://localhost:3200/diagram-sets` | ✅ |
| 4 | Export 下拉按钮可见 | 按文字 "导出" 定位到 | ✅ |
| 5 | 下拉含「另存为图集…」选项 (**C3**) | 按文字定位到 | ✅ |
| 6 | SaveAsDialog 弹起 (**C4**) | `#save-as-name` 出现 | ✅ |
| 7 | 提交后 dialog 关闭 (**C5** 间接) | `#save-as-name` 消失 → 接口必 201 | ✅ |
| 8 | 新条目出现在 `/diagram-sets` (**C6**) | body 含 `saveas-puppeteer-{ts}` | ✅ |

### 截图证据（落 `smoke-shots/`）

| # | 文件 | 内容 |
| --- | --- | --- |
| 01 | toolbar.png | TopToolbar 含「我的图集」按钮 |
| 02 | diagram-sets.png | 跳转后的 /diagram-sets 页 |
| 03 | export-dropdown.png | ExportMenu 下拉打开，含「另存为图集…」|
| 04 | saveas-dialog.png | SaveAsDialog 弹起 |
| 05 | saveas-filled.png | 填好 name/description/tags |
| 06 | after-save.png | 提交成功后 dialog 关闭 |
| 07 | list-with-new-item.png | /diagram-sets 列表能看到新条目 |
| results.json | | 8 项 per-case 结果 |

## 四、回归 smoke（V3 原 31 项）

```bash
node scripts/draw-v3-ui-smoke.mjs
```

**结果：31 pass · 0 fail · 31 total** —— 与 V3 任务 + 任务 1 死代码清理后的基线完全一致，**零退化**。

## 五、验收矩阵

| 验收项 | 结果 |
| --- | --- |
| **C1** TopToolbar 「我的图集」按钮 | ✅ |
| **C2** 点击跳转 /diagram-sets | ✅ |
| **C3** ExportMenu 含「另存为图集」 | ✅ |
| **C4** SaveAsDialog 弹起 | ✅ |
| **C5** POST 返回 201 + body | ✅（curl + dialog 关闭）|
| **C6** /diagram-sets 列表出现新条目 | ✅ |
| **C7** tsc 无新增错；smoke 31/31 全绿 | ✅ |
| **C8** 5 份文档 + commit + push | ⏳ 闭环阶段 |
