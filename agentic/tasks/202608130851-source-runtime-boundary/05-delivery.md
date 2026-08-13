# 交付说明

task-id：`202608130851-source-runtime-boundary`

用户澄清后，Code Scalpel 的 37 个 seed 测试仓库已保留在 BUILD，不进入 Aranya 备份。它们
明确归类为只读测试 fixture，而不是权威开发源码；Code Scalpel 的开发源码仍只在 Aranya。

数据通过同文件系统原子移动恢复到 BUILD，未产生副本或链接。Compose、ops、验收脚本和路径
硬门均直接引用 BUILD，相关负向测试通过。Code Scalpel 容器保持为 0；CodeJym 五个容器也已
停止，未删除 volume、BUILD 数据或镜像。
