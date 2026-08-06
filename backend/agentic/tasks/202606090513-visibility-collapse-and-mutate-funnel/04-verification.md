# 04 部署与验证

## 构建 / 单测

- `go build ./...` 全绿（2a + 2b 各轮）。
- `go vet` 受影响包绿；`gofmt` 改动文件 clean。
- 单测：pkg/agent（新增 TestUpdateSkillRejectsNonOwner）、diagramparadigm、doccreation、
  doccollection、market（更新到新词表）、composerctx、internal/bootstrap、access 全绿。
- 前端 `npx tsc --noEmit` 通过（subagent 执行，host review diff）。

## 部署

- `docker compose -p deployments up -d --build server frontend`：server + frontend 重建，healthy。
- 启动时 MigrateVisibilityCollapse 转存量 + seed 写 public。

## Live 验证（真实 deployed endpoint，非模拟）

### Slice 2a — Skill IDOR 修复（server 重建后）
| 场景 | 期望 | 实际 |
| --- | --- | --- |
| user2 PUT admin 私有 skill | 403 | **403**（修复前 200+篡改）✓ |
| user2 DELETE admin 私有 skill | 403 | 403 ✓ |
| owner 改自有 | 200 | 200 ✓ |
| 任意人改 system/平台 skill | 403 | 403 ✓ |
| admin skill 是否被篡改 | 否 | description=owner-ok（未篡改）✓ |

### Slice 2b — 可见性词表收敛（server+frontend 重建后）
- DB 残留 `visibility='system'`：skills/document_templates/diagram_templates **均 0** ✓。
- 平台 skill 形态：visibility='public' + owner_id IS NULL（29 平台 / 2 用户私有）✓。
- user2 列表见平台 skill：29/29 ✓（read scope 走 public 正确返回平台资产）。
- 任意人改平台 skill（owner=NULL）→ 403 ✓（mutate 防御经 owner==nil 保留，词表变了不影响）。
- user2 见 doc-creation 平台写作范式：2/2 ✓。
- 前端：API 对平台资产 omitempty 省略 owner_id，故前端 `!owner_id` 与原 `visibility==='system'`
  **逐点等价**（数据形态已证 + tsc 通过）；徽章/分组/禁编辑/fork 条件语义不变。

## 结论

- 2a：IDOR 关闭，owner-only 强制；DiagTpl/DocTpl 防御等价收口。access 覆盖读+写两侧。
- 2b：四套可见性词表收敛为二元 {private, public} + owner=NULL=平台，全栈一致；功能行为
  （可读性 / 不可改 / 列表 scope / 前端徽章）经 live + 数据形态验证保留。
