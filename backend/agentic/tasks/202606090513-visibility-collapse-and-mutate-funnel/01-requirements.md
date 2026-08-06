# 01 需求分析 — 可见性词表收敛 + mutate 防御收口（含 Skill IDOR 修复）

任务 ID：202606090513-visibility-collapse-and-mutate-funnel
级别：P（鉴权语义 + 数据模型；且含一个已坐实的越权漏洞修复）

## 背景

深水大块 B（ADR 0013）的 Slice 2。Slice 1 已把**读**鉴权谓词全收口进 `pkg/api/access`。
本切片处理**写/mutate 侧**与**可见性词表**。

复核 mutate 防御时坐实一个真实 IDOR：

- **Skill `UpdateSkill`/`DeleteSkill`（pkg/agent/session.go:268-289）只挡 `visibility==system`，无 owner 校验，方法签名不收 userID**；handler（pkg/api/agent/handler.go:515/575）也不校验 owner。
- **live 证据**：user2（非 owner）`PUT /api/v1/agent/skills/:id` 改 admin 私有 skill → HTTP 200，description 被改为 "HACKED BY USER2"，admin 读回确认篡改。**任意登录用户可改/删他人私有 skill。**

同时，可见性词表四套各表（`{system,private,public}` / `{system,private,project}` / 二元），
与北极星 `{private, public} + owner=NULL=平台` 不一致；"system" 是个 magic 枚举值，
而平台所有权本应由 `owner_id=NULL` 结构化表达。

## 目标

1. **修复 Skill mutate IDOR**：写操作强制 owner-only（system/owner=NULL 不可改）。
2. **mutate 防御收口**：3 处 `visibility==system` 手抄防御统一走 `access.CanMutate`，
   补全 access 模块对**写**侧的覆盖（Slice 1 已覆盖读侧）。
3. **可见性词表收敛**（2b）：`visibility=system` → `public + owner_id=NULL`；废弃 magic
   "system" 值与 DocumentTemplate 死档 "project"；平台资产判定统一为 `owner_id==nil`。

## 非目标

- 不引入团队/项目协作 ACL（owner-only 是本切片默认；协作编辑若需要另立 feature）。
- 不碰 Document 两级 owner（slice 3）、publish 指针（slice 4）、fork/reference（slice 5）。
- 不碰 Project（已二元，且 market 允许 public+owner=NULL，无 system 档）。

## 用户故事

- 作为用户，我的私有 skill / 范式不能被其他用户修改或删除。
- 作为平台维护者，"这是不是平台内置资产"只有一个判据（owner_id 是否为 NULL），
  不再依赖一个易漏的字符串枚举值 "system"。

## 影响范围

pkg/agent（session/engine/handler）、pkg/api/{diagramparadigm,doccreation}、pkg/api/access、
internal/bootstrap/seed_*、internal/models、前端 web/（visibility==='system' 判定 ~8 处）。

## 约束 / 风险

- IDOR 修复是**行为变更**（从越权可改 → owner-only）：须确认无合法的"非 owner 编辑"流程被误伤。
- mutate 防御转 CanMutate 的等价性依赖 `system ⟺ owner=NULL`（baseline 证实 Skill/DiagTpl/DocTpl 成立）。
- 词表收敛是全栈（含前端），须前后端协调；read scope 的 sharedValue 从 System 常量改为 public 等价值。
- 安全敏感，须 live 三态 + IDOR 复测（user2 改 admin 私有 → 必须 403）。

## 验收

- IDOR 关闭：user2 改/删 admin 私有 skill → 403/forbidden（live 复测）。
- owner 仍能改自有；system/平台资产任何人不可改。
- 词表收敛后 system 资产对所有人可读、不可改，前端徽章/禁编辑判定正确。
- build/test/live 全过。
