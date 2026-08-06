# 05 交付总结与闭环（go/no-go 分析）

## 任务

B 大块（ADR 0013）Slice 3：拟把 Document 两级 owner（created_by + collection.owner）
收口到单一属主权威。

## 关键复核（live DB + real-code）

- documents 中 created_by ≠ collection.owner_id 的行数 = **0**（47 docs）；
  document_collaborators 表空。invariant 由"只有 collection owner 能建 doc"强制维持。
- doccollection 查 `created_by AND collection.owner`、doccreation 查 `collection.owner`、
  publish_service 防守深度查两个——**三处今天产出完全相同结果**，所谓"不一致"是 latent、零功能差异。
- 文档 mutate 走双查，**无 IDOR**（非 owner 改不了，read 走 owner OR collaborator）。
  对比 Slice 2a 的 Skill IDOR：document 鉴权反而更严谨，无安全洞可修。

## go/no-go 结论：**no-go（不做大改）**

"两级 owner"本质是一个**良性、效果一致的去规范化**（created_by = 去规范化 doc 属主，
恒等于 collection.owner），不是 bug。把 8+ 处可用的鉴权代码重写（方案②a 还需给 doc-only
查询加 collection join）只换来语义纯度 + 仅在"未来 collection 所有权转移 / collaborator
创建"才生效的防护——**高风险、低回报**，违背"不为纯语义收益 churn 安全敏感代码"。

候选方案备查（若将来确需）：
- 方案①（Document 加独立 owner_id 列）：与 collection.owner 冗余同步，过度设计，否决。
- 方案②a（collection.owner 唯一权威，created_by 纯溯源）：语义最正、未来 collection
  转移仍对；代价 doc-only 查询加 join。**将来若引入 collection 所有权转移或 collaborator
  创建（使 invariant 可破）时再做，届时是必要的而非整容。**
- 方案②b（created_by 当去规范化 doc 属主）：免 join 但 created_by 名不符 + 转移会 stale。

## 建议

- 现在：**不动**。可选最小硬化 = 加一条 invariant 测试/断言（doc.created_by 必须 ==
  其 collection.owner），把这个去规范化显式锁定，成本极低、零鉴权风险。
- 触发再做：一旦立项"collection 所有权转移"或"collaborator 创建 doc"，invariant 会破，
  那时方案②a 成为必需，按本设计实施。

## 闭环

本任务为分析 + go/no-go，无代码改动（豁免全流程但落盘 01/02/03/05 + commands）。
B 大块资产-属主域的高价值深化（读写鉴权收口 access、IDOR 修复、可见性词表收敛）已在
Slice 1/2 完成；Slice 3 经复核为 no-go。
