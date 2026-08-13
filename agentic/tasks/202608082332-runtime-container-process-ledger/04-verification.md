# 验证记录：运行时容器、二进制与进程总账

task-id：`202608082332-runtime-container-process-ledger`

## 事实交叉验证

- backend 默认 Compose service：24；启用 `cli` profile 后：25。
- frontend Compose service：2；edge Compose service：1。
- 默认总数：`24 + 2 + 1 = 27`；加 optional CLI 后总定义数：28。
- backend 的 3 个 one-shot init 退出后，默认常驻容器为 `27 - 3 = 24`。
- 文章逐容器表通过脚本统计，恰好 24 行；当前运行的 `codescalpel-*` 容器也是 24 个。
- Dockerfile build target 交叉确认 6 种项目自建 native binary。
- 运行时进程树推导最小常驻基线为 32；两次只读快照为 56 与 57，差异由健康检查短命进程解释。

## 文档门禁

- `verify-articles.js`：14 个文件、5,893 行、311,262 bytes；85 个 local link；186 个 direct source anchor；失败项 0。
- `verify-mermaid.mjs`：55 个既有 Mermaid block 全部解析通过；本轮新图没有增加 Mermaid 副本。
- 六张术语校正版图片均为 1536×1024、8-bit RGB PNG，文件存在且文章引用有效；旧命名版本未再被文章引用。
- 文章容器表恰好 24 行，无 trailing whitespace。

## 术语验证

- 文章不再使用“Gin API”或“API 进程”指代具体运行角色。
- 剩余 5 处 `API` 分别属于 HTTP API、S3 API 或 API 标准，都是接口／协议语义，符合命名规则。
- 正文已明确建立“核心应用服务 → Compose `server` → container `codescalpel-server` → process `/app/server` → HTTP API → Gin + `net/http`”的层次映射。
- 四组进程／线程／goroutine 图恢复为英文原版在上、中文本地化版在下；六张涉及具体角色名的图均已链接到新文件。

## 图像准确性处理

第一张运行时总账通过目视校对。第二张最初两版因 Edge 连线和旧称重复节点可能产生错误理解，均被淘汰且没有复制到文章 assets；最终改用逐行 parent-child／caller→callee 双总账，避免跨行连线歧义。术语迁移后又逐张目视核对六张图片，确认数量、箭头、路径、协议与布局未变，只调整具体角色名称及对应说明文字。

## 变更边界

未修改、构建、部署或重启产品代码与容器；未触碰持久化数据；未占用或更改 `:3000`。本轮未执行 commit 或 push。
