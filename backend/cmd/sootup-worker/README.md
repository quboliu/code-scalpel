# SootUp worker placeholder

Java fat jar 的源码目前保留在 `agentic/tasks/202605270615-w1-sootup-poc/sootup-poc/`，
Docker build 的 `java-builder` stage 会现场执行 Maven package 并复制
`target/sootup-worker.jar` 到 runtime image。

此目录只作为 Go 仓库内的占位入口，避免把 Java worker 误实现成 Go command。
