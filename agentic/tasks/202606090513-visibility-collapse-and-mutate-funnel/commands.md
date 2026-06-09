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
