# commands.md

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | Explore subagent | Slice 2 可见性词表消费面基线 | 成功 |
| 2 | Read 3 处 mutate 防御源码 | 复核等价性 | DiagTpl/DocTpl 双重(冗余)；Skill 无 owner 校验 |
| 3 | Read agent/handler UpdateSkillHandler | 查 owner 校验 | 无 owner 校验，疑 IDOR |
| 4 | curl: user2 PUT admin 私有 skill | 坐实 IDOR | **200 + 篡改成功**（IDOR 实锤）|
| 5 | Edit session.go/engine.go/handler.go | 2a：Skill mutate 加 actor + CanMutate | 完成 |
| 6 | Edit diagramparadigm/distill.go | 2a：findMutableTemplate 收口 CanMutate | 完成 |
| 7 | Edit session_skill_governance_test.go | 修签名 + 新增非 owner 拒用例 | 完成 |
| 8 | go build/vet/test | 验证 | 全绿（含新增 IDOR 测试）|
| 9 | docker compose up -d --build server | 部署 | healthy |
| 10 | curl IDOR 复测（user2/owner/system 四态）| live 症状级 | 攻击 403/owner 200/system 403，未篡改 ✓ |
| 11 | 写 migrate_visibility_collapse.go + 注册 main.go | 2b：存量 system→public 迁移 | 完成 |
| 12 | sed 26 文件 *VisibilitySystem→Public | 2b：常量收敛 | build 绿 |
| 13 | Edit models（doc_creation/skill/diagram_template）| 2b：删 System 常量+死档 Project+默认 public | 完成 |
| 14 | Edit 冗余 Public 对（diagramparadigm/market）| 2b：去 sed 冗余 | 完成 |
| 15 | sed 更新 market/governance/recovery 测试 | 2b：测试到新词表 | go test 绿 |
| 16 | 派 subagent 改前端 13 处 visibility==='system'→!owner_id | 2b：前端 swap | tsc 通过，host review diff |
| 17 | docker compose up -d --build server frontend | 部署 2b | healthy |
| 18 | psql 查 visibility='system' 残留 + 平台 skill 形态 | 验证收敛 | 三表 0 残留；29 public+owner空 |
| 19 | curl 收敛后行为三态（读/防御/范式）| live 症状级 | 平台可见 29/29、改平台 403、范式 2/2 ✓ |
