# 04 部署与验证：全站 UI/UX 商业化精修

- **task-id**：202607162219-sitewide-uiux-premium

## 一、行为回归（单测 + 类型 + 质量门）

- `npx tsc --noEmit` 干净（两轮，最后一轮含 inspector 空态补丁）。
- `npx vitest run src/__tests__`：126 文件 638 测试，首轮 2 红——services-i18n 断言「单位是独立文本节点」，设计已改 StatTile 合并文本（如「3.20 请求/秒」），按新契约改子串匹配后全绿（诚实记录：设计变更导致的断言更新，非糊测试）。
- `npm run gate` 全绿，含 **studio ST 冒烟 4/4**（真实栈：A-MM-1 / A-IO-1 / B-IO-1 / C-MM-1）。
- 后端：`go build ./...` + `go vet ./pkg/graph/...` 干净。

### 2026-07-19 提交前复验

- `npm run gate` 再次通过：lint、typecheck、OpenAPI drift、143 个测试文件 / 729 项测试、production build 均为绿；lint 仅输出既有 warning。
- Studio ST smoke 打真实栈最终通过：A-MM-1 首跑未收到 `source.final`，自动重试后通过；其余三项首跑通过。门禁报告为 `1 flaky / 3 passed`，退出码 0。该波动如实保留，不把重试绿描述为首跑全绿。
- 后端 `make gate` 再次通过：覆盖率 47.2%（门槛 45%）。

## 二、部署

- 前端 `docker compose up -d --build frontend` ×2（主体 / doc 搜索框二次修复）。
- 后端 `docker compose up -d --build server` ×2（限流 burst / Neo4j 索引固化）。

## 三、症状级验证（live :8000，真实登录走用户路径）

### 截图对比（before = shots/，after = shots-after/，final = shots-final/，28 页全量重截）

| 病灶 | before | after 实证 |
| --- | --- | --- |
| routines 统计卡「Metric」残渣 ×3 | AssetCard 硬套 | StatTile：Active/Total/Failing + 图标 + tone，无重复 chip |
| services 每卡重复「Service Health」/双 up | AssetCard 硬套 | 状态点 + 名称 + 单枚状态药丸 + footer 链接；入口卡带 `:端口` 徽章 |
| login 灰白主 CTA + 假 demo 文案 + 死链 forgot | `.btn` 幽灵钮 | `.btn-primary` 黑实底；两处残留文案/死链移除（6 locale 同步） |
| account 会话「node/172.18.0.1」 | BFF 吞头 | **当前会话显示「Chrome · Linux · 192.168.0.1」**（UA/XFF 透传坐实）；历史垃圾会话诚实标「API client」；相对时间 + 设备图标 + 骨架 |
| studio/space 空态一行灰字 | 无锚点无 CTA | 图标 + 标题 + 副文案；studio 加「新建文档/Mermaid/白板」CTA（复用 FileTree 同链路）；space 只读态正确无 CTA，横幅改一句话双语 |
| 四列表 sort select + Size 裸滑杆 | 原生外观 | `.cs-select` 统一皮（自定义 chevron/focus 环）；滑杆 accent 细轨 |
| diagram 卡双形态割裂 | hover 才见标题 | 常驻 meta footer，与 placeholder 卡解剖一致 |
| 阅读视图 inline code Notion 粉 | #eb5757 | 声明源头改中性 token，范式补丁退役（globals.css 减层） |
| tack-llm「5m0s」/ models 行话横幅 / memory 竖排按钮 | — | 「5 min」提示 + 双语人话横幅 + 横排动作 |
| hooks/memory 零数据误用「No matching」 | 单分支 | 按「有无筛选」分流，零数据给产品化引导文案 |

### DOM 量测 + console 门禁（shots-final/）

- doc-collections 搜索框宽度：**~40px（只显「Fi」）→ 254px**（`flex-1(basis 0)` 在窄列只缩不换行的根因修复：basis-44 + min-w-[10rem]）。
- graph SCHEMA 面板：永驻灰骨架 → **5 枚标签芯片（Method 266/File 64/Class 45/Package 8/Interface 3）+ 3 关系芯片即时渲染**；error/空态分支补齐（i18n ×6 locale）。
- **console error 全站 0**：28 页审计 0 报错；监控页族 8 连跳（tack→tools→tasks→all→agent→routines→services→all）**429 归零**（修前 2 → 修后 0）。

### 429 与 SCHEMA 两条根因链（证据）

1. **429**：后端 `observability_overview` 限流桶 0.2 rps + burst 6 被 5s 轮询单页打满 + `tack-obs` 重复 queryKey + 429 还重试。四连修：轮询统一 15s、queryKey 收敛、全局 429 不重试、burst 6→12（两次整页加载余量，稳态 0.2 rps 防滥用不变）。
2. **SCHEMA 慢**：probe 实测端点 **5193ms**（274 实体小图）；Neo4j 339 万 Entity 全库扫——复合索引 `(project_id, id)` 服务不了单属性等值。live 建 `FOR (n:Entity) ON (n.project_id)` 后复测 **104ms（50 倍）**，索引固化进 `EnsureIndexes`（IF NOT EXISTS 幂等；回滚 = DROP INDEX idx_entity_project；Neo4j 在线建索引不锁写）。

## 四、结论

P1/P2 病灶全部落地并部署，行为零回归，console 零红字。插曲诚实记录：① doc 搜索框首版修复（外层 flex-1）不够——真根因是 flex-basis 0 不触发换行，二修才根治；② market「标题一蓝一黑」经侦察证伪为截图瞬间 hover 态，撤项；③ probe 首轮 404 是我猜错路由，以 api client 源码为准后复测。
