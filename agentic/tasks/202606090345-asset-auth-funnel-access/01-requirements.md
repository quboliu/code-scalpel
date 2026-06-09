# 01 需求分析 — 资产鉴权谓词收口进 access 深模块

任务 ID：202606090345-asset-auth-funnel-access
级别：P（涉及鉴权语义；虽为等价重构，但错一处即权限洞）

## 背景

这是「深水大块 B（ADR 0013 数据模型统一）」的第一切片（使能切片）。
基线勘探（task 上游 Explore）+ 一手复核确认：`pkg/api/access` 包（`CanRead` / `CanMutate` / `VisibleClause`，task 202606090211 落地）目前采用率 < 5%，只有 `project` 与 `diagramparadigm` 两个 service 走它。

属主 + 可见性的鉴权谓词被**手抄散落在 30+ 处**：

- 单对象读守卫 `project.OwnerID != userID && project.Visibility != Public`：artifact / space / job(×2) / graph / generation / files 共 7 处。
- 列表谓词 `owner_id = ? OR visibility = ?`：observability(×10) + doccreation(×多) + diagramparadigm + doccollection + composerctx + agent + skill 共 20+ 处。

同一条鉴权规则散抄多份 = 安全 bug 的温床（漏改一处 = 越权读），也是 ADR 0013 数据模型统一的拦路石：词表/可见性模型只要还散抄，就无法「改一处生效」。

## 目标

把散落的属主/可见性鉴权谓词**全部 funnel 进 `pkg/api/access` 深模块**，使 access 成为唯一的、可审计的、可单测的鉴权关卡。

## 非目标

- 不改变任何鉴权语义（本切片是**纯等价重构**，谓词产出的 SQL / 布尔判定必须逐处对等）。
- 不在本切片收敛可见性词表（system/private/public 三档 → 二元）——那是后续 slice 2。
- 不碰 Document 两级 owner 拆分——后续 slice 3。
- 不碰 publish 指针 / fork-reference 对称——后续 slice 4/5。
- Space 的 `project_id AND (visibility=project OR owner)`（项目内共享语义）形状不同，本切片不强套通用谓词，单独评估。

## 用户故事

- 作为平台维护者，我希望「谁能读/改某资产」的规则只活在一个地方，改一次处处生效，审计时只看一个包。
- 作为安全负责人，我希望新增 asset 消费端时，开发者复用 `access.CanRead` 而非再抄一遍 `OwnerID != userID && ...`，杜绝漏判越权。

## 输入输出

- 输入：现有各 service 手抄的鉴权谓词。
- 输出：各 service 改调 `access.CanRead` / `access.VisibleClause`；access 包按需补齐覆盖现用模式的能力；单测覆盖等价性。

## 影响范围

pkg/api/{artifact,space,job,graph,generation,files,observability,doccollection,doccreation,diagramparadigm}、pkg/composerctx、pkg/agent。纯后端。

## 约束

- 等价优先：每处替换后，鉴权布尔/SQL 谓词必须与替换前完全一致（不多放行、不少放行）。
- 真实 deployed endpoint 症状级验证：owner 读自有 / 非 owner 读私有被拒 / 任何人读公开放行。

## 风险

- 谓词等价性写错 → 越权读或误拒。缓解：逐处人工核对 + 单测 + 真实 endpoint 三态验证。
- VisibleClause 的参数展开（[]any）易踩坑（历史已踩过一次）。缓解：沿用 `clause, args := ...; Where(clause, args...)` 写法。

## 验收

- `go build ./...` + 相关包 `go test` 通过。
- 真实栈三态验证通过（见 04）。
- access 包导入者从 2 个 service 扩展到全部 Project/template/skill 消费端。
