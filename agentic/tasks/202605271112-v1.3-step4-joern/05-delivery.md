# 05-delivery

本任务已完成 Step 4：新增 Joern Scala 转换器 `agentic/tasks/202605270615-w1-joern-benchmark/cpg-to-ir.sc`，使用 Joern 内置 Scala script API 直接读取 CPG，并手写 proto3 二进制编码输出 `codescalpel.ir.v1.AnalysisResult`，没有引入外部 Scala 编译流程，也没有依赖 `joern-export`。同时新增 `cpg-to-ir-test.sh` 作为 tokio fixture 端到端验证入口，负责安装检查、fixture 解压、`rust2cpg` 生成 CPG、运行转换器、用 Go protobuf runtime 解码验证，并在有 `protoc` 时输出 decode 预览。

最终验证已闭环：`./cpg-to-ir-test.sh /tmp/tokio-ir.bin` 成功输出 53409 个节点、58246 条边、6 类边；Go `proto.Unmarshal` 成功，`protoc --decode` 可读。边类型包括 `CONTAINS`、`DEFINES`、`REFERENCES`、`CFG_NEXT`、`CFG_TRUE_BRANCH`、`CFG_FALSE_BRANCH`，满足 brief 要求的“边类型不少于 5 类、节点大于 30000、边大于 50000”。按用户要求，本任务没有执行 git commit，所有改动保留在 working tree。
