# 04 部署与验证

## 构建

- 本地 `npx tsc --noEmit`：app 源码（非测试）TS 错误 = 0（测试文件的既有错误不进 `next build` 构建图，不致命）。
- `npx next lint`（改动文件）：No ESLint warnings or errors。
- `npm run build`：exit 0（两轮，含 navbar 修正后）。
- `docker build -t csui-frontend-linear:latest --build-arg NEXT_PUBLIC_API_URL=http://localhost:8085`：exit 0（两轮）。

## 部署

```bash
docker rm -f csui-frontend-linear
docker run -d --name csui-frontend-linear --network csui_csui --restart unless-stopped \
  -p 3011:3000 -e PLANTUML_BASE_URL=http://plantuml-server:8080 csui-frontend-linear:latest
```

- 网络用实际名 `csui_csui`（BRIEF 字面 `csui` 是 compose project 名；`plantuml-server` 是该网络有效 alias）。
- 容器状态：`Up`，`0.0.0.0:3011->3000`；`curl /` = 200。
- 后端 `:8085` 返回真实数据（1 个 Go 项目 prometheus，id `1afb052f-4ac8-4a75-b77d-307792a59f6d`）。

## 运行级验证（puppeteer / frontend-verify，禁模拟）

`CS_BASE_URL=:3011` `CS_API_URL=:8085`，真实登录态注入，逐页 networkidle2 + settle 后截图，全程收集 console error。

| 页面 | console error | 截图 |
| --- | --- | --- |
| `/`（landing） | 0 | 01-landing.png |
| `/login` | 0 | 02-login.png |
| `/codesets`（列表） | 0 | 03-codesets-list.png |
| `/codesets/[id]`（详情） | 0 | 04-codeset-detail.png |
| `/codesets/[id]/graph`（图谱） | 0 | 05-graph.png |
| `/codesets/[id]/files` | 0 | 06-files.png |
| `/codesets/[id]/analysis` | 0 | 07-analysis.png |
| `/codesets/[id]/insights` | 0 | 08-insights.png |
| `/market` | 0 | 09-market.png |
| `/skills` | 0 | 10-skills.png |
| `/tasks` | 0 | 11-tasks.png |
| `/workbench` | 0 | 12-workbench.png |
| `/workbench/draw` | 0 | 13-workbench-draw.png |
| 命令面板（Ctrl+K） | 0 | 14-command-palette.png |

**总 CONSOLE_ERRORS = 0。**

## 几何量测（结论靠量不靠看）

- navbar：`{w:1500, h:57, x:0, y:0}` —— 全宽、sticky 顶部（`h-14` + 1px border）。
- 命令面板：`{w:600, h:568, x:450, y:129}` —— `max-w-[600px]` 居中（(1500-600)/2=450）、`pt-[14vh]`（≈129/920）。

## 截图人工核对（多模态读图）

- landing：能力胶囊靛蓝、module 卡 `hf-card`、Problem/Fix 冷调、无 amber；descriptor 冷渐变。
- codesets：靛蓝 active nav pill、⌘K pill、facet 选中靛蓝染、卡片 `rounded-[10px]`、真实 prometheus 卡。
- 命令面板：Navigate/Actions 分组、靛蓝高亮 active、Esc/↑↓/↵ 键帽提示——Linear 标志交互成立。
- codeset detail / insights / analysis：真实数据（jobs 4/5、Packages 365、Functions 46517/2505、Hot Functions/Files），靛蓝 active 子导航 + 克制 stat 卡。
- graph：deck.gl 黑盒正常渲染，冷靛蓝聚类 + 浅色 chrome（图例/工具栏/Cards 切换）继承成功。
- files：VSCode 风 IDE 浅色，靛蓝选中文件 + 底部状态条，真实文件树。
- market / skills：靛蓝图标块、segmented filter（active 黑 pill 属组件级，允许）、真实 28/24 资产。
- tasks：KPI 卡（Stalled=amber 属语义 warning、Failed=红、success=绿），kind 徽章冷调。
- workbench：MY BUCKET 侧栏 + New Draw/Doc/Code 冷色图标块。

## 修正项

- **Cody 吉祥物遮挡首个导航项**：首版把主导航左对齐，撞上 fixed 栖木（`left:210`）。修正为主导航右对齐、左区留空，复验截图确认无遮挡。

## 已知项（非缺陷）

- 品牌橙色 wordmark（login）与绿色虎皮鹦鹉吉祥物为**品牌资产**，按「不丢功能/不改品牌识别」保留，不属设计基调暖色。
- market/skills 的 segmented filter active 用近黑 pill —— 属红线允许的「组件级黑色」。
- analysis/agent 路由的二级 tab 高亮逻辑为既有行为，未改。
