package goscalpel

// Capture names for Tree-sitter queries
const (
	// Function & Method Captures
	CaptureFunctionAll  = "function.all"
	CaptureFunctionBody = "function.body"
	CaptureFunctionName = "function.name"
	
	CaptureMethodAll      = "method.all"
	CaptureMethodBody     = "method.body"
	CaptureMethodName     = "method.name"
	CaptureReceiverName   = "receiver.name"
	CaptureReceiverType   = "receiver.type"

	// Parameter & Result Captures
	CaptureParamDecl         = "param.decl"
	CaptureParamName         = "param.name"
	CaptureParamType         = "param.type"
	CaptureParamNameVariadic = "param.name.variadic"
	CaptureParamTypeVariadic = "param.type.variadic"

	CaptureResultDecl = "result.decl"
	CaptureResultName = "result.name"
	CaptureResultType = "result.type"

	// Struct Captures
	CaptureStructTypeIdentifier = "struct.type_identifier"
	CaptureStructFull           = "struct-full"
	CaptureFieldDeclaration     = "field.declaration"
	CaptureFieldIdentifier      = "field.identifier"
	CaptureFieldTypeFull        = "field.type_full"
	CaptureFieldTypeName        = "field.type_name"
	CaptureFieldTypePackageName = "field.type_package_name"

    // Call Expression Captures
    CaptureCallExpression   = "call.expression"
    CaptureCallFunctionName = "call.function_name"
    CaptureCallMethodName   = "call.method_name"
    CaptureCallArguments    = "call.arguments"
    CaptureCallArgument     = "call.argument"
    CaptureCallReceiver     = "call.receiver"
    CaptureCallSelector     = "call.selector"
    CaptureCallFuncLiteral  = "call.func_literal"
)
