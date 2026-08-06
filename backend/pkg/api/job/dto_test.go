package job

import (
	"testing"

	"github.com/gin-gonic/gin/binding"
)

// TestCreateJobRequestLanguageValidation 断言 analyze API（POST /projects/:id/analyze）
// 的 language oneof 校验：
//   - 新增接受 typescript（本任务核心）；
//   - go/java/python/c/cpp/rust 六语言不退化；
//   - javascript 故意不接受（部署侧无 LANGUAGE=javascript worker，避免孤儿 job）；
//   - 其它非法值与空值（required）仍被拒绝。
//
// binding.Validator.ValidateStruct 读取 binding tag，与 ShouldBindJSON 的校验路径一致。
func TestCreateJobRequestLanguageValidation(t *testing.T) {
	accepted := []string{"go", "java", "python", "c", "cpp", "rust", "typescript"}
	for _, lang := range accepted {
		req := CreateJobRequest{Language: lang}
		if err := binding.Validator.ValidateStruct(&req); err != nil {
			t.Errorf("language %q 应被接受，却返回错误: %v", lang, err)
		}
	}

	rejected := []string{"javascript", "ruby", "kotlin", ""}
	for _, lang := range rejected {
		req := CreateJobRequest{Language: lang}
		if err := binding.Validator.ValidateStruct(&req); err == nil {
			t.Errorf("language %q 应被拒绝，校验却通过", lang)
		}
	}
}
