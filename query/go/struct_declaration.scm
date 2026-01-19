; 后面等整个文件太大了, 要专门写一个程序把它切分, 然后拼装, 来保证增加内容时候的心智负担, 不然这个括号对齐太大了。
(type_declaration
  (type_spec
    name: (type_identifier) @struct.type_identifier
    type:
    (struct_type
      (field_declaration_list
        (
          (
            [
              (comment)*
              (; 切片字段捕获
                (field_declaration ;; Match the actual field declaration
                  name: (
                    (field_identifier) ","?
                  )* @field.identifier
                  type: ( ; ----------------------匹配这种类型: []T--------------------------
                    (slice_type
                      element: (type_identifier) @field.type_name
                    )?
                  ) @field.type_full
                )@field.declaration
                (comment)*
              )
              (; 切片字段捕获
                (field_declaration ;; Match the actual field declaration
                  name: (
                    (field_identifier) ","?
                  )* @field.identifier
                  type: ( ; ----------------------匹配这种类型: [][]*T--------------------------
                    (slice_type
                      element: (slice_type
                        element: (pointer_type
                          (type_identifier) @field.type_name ;; Capture type if it matches this structure
                        )
                      )
                    )?
                  ) @field.type_full
                )@field.declaration
                (comment)*
              )
              (; 切片字段捕获
                (field_declaration ;; Match the actual field declaration
                  name: (
                    (field_identifier) ","?
                  )* @field.identifier
                  type: ( ; ----------------------匹配这种类型: []*types.FieldType 和 []*T--------------------------
                    (slice_type
                      element: (pointer_type
                        (qualified_type
                          package: (package_identifier)? @field.type_package_name
                          name: (type_identifier) @field.type_name ;; Capture type if it matches this structure
                        )
                      )
                    )?
                  ) @field.type_full
                )@field.declaration
                (comment)*
              )
              (; 指针字段捕获
                (field_declaration
                  name: (
                    (field_identifier) ","?
                  )* @field.identifier
                  type: ( ; ----------------------匹配这种类型: *T--------------------------
                    ; --- Optional Type Pattern 2: Pointer to simple type ---
                    (pointer_type
                      (type_identifier)? @field.type_name
                    )?
                  )@field.type_full
                )@field.declaration
                (comment)*
              ) ;
              (; 简单类型字段捕获
                (field_declaration
                  name: (
                    (field_identifier) ","?
                  )* @field.identifier
                  type: ( ; ----------------------匹配这种类型: T--------------------------
                    ; --- Optional Type Pattern 3: Simple type identifier ---
                    (type_identifier)? @field.type_name
                  )@field.type_full
                )@field.declaration
                (comment)*
              ) ;
              (; 限定类型字段捕获
                (field_declaration
                  name: (
                    (field_identifier) ","?
                  )* @field.identifier
                  type: ( ; ----------------------匹配这种类型: package.Type--------------------------
                    ; --- Optional Type Pattern 4: Qualified type (package.Type) ---
                    (qualified_type
                      package: (package_identifier) @field.type_package_name
                      name: (type_identifier) @field.type_name
                    )?
                  )@field.type_full
                )@field.declaration
                (comment)*
              ) ;
              (; 指针限定类型字段捕获
                (field_declaration
                  name: (
                    (field_identifier) ","?
                  )* @field.identifier
                  type: ( ; ----------------------匹配这种类型: *package.Type--------------------------
                    ; --- Optional Type Pattern 5: Pointer to qualified type (*package.Type) ---
                    (pointer_type
                      (qualified_type
                        package: (package_identifier) @field.type_package_name
                        name: (type_identifier) @field.type_name
                      )?
                    )?
                  )@field.type_full           
                )@field.declaration
                (comment)*
              ) ;
            ]*
          )
        )* 
      ) @struct-full
    )
  )
)
