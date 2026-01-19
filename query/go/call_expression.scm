; 函数调用查询
(
  [
    ; 普通函数调用
    (call_expression
      function: (identifier) @call.function_name @call.method_name
      arguments: (argument_list
          ; 捕获所有参数表达式
          ((_) ","?)* @call.argument
      ) @call.arguments
    ) @call.expression

    ; 方法调用 (例如: obj.Method())
    (call_expression
      function: (selector_expression
        operand: (_) @call.receiver
        field: (field_identifier) @call.function_name @call.method_name
      ) @call.selector
      arguments: (argument_list
          ; 捕获所有参数表达式
          ((_) ","?)* @call.argument
      ) @call.arguments
    ) @call.expression

    ; 函数字面量调用 (例如: func(){...}())
    (call_expression
      function: (func_literal) @call.func_literal @call.function_name
      arguments: (argument_list
          ; 捕获所有参数表达式
          ((_) ","?)* @call.argument
      ) @call.arguments
    ) @call.expression
  ]
)
