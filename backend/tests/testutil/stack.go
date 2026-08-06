package testutil

import (
	"os"
	"strconv"
	"strings"
	"testing"
)

// TestStackEnv 是隔离测试栈的显式标记环境变量。
// 它只应由一次性测试栈设置（CI 或 scripts/test-stack.sh）。
// 日常开发 shell 不带它，因此即便 DB_HOST/TEST_DB_HOST 误指开发或生产主栈，
// 集成/e2e 测试也会 fail-closed 拒跑，绝不静默连上真实数据库。
// 对应 03-design.md 全局设计原则 #2（主栈污染主动护栏）。
const TestStackEnv = "CS_TEST_STACK"

// RequireTestStack 是 fail-closed 护栏：集成/e2e 测试入口必须先调用它。
//
// 与历史 helpers 用 t.Skip 不同——未显式标记 CS_TEST_STACK=1 时 **t.Fatal 而非 t.Skip**。
// 原因：被显式启用（如 `-tags=integration` 编译）却连不上依赖，是真实失败，
// 不能 Skip 成"假绿"，否则等于把当前"高层测试写了但从不运行"的假保护制度化。
func RequireTestStack(t *testing.T) {
	t.Helper()
	if strings.TrimSpace(os.Getenv(TestStackEnv)) != "1" {
		t.Fatalf(
			"refusing to run: %s=1 is required and must point at a DISPOSABLE test stack "+
				"(CI or scripts/test-stack.sh), not a development/production database. "+
				"Start the isolated stack first:\n"+
				"  scripts/test-stack.sh up\n"+
				"  eval \"$(scripts/test-stack.sh env)\"\n"+
				"then re-run with -tags=integration.",
			TestStackEnv,
		)
	}
}

// Env 返回环境变量值，去空白；为空时返回 fallback。
func Env(key, fallback string) string {
	if v := strings.TrimSpace(os.Getenv(key)); v != "" {
		return v
	}
	return fallback
}

// EnvInt 返回整数环境变量；缺失或非法时返回 fallback。
func EnvInt(key string, fallback int) int {
	v := strings.TrimSpace(os.Getenv(key))
	if v == "" {
		return fallback
	}
	n, err := strconv.Atoi(v)
	if err != nil {
		return fallback
	}
	return n
}
