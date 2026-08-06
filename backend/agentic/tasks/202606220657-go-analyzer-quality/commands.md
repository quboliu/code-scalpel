# 命令与工具记录

| 序号 | 命令/工具 | 用途 | 结果 |
| --- | --- | --- | --- |
| 1 | read analyzer.go/collector.go/ir_converter.go | A7 设计：文件路径流 | 绝对路径来自 go/packages，单点相对化 |
| 2 | Edit ir_converter.go + analyzer.go | relativizeNodeFilePaths + 调用 | build OK |
| 3 | 新增 relpath_test.go | 单测 | 全 golang 包测试通过 |
| 4 | rebuild worker + 直插 go job + pg_notify | reseed dogfood（A7 生效）| job 17eb56f2 success（~13min CPU-bound）|
| 5 | cypher：file 属性 + /tmp 泄漏计数 | A7 live 核验 | 全相对、泄漏 0 |
| 6 | Edit mermaid.go nodeLabel | dup-main 标签消歧 | build+test OK |
| 7 | Edit main.go 删 normalizeSandboxSourcePath | 移除 dead 绕过 | build OK |
| 8 | rebuild worker + recreate + profile 重生成 | 部署 A7 消费/dup-main/删绕过 | run succeeded |
| 9 | profile-card API + grep file:line / 标签 | 症状级核验 | file:line 全相对、main→bench-neo4j 消歧 |

> 排查：reseed 轮询 NULL created_at 排序坑（按 id 定位我方 job）。neo4j 密码容器内自取。
