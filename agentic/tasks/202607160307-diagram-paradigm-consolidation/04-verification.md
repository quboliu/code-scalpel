# 04 部署与验证：旧图范式收编（P 级）

- **task-id**：202607160307-diagram-paradigm-consolidation
- 三阶段：S1 后端 cutover → S2 前端 cutover → 阶段 B 物理删除，每阶段独立 commit + 部署 + 验证。

## 一、S1 后端（commit 已推）

- `make gate` 全绿：go vet / golangci-lint / 三二进制构建 / 全量单测 + 覆盖率棘轮 / **authz 路由门 321 条对账通过**（routeFloor 333→321，14 条旧路由合法删除，按门禁自述指引下调并在 commit 说明）。
- 途中真问题一枚：authz 门地板红是**门在正确工作**（防路由枚举瞎掉），非误报。
- 部署后 server 健康启动、迁移零错误；`GET /api/v1/diagram-paradigms` 直连 **404**（旧 API 已死）。

## 二、S2 前端（commit 5b38db3 已推）

- `npm run check` 708/708 绿。
- **`npm run test:st:smoke` 4/4 绿（37.4s，真实 LLM 打新前后端栈）**——drawchat 注入源切统一范式后，drawio/mermaid 生成、批注修改、增量编辑全通，这是切换零回归的最硬症状级证据。
- frontend-verify 浏览器走查（consolidation/ 截图 ×3，console error 0）：
  - `/diagram-sets`：旧「图范式」Tab 与工具栏按钮消失，✦ 翻转开关在，瀑布流正常；
  - `/market`：26 张资产卡正常渲染，无任何 borrow 文案（通道整链拆除）；
  - `/paradigms/diagram` 统一范式空间无恙。
- pre-push 完整 gate「all checks passed」（干净树上 OpenAPI drift 真检查 + 条件 ST smoke 复跑）。

## 三、阶段 B 物理删除（0136）

- 部署后启动日志：`0136_drop_diagram_paradigm applied (65ms)`。
- psql 实证：`diagram_templates`/`diagram_template_versions` **表不存在（0）**；`diagram_sets` 的 `bound_*` 列 **0 个**；ledger 记录 `0136` 1 行。

## 四、监控观察点核对（对照 01 §四）

| 观察点 | 结果 |
| --- | --- |
| drawchat 生成成功率 | ST smoke 4/4；全量 test:st 结果见 §五 |
| 服务端日志无 diagram_templates 查询错误 | 部署后 10 分钟窗口 server+worker 日志零命中（仅既有 seed 权限 WARN 与 ST 运行期正常重试噪音） |
| /market/assets 正常 | 走查 26 卡渲染、无 500 |
| 前端 console error | 三轮走查全程 0 |

## 五、全量 ST 验收（真实 LLM）

- **45 passed / 2 flaky / 0 failed（5.5m）**。两条 flaky（A-MM-1 mermaid 时序图、B-IO-2 drawio 批注改文字）均重试通过，属真实 LLM 生成固有抖动——A-MM-1 在本任务 smoke 档刚一次性通过，非收编回归。生成/批注/编辑全类型在新统一范式注入路径下零失败。

## 六、插曲诚实记录

1. `&&` 链未取 gate 退出码导致 S1 一次「gate 红仍部署」——事后取证部署二进制与最终绿码一致（期间仅改测试文件），无实际影响；后续命令改为显式回显 `GATE_EXIT`。
2. `gate | tee | tail` 管道吞退出码一次——gate 实际在 drift 步骤拒跑（设计要求干净树），ST smoke 未执行；纠正为手动补跑 smoke + commit 后 pre-push 完整执行。
3. openapi.yaml 删枚举时 sed 错删 `writing_paradigm` 一行，`grep` 复查抓获后就地恢复（写作范式是第三套系统，本批不动）。
