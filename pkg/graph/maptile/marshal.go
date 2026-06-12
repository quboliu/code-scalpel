package maptile

import "google.golang.org/protobuf/proto"

// Marshal 是 map tile 体系唯一合法的序列化入口：proto map 字段（如
// MapManifest.Grids）在默认 Marshal 下顺序随机，会破坏「同一布局版本字节级
// 确定」的承诺（瓦片落盘去重、调试 diff、未来内容寻址都依赖它）。
func Marshal(m proto.Message) ([]byte, error) {
	return proto.MarshalOptions{Deterministic: true}.Marshal(m)
}
