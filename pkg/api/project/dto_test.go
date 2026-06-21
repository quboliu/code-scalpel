package project

import (
	"testing"

	"github.com/gin-gonic/gin/binding"
)

// TestCreateProjectRequestLanguageValidation 断言项目创建（POST /projects）的 language
// oneof 校验：language 为 omitempty，空值与六语言 + typescript 均接受，javascript / 其它
// 非法值被拒绝。使 TypeScript 项目能带正确 language 标签创建，成为一等公民。
func TestCreateProjectRequestLanguageValidation(t *testing.T) {
	base := func(lang string) CreateProjectRequest {
		return CreateProjectRequest{
			Name:       "demo",
			Visibility: "private",
			SourceType: "zip_upload",
			Language:   lang,
		}
	}

	accepted := []string{"", "go", "java", "python", "c", "cpp", "rust", "typescript"}
	for _, lang := range accepted {
		req := base(lang)
		if err := binding.Validator.ValidateStruct(&req); err != nil {
			t.Errorf("language %q 应被接受，却返回错误: %v", lang, err)
		}
	}

	rejected := []string{"javascript", "ruby"}
	for _, lang := range rejected {
		req := base(lang)
		if err := binding.Validator.ValidateStruct(&req); err == nil {
			t.Errorf("language %q 应被拒绝，校验却通过", lang)
		}
	}
}
