package goscalpel

type MethodDeclarationInfo_v2 struct {
	FunctionDeclarationInfo
	ReceiverTypeIdentifier string `json:"receiver_type" csv:"receiver_type" yaml:"receiver_type"`                   // 方法所属的类型/结构体名称
	IsPointerReceiver      bool   `json:"is_pointer_receiver" csv:"is_pointer_receiver" yaml:"is_pointer_receiver"` // 是否是指针接收器
}