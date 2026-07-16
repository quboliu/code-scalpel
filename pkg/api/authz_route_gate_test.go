package api

// 授权路由门（task 202607120521-security-stopgap-authz-gate）
//
// 为什么存在：架构评审 0712 亲验坐实 pkg/api/profile 整模块零授权（BOLA/IDOR，P0）。
// 根因不是「有人写错了一行」，而是「注册一条路由却不做授权」这件事在本仓库**没有任何
// 机制会拦下来」。修好 profile 只关掉今天这个洞；下一个新功能面会一字不差地复现它。
//
// 本门就是那个缺失的机制。它把「路由 → handler 函数 → 该函数有没有取得调用者身份」
// 串成静态断言，让「忘了授权」在本地 gate 当场失败。
//
// 门的能力边界（诚实声明，不夸大）：
//   - 断言 C 证明的是「handler 取得了调用者身份」——这是做任何授权的**必要条件**。
//   - 它**不**证明「授权判定写对了」。后者由针对性 IDOR 回归测试证明（见
//     pkg/api/profile/idor_regression_test.go）。
//   - 门负责挡住**整类**遗漏（profile 那一类：压根没想过授权），不负责证明每条路由正确。

import (
	"fmt"
	"go/ast"
	"go/parser"
	"go/token"
	"os"
	"path/filepath"
	"regexp"
	"sort"
	"strings"
	"testing"

	"github.com/gin-gonic/gin"
	"github.com/glebarez/sqlite"
	"gorm.io/gorm"
	gormlogger "gorm.io/gorm/logger"

	"github.com/quboliu/code-scalpel/backend/internal/config"
	neo4jClient "github.com/quboliu/code-scalpel/backend/pkg/graph/neo4j"
)

// manifestPath 是路由授权清单。每条注册路由都必须在此显式分类。
const manifestPath = "testdata/authz_routes.tsv"

// routeFloor 是门的自我保护地板。
//
// 为什么需要：registerAgentRuntime 在 neo4jClient==nil 或无 LLM provider 时**直接
// early-return**——用 nil 依赖构造 router 只能枚举到 268 条路由，而补齐依赖后是 322 条。
// 差掉的 54 条正是 agent/cody/routine，也正是 R2/R5 两个洞的所在地。一个草率搭起来的
// 门会**恰好在它最该护住的地方瞎掉，却依然「通过」**。
//
// 这个地板确保门一旦变瞎就当场失败，而不是静默放行。
// 202607160307 收编：旧图范式 /diagram-paradigms(11) + /diagrams/:id/paradigm*(3) 共 14 条合法删除，333 → 321。
const routeFloor = 321

// 路由分类。
//
// 设计原则：**owner 是安全默认值。任何偏离 owner 的分类都必须书面写明理由。**
// 因为「触及用户数据」是这个平台上绝大多数路由的真相（333 条里 310 条），把它设为
// 默认值意味着「忘了想」会落到最安全的那一档；而放宽到 public / authenticated /
// admin 都是**安全决策**，必须有人签字，不许沉默通过。
const (
	classOwner         = "owner"         // 触及用户作用域数据：必须取得身份（门强制）
	classAuthenticated = "authenticated" // 已登录可达，但不触任何用户作用域数据
	classAdmin         = "admin"         // 特权全局变更：必须取得身份且过 admin 校验（门强制）
	classPublic        = "public"        // 故意匿名开放
	classSystem        = "system"        // health / ready / metrics / 服务间
)

// needsIdentity 报告该分类是否要求 handler 取得调用者身份。
//
// owner：不知道请求者是谁，就不可能判定归属——这是 profile P0 的定义性缺陷。
// admin：不知道请求者是谁，就不可能判定特权。
// authenticated：auth 中间件已挡住匿名者，且不触用户数据（如无状态渲染代理），无需身份。
func needsIdentity(class string) bool {
	return class == classOwner || class == classAdmin
}

type routeKey struct{ method, path string }

type manifestEntry struct {
	class string
	note  string
}

// buildGateEngine 构造一个**全部条件注册分支都点亮**的 gin engine。
// 三个非 nil 依赖缺一不可，否则 agent/cody/routine 的 54 条路由不会注册（见 routeFloor）。
func buildGateEngine(t *testing.T) *gin.Engine {
	t.Helper()
	gin.SetMode(gin.TestMode)

	db, err := gorm.Open(sqlite.Open(":memory:"), &gorm.Config{
		Logger: gormlogger.Default.LogMode(gormlogger.Silent),
	})
	if err != nil {
		t.Fatalf("open in-memory sqlite: %v", err)
	}

	cfg := &config.Config{}
	// 非空即可让 providerRegistry.Len() > 0，从而点亮 agent runtime 的路由注册。
	// 不是真实凭证，也不会发出任何网络请求。
	cfg.Generation.DeepSeekAPIKey = "authz-gate-not-a-real-key"

	r := NewRouter(db, cfg, &neo4jClient.Client{}, nil, nil)
	return r.Setup()
}

func TestAuthzRouteGate(t *testing.T) {
	engine := buildGateEngine(t)
	routes := engine.Routes()

	// —— 门的自我保护：枚举不到足够路由 = 门瞎了，fail-closed。
	if len(routes) < routeFloor {
		t.Fatalf(
			"授权门只枚举到 %d 条路由，低于地板 %d——门可能瞎了。\n"+
				"常见原因：registerAgentRuntime 因 neo4jClient/provider 为空而 early-return，\n"+
				"导致 agent/cody/routine 的路由根本没注册。请检查 buildGateEngine 的依赖构造。\n"+
				"若确系路由被合法删除，请同步下调 routeFloor 并在 commit 说明理由。",
			len(routes), routeFloor,
		)
	}

	manifest, err := loadManifest()
	if err != nil {
		t.Fatalf("读取授权清单失败: %v", err)
	}

	identity := newIdentityIndex(t)

	var (
		unclassified []string
		missingID    []string
		seen         = map[routeKey]bool{}
	)

	for _, rt := range routes {
		key := routeKey{rt.Method, rt.Path}
		seen[key] = true

		entry, ok := manifest[key]
		if !ok {
			// 断言 A（正向）：新路由未分类 → FAIL，并给出可直接粘贴的清单行。
			unclassified = append(unclassified,
				fmt.Sprintf("%s\t%s\t<owner|authenticated|public|system>\t<理由>", rt.Method, rt.Path))
			continue
		}

		// 断言 C：owner / admin 路由的 handler 必须取得调用者身份。
		// 这是做任何授权的必要条件——profile 的 P0 正是「压根没取过身份」。
		if needsIdentity(entry.class) && !identity.handlerGetsIdentity(rt.Handler) {
			missingID = append(missingID,
				fmt.Sprintf("  %s %s\n    handler: %s\n    分类为 %q 却从不调用 middleware.GetUserID——无法做任何授权判定。",
					rt.Method, rt.Path, rt.Handler, entry.class))
		}
	}

	// 断言 A（反向）：清单有、引擎无 → FAIL。
	// 现有 OpenAPI 漂移门是单向的（评审 D1 点名），这个门从第一天就双向。
	var stale []string
	for key := range manifest {
		if !seen[key] {
			stale = append(stale, fmt.Sprintf("%s %s", key.method, key.path))
		}
	}

	if len(unclassified) > 0 {
		sort.Strings(unclassified)
		t.Errorf(
			"\n\n发现 %d 条**未分类**路由。每条新路由都必须显式声明授权分类。\n"+
				"请把下面的行补进 pkg/api/%s（把尖括号占位换成真实值）：\n\n%s\n\n"+
				"分类含义：\n"+
				"  owner         资源作用域，必须做归属判定\n"+
				"  authenticated 任何登录用户皆可，无 per-resource owner\n"+
				"  public        故意匿名开放——理由列必须写清楚为什么可以匿名\n"+
				"  system        health / ready / metrics\n",
			len(unclassified), manifestPath, strings.Join(unclassified, "\n"))
	}

	if len(stale) > 0 {
		sort.Strings(stale)
		t.Errorf(
			"\n\n清单里有 %d 条路由在引擎中**不存在**：\n\n  %s\n\n"+
				"要么路由被删了（请同步删清单行），要么门变瞎了（请检查 buildGateEngine 的依赖）。\n"+
				"两种情况都必须处理——绝不允许清单与实际路由漂移。\n",
			len(stale), strings.Join(stale, "\n  "))
	}

	if len(missingID) > 0 {
		sort.Strings(missingID)
		t.Errorf(
			"\n\n发现 %d 条路由**从不取得调用者身份**（profile P0 同类缺陷）：\n\n%s\n\n"+
				"handler 必须先调用 middleware.GetUserID 拿到 userID，再把它传进 service 做归属判定。\n"+
				"参照 pkg/api/upload/handler.go 的写法：\n"+
				"    userID, ok := middleware.GetUserID(c)\n"+
				"    if !ok { 401 }\n"+
				"    ... h.service.X(ctx, resourceID, userID)\n"+
				"service 层再走 choke point：\n"+
				"    if !authz.Can(authz.User(userID), authz.ActionRead, authz.Owned(row.OwnerID)) { 拒绝 }\n\n"+
				"若该路由确实无需身份（纯匿名公开），请在清单里改判为 public 并写明理由。\n",
			len(missingID), strings.Join(missingID, "\n\n"))
	}
}

// ---------- 清单读写 ----------

func loadManifest() (map[routeKey]manifestEntry, error) {
	raw, err := os.ReadFile(manifestPath)
	if err != nil {
		return nil, err
	}
	out := map[routeKey]manifestEntry{}
	for i, line := range strings.Split(string(raw), "\n") {
		line = strings.TrimRight(line, "\r")
		if strings.TrimSpace(line) == "" || strings.HasPrefix(strings.TrimSpace(line), "#") {
			continue
		}
		cols := strings.Split(line, "\t")
		if len(cols) < 3 {
			return nil, fmt.Errorf("%s:%d 格式错误，需要至少 3 个 TAB 分隔列: %q", manifestPath, i+1, line)
		}
		class := strings.TrimSpace(cols[2])
		switch class {
		case classOwner, classAuthenticated, classAdmin, classPublic, classSystem:
		default:
			return nil, fmt.Errorf("%s:%d 非法分类 %q", manifestPath, i+1, class)
		}
		note := ""
		if len(cols) > 3 {
			note = strings.TrimSpace(cols[3])
		}
		// owner 是安全默认值，无需理由；**任何偏离 owner 的分类都必须签字**。
		// 放宽授权是安全决策，不许沉默通过——这一条挡住「把 owner 悄悄改成
		// authenticated 来绕过身份断言」的作弊路径。
		if class != classOwner && note == "" {
			return nil, fmt.Errorf(
				"%s:%d 分类为 %q 却没写理由。owner 之外的每一个分类都是放宽授权的安全决策，"+
					"必须在第 4 列写明为什么可以这样放宽。", manifestPath, i+1, class)
		}
		out[routeKey{strings.TrimSpace(cols[0]), strings.TrimSpace(cols[1])}] = manifestEntry{class: class, note: note}
	}
	return out, nil
}

// ---------- 断言 C：handler 是否取得调用者身份（AST） ----------

// handlerRe 解析 gin RouteInfo.Handler，例如：
//
//	github.com/.../pkg/api/profile.(*Handler).List-fm       → profile / Handler / List
//	github.com/.../pkg/api/drawchat.(*ConversationsHandler).Get-fm
//	github.com/.../pkg/api.(*Router).healthCheck-fm         → ""(api 根) / Router / healthCheck
var handlerRe = regexp.MustCompile(`pkg/api(?:/([\w]+))?\.\(\*?(\w+)\)\.(\w+)(?:-fm)?$`)

type identityIndex struct {
	// reaches[pkg][funcKey] = 该函数（含同包传递调用）是否触达 middleware.GetUserID
	reaches map[string]map[string]bool
}

// newIdentityIndex 解析 pkg/api/** 下所有非测试源码，对每个包求「哪些函数触达
// GetUserID」的**传递闭包**——因为 handler 常把取身份包在同包 helper 里（如
// hookapi 的 userAndID(c)），只看 handler 本身的直接调用会误报。
func newIdentityIndex(t *testing.T) *identityIndex {
	t.Helper()
	idx := &identityIndex{reaches: map[string]map[string]bool{}}

	dirs := []string{"."} // pkg/api 根（Router 上的 healthCheck 等）
	entries, err := os.ReadDir(".")
	if err != nil {
		t.Fatalf("读取 pkg/api 目录失败: %v", err)
	}
	for _, e := range entries {
		if e.IsDir() && e.Name() != "testdata" {
			dirs = append(dirs, e.Name())
		}
	}

	for _, dir := range dirs {
		pkgName := dir
		if dir == "." {
			pkgName = ""
		}
		idx.reaches[pkgName] = analyzeDirIdentity(t, dir)
	}
	return idx
}

// analyzeDirIdentity 对单个目录求传递闭包。
func analyzeDirIdentity(t *testing.T, dir string) map[string]bool {
	t.Helper()

	fset := token.NewFileSet()
	files, err := filepath.Glob(filepath.Join(dir, "*.go"))
	if err != nil {
		t.Fatalf("glob %s: %v", dir, err)
	}

	direct := map[string]bool{}           // 直接调用 GetUserID
	calls := map[string]map[string]bool{} // funcKey -> 同包被调函数名集合

	for _, f := range files {
		if strings.HasSuffix(f, "_test.go") {
			continue
		}
		file, err := parser.ParseFile(fset, f, nil, 0)
		if err != nil {
			continue // 解析不了的文件跳过；门不因语法噪音而误报
		}
		for _, decl := range file.Decls {
			fn, ok := decl.(*ast.FuncDecl)
			if !ok || fn.Body == nil {
				continue
			}
			key := funcKeyOf(fn)
			if calls[key] == nil {
				calls[key] = map[string]bool{}
			}
			ast.Inspect(fn.Body, func(n ast.Node) bool {
				call, ok := n.(*ast.CallExpr)
				if !ok {
					return true
				}
				switch fun := call.Fun.(type) {
				case *ast.SelectorExpr:
					// middleware.GetUserID(c) / 任何 X.GetUserID(c)
					if fun.Sel.Name == "GetUserID" || fun.Sel.Name == "MustGetUserID" {
						direct[key] = true
					}
					// h.helper(c) —— 同包方法调用，记下方法名
					calls[key][fun.Sel.Name] = true
				case *ast.Ident:
					// userAndID(c) —— 同包裸函数
					calls[key][fun.Name] = true
				}
				return true
			})
		}
	}

	// 传递闭包：函数触达身份 = 直接调用，或调用了某个触达身份的同包函数。
	reaches := map[string]bool{}
	for k, v := range direct {
		reaches[k] = v
	}
	for changed := true; changed; {
		changed = false
		for fn, callees := range calls {
			if reaches[fn] {
				continue
			}
			for callee := range callees {
				// 同包函数名可能以裸名或方法名出现，两种都试。
				if reaches[callee] || reaches["*."+callee] || reachesAnyRecv(reaches, callee) {
					reaches[fn] = true
					changed = true
					break
				}
			}
		}
	}
	return reaches
}

// funcKeyOf 给函数一个稳定键：方法用 "Recv.Name"，裸函数用 "Name"。
func funcKeyOf(fn *ast.FuncDecl) string {
	if fn.Recv == nil || len(fn.Recv.List) == 0 {
		return fn.Name.Name
	}
	return recvTypeName(fn.Recv.List[0].Type) + "." + fn.Name.Name
}

func recvTypeName(e ast.Expr) string {
	switch t := e.(type) {
	case *ast.StarExpr:
		return recvTypeName(t.X)
	case *ast.Ident:
		return t.Name
	}
	return "?"
}

// reachesAnyRecv 处理「调用点只知道方法名、不知道接收者类型」的情况：
// 只要同包里**任一**接收者上的同名方法触达身份，就认为触达。
// 这会略微放宽（可能漏报），但绝不误伤——门宁可漏一个也不能冤枉一个，
// 真正的证明留给 IDOR 回归测试。
func reachesAnyRecv(reaches map[string]bool, method string) bool {
	suffix := "." + method
	for k, v := range reaches {
		if v && strings.HasSuffix(k, suffix) {
			return true
		}
	}
	return false
}

// handlerGetsIdentity 判断某条路由的 handler 是否取得调用者身份。
// 解析不出 handler（闭包 / WrapH 等）时 **fail-closed**：返回 false，逼迫人工在清单里
// 显式改判分类并写明理由，而不是静默放行。
func (idx *identityIndex) handlerGetsIdentity(handler string) bool {
	m := handlerRe.FindStringSubmatch(handler)
	if m == nil {
		return false
	}
	pkg, recv, method := m[1], m[2], m[3]
	reaches, ok := idx.reaches[pkg]
	if !ok {
		return false
	}
	return reaches[recv+"."+method]
}
