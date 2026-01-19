; v_13版本基本上可以解决大部分场景了。
(method_declaration
  ; --- Receiver ---
  receiver: (parameter_list
    (parameter_declaration
      name: ((identifier) ","?)* @receiver.name
      type: (_) @receiver.type
    )
  )? @receiver ;只要是method，这个没有理由没有。

  ; --- Method Name ---
  name: (field_identifier) @method.name

  ; --- Parameters ---
    parameters: (
      (parameter_list
        [
          (comment)*
          ( ; ===================匹配 "v T" 这种类型的, 这里的T不再做细致的分析===================
            (parameter_declaration ; 鼓掌, 独立解决了这个匹配问题。
              name: ((identifier) ","?)* @param.name ; Capture ALL name identifiers
              type: (_)                  @param.type  ; Capture the associated type
            )@param.decl
          ","?
          (comment)*
          )
          ( ; ===================匹配 "messages ...string, v ...T 这种类型的" ===================
            (variadic_parameter_declaration
              name: (identifier)?       @param.name.variadic
              type: (_)                 @param.type.variadic
            )@param.decl
            ","?
            (comment)*
          )
        ]*
      )?
    )@params
    

  ; --- Results ---
  result: (
    [
      (comment)*
      ; Case 1: 显式 parameter_list，允许多个参数
      (parameter_list
        [
          (
            (comment)*
            (parameter_declaration ; 鼓掌, 独立解决了这个匹配问题。
              name: ((identifier) ","?)* @result.name ; Capture ALL name identifiers
              ; type: (_)@result.type             ; Capture the associated type
              type: ((_) ","?)* @result.type
            )@result.decl
          ","?
          (comment)*
          )
        ]*
      )

      ; Case 2: 仅匹配不在 parameter_list 下的单个类型
      (type_identifier) @result.type @result.decl

      ; Case 3: 没有parameter_list, *v 这种类型。
      (pointer_type
        (type_identifier) @result.type) @result.decl
      
    ]*
  )? @results ; 在s表达式树中, result这个字段本身确实不一定有。

  ; --- Body (Optional) ---
  body: (block)? @method.body ; Optionally capture the body block

) @method.all ; 到时候字符串相减, method.all - method.body
