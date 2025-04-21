func (a MyInt) fuck(
	level1, level2 LogLevel, // 自定义类型
	timestamp *time.Time, // 指针类型（带包名）
	tags1, tags2 []string, // 切片类型
	repeat int, // 基本类型
	formatter Formatter, // 接口类型
	messages ...string, // 可变参数
) (
	int, // 函数返回值
	int, // 函数返回值
	string, // 函数返回值
	float64, // 函数返回值
	error, // 函数返回值
	bool, // 函数返回值
	bool,
) {
}