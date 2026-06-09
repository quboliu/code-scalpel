# 03 方案设计

## 决策
新增 `pkg/api/access` 谓词深模块（无 DB 耦合，纯 in-memory + 一个 gorm Where 片段生成）：
- `CanRead(actor, owner *uuid.UUID, shared bool) bool` —— owner ∪ shared。
- `CanMutate(actor, owner *uuid.UUID) bool` —— 仅 owner（nil owner=平台资产永不可由用户改）。
- `VisibleClause(actor, sharedValues ...any) (string, []any)` —— list 的 `owner_id=?` 或 `owner_id=? OR visibility IN ?`；shared 枚举值由调用方按各资产传入（吸收 Public/System 差异）。

各 service 把 shared 标志/枚举值映射进来（adapter 思路，不改底层存储形状）。

## 为何这样切（real-code 驱动）
- 列约定一致 → VisibleClause 干净吸收变体；shared 值参数化 = 不拍平。
- mutate 的 per-asset 额外防御（diagramparadigm System）保留在 service，**不强塞进通用 CanMutate**——诚实保真，不为收敛牺牲安全。
- 探针只取"清晰等价"的迁移，避免边角语义漂移。

## 本片迁移点
- project：GetByID→CanRead；Update/Delete→CanMutate；ListWithQuery→VisibleClause(Public)。
- diagramparadigm：ListParadigms→VisibleClause(System)。（读/改查询内嵌 + System-defense 留原处，记账见 02。）

## 等价论证（谓词代数）
- project 读：`!CanRead = !(owner==a || shared) = owner!=a && !shared` ≡ 旧 `OwnerID!=user && Visibility!=Public`。✅
- project 改：`!CanMutate = owner==nil||*owner!=a`；project.OwnerID 非指针 → ≡ 旧 `OwnerID!=user`。✅
- list：`owner_id=? OR visibility IN (Public)` ≡ 旧 `owner_id=? OR visibility=Public`（IN 单值=等值；OR 交换律）。✅
- diagramparadigm list：同上，shared=System。✅

## 风险/回滚/范围
- P 级（授权）：逐谓词代数等价 + 全量回归 + 单测三变体；strangler 不删任何旧语义。
- 回滚：本片独立 commit，`git revert`。
- 边界：仅读/list（+project mutate）；fork/两级 owner/数据模型大一统不在本片。
