go/packages + go/types + go/ssa + go/callgraph 基本就是 Go 生态里最完整的官方静态语义分析链路，但通常还会补几个组件，取决于你要的精度与范围。

常见补充项：

- 语法层能力：go/parser + go/ast + go/token（做 AST/定位/源码还原）
- 调用图精度：golang.org/x/tools/go/pointer（指针分析，提升接口/函数值分派精度）
- 调用图算法选择：golang.org/x/tools/go/callgraph/{static,cha,rta}
- 控制流：golang.org/x/tools/go/cfg
- 分析框架：golang.org/x/tools/go/analysis（统一分析器体系）
