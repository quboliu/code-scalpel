# 03 设计：Studio 为正式创作 Interface，Workbench 为 legacy alias

## 方案

1. 新增 `docs/adr/0032-studio-product-language.md`：
   - `Studio` = 正式全局创作工作台，路由 `/studio`。
   - `Space` = codeset-scoped 文件空间；查看/上传/删除/Cody 自足，编辑跳 Studio。
   - `Doc/Draw/Code` = Studio 内类型化创作能力，不再作为 Workbench 产品总称。
   - `Workbench` = 历史路由/历史代码命名；新增端点、DTO、seed、prompt、文档禁止把它作为正式领域名。
2. 修正 `CONTEXT.md`：
   - 删除“Studio 不再使用 / 不保留入口”的目标态误导。
   - 保留“旧 Studio 资产聚合语义作废”的事实。
   - 将 Workbench 草稿改称 Studio 草稿。
3. 修正 `README.md`：
   - 模块表从 Workbench 改成 Studio。
   - Quickstart Draw 体验改为 `/studio`。
4. 修正仍会被后续设计引用的活文档：
   - `docs/design/hf-frontend-rebuild-v1.md` 的 canonical 词表、一级导航与资产模块说明。
   - `docs/access-pages.md` 的 Studio / Workbench route 状态。
   - `docs/hf-design-system.md` 的页面映射。
5. 给旧 ADR 加 superseded / clarified note：
   - ADR 0013 R2 的“旧 Studio 概念作废”限定为旧资产聚合语义，不再表示 `/studio` 退役。
   - ADR 0008 Doc Workbench 说明是历史命名。
   - ADR 0010 Studio 决策补充当前语义。

## 候选方案

| 方案 | 内容 | 结论 |
| --- | --- | --- |
| A | 只改 `CONTEXT.md` | 不足。旧 ADR 仍会误导后续 review。 |
| B | 新增 ADR + 修 `CONTEXT.md`/README/旧 ADR 注记 | 采用。保留历史，又冻结新增面。 |
| C | 立即重命名代码里的 workbench | 不采用。属于 TODO-003/041，风险和范围过大。 |

## Module / Interface

- Module：产品语言文档 module。
- Interface：后续工程任务引用的 canonical 词表。
- Seam：`CONTEXT.md` + ADR 0032。
- 不变量：新后端正式命名不能继续引入 `workbench`。

## 验证

- `rg` 检查 `Studio|Workbench|workbench|/studio|/workbench` 命中。
- 人工判断：历史叙述允许；目标态误导不允许。

## 回滚

文档改动回滚即可，无运行风险。
