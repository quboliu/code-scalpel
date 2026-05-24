# 部署与验证：基于 Plate 的文档集重构

## 文档信息

- Task ID: `202604112000-doc-collection-plate-refactor`
- 日期: 2026-04-12
- 版本范围: P0 最小闭环（CRUD + 自动保存 + 级联删除）

---

## 一、编译与类型检查

| 检查项 | 命令 | 结果 |
|--------|------|------|
| Go 编译 | `go build ./...` | ✅ 通过（无输出 = 成功） |
| 前端类型 | `cd web/app && npx tsc --noEmit` | ✅ 通过（无输出 = 成功） |
| 后端镜像重建 | `cd deployments && docker compose build server` | ✅ 通过 |
| 服务重启 | `docker compose up -d server` | ✅ 容器 running，AutoMigrate 正常 |

AutoMigrate 自动建表 `document_collections`、`documents`，无 schema 冲突。

---

## 二、API 全流程自测

针对已部署的 `codescalpel-server`（端口 8080）使用 `admin@codescalpel.local` 登录后逐条执行：

| # | 场景 | 方法 + 路径 | 预期 | 实测 |
|---|------|-------------|------|------|
| 1 | 登录获取 token | `POST /auth/login` | 200 + token | ✅ |
| 2 | 创建文档集 | `POST /document-collections` `{name, icon, description}` | 201 + 自动生成 slug | ✅ `slug=api` |
| 3 | 列出文档集 | `GET /document-collections` | 200 + total=1 | ✅ |
| 4 | 获取单个文档集 | `GET /document-collections/:id` | 200 | ✅ |
| 5 | 更新文档集 | `PATCH /document-collections/:id` `{description}` | 200 + 字段已变更 | ✅ |
| 6 | 创建文档（含 Plate JSON content） | `POST /document-collections/:id/documents` | 201 + content 回显 | ✅ |
| 7 | 列出文档 | `GET /document-collections/:id/documents` | 200 + total=1 | ✅ |
| 8 | 获取单个文档 | `GET /documents/:id` | 200 + content 数组 | ✅ |
| 9 | 自动保存（模拟） | `PATCH /documents/:id` `{title, content, markdown}` | 200 + word_count 根据 markdown 计算 | ✅ word_count=8 |
| 10 | 删除文档 | `DELETE /documents/:id` | 204 | ✅ |
| 11 | 删除后查询 | `GET /documents/:id` | 404 | ✅ |
| 12 | 级联删除文档集 | 新建文档 → `DELETE /document-collections/:id` → 查询子文档 | 子文档 404 | ✅ |
| 13 | 无 token 访问 | `GET /document-collections` | 401 | ✅ |

所有用例全部通过，完整的命令脚本和响应体见 `commands.md` 条目 11（API 自测块）。

---

## 三、前端手工验证点（下次 UI 验证时确认）

P0 本轮不含浏览器端端到端测试，但服务端已完成，UI 可立即使用。待确认项：

- [ ] `/doc-collections` 列表页能渲染 API 返回的数据并支持创建/删除
- [ ] `/doc-collections/[id]` 文档列表能跳转到编辑页
- [ ] `/doc-collections/[id]/documents/[docId]` Plate 编辑器正常挂载（`ssr: false`，不再出现前一轮 Tiptap 卡死问题）
- [ ] 修改内容后 1.5s 触发自动保存，右上角显示「已保存」
- [ ] 顶部导航栏出现「文档集 / Doc Collections」入口
- [ ] 点击旧 `/doc-templates/[id]` 中的 markdown 类模板时重定向到 `/doc-collections`

---

## 四、未完成项（延后到后续迭代）

根据 01-requirements.md 及 03-design.md 的分期计划，本轮仅完成 P0。以下保留到后续任务：

- **P1 功能**（延后）：Slash 菜单、浮动工具条、Drag handle、双向链接（Mention `[[` trigger）、嵌套子文档、提取可视化组件移植
- **数据迁移脚本**：把 `templates WHERE kind='document'` 转成 `document_collections + documents` 的 Go 脚本（按用户要求「写好新系统后一键迁移」，待确认时机再实施）
- **旧 DocLink API 的 source_type 扩展**：当前旧 `document_links` 表仍绑 template，新文档没有反链能力

---

## 五、已知限制

1. 前端 `PlateDocEditor` 目前只启用 `BasicElementsPlugin` + `BasicMarksPlugin`，没有自定义 element renderer — 标题/引用/代码块可以正常输入但样式依赖浏览器默认和 Tailwind 基线，比较朴素。后续迭代接入 `plate-ui` 组件或自写 element 组件即可美化。
2. `valueToPlainText` 目前只做平铺文本，不是严格 Markdown。后续接入 `@udecode/plate-markdown` 的序列化器即可产出标准 markdown。
3. Slug 冲突回退目前做最多 99 次 `-N` 尾缀重试（`resolveUniqueSlug`），对普通用户足够，大规模导入场景需要换成随机后缀。
