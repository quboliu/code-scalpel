package golang

import (
	"fmt"
	"go/types"
	"strings"
)

func functionNodeID(pkgPath, name string) string {
	return fmt.Sprintf("func:%s.%s", pkgPath, name)
}

func methodNodeID(pkgPath, receiver, name string) string {
	return fmt.Sprintf("method:%s.%s.%s", pkgPath, receiver, name)
}

func variableNodeID(pkgPath, name string) string {
	return fmt.Sprintf("var:%s.%s", pkgPath, name)
}

func methodIdentityFromSelection(pkgPath string, sel *types.Selection) (id, receiver, name string) {
	if sel == nil || sel.Obj() == nil {
		return "", "", ""
	}
	receiver = baseTypeName(sel.Recv().String())
	name = sel.Obj().Name()
	return methodNodeID(pkgPath, receiver, name), receiver, name
}

func methodIdentityFromFunc(fn *types.Func) (pkgPath, receiver, name, id string) {
	if fn == nil {
		return "", "", "", ""
	}
	name = fn.Name()
	if sig, ok := fn.Type().(*types.Signature); ok && sig.Recv() != nil {
		pkgPath, receiver = receiverTypeIdentity(sig.Recv().Type())
		if pkgPath == "" && fn.Pkg() != nil {
			pkgPath = fn.Pkg().Path()
		}
		return pkgPath, receiver, name, methodNodeID(pkgPath, receiver, name)
	}
	if fn.Pkg() != nil {
		pkgPath = fn.Pkg().Path()
	}
	return pkgPath, "", name, functionNodeID(pkgPath, name)
}

func receiverTypeIdentity(t types.Type) (pkgPath, receiver string) {
	if ptr, ok := t.(*types.Pointer); ok {
		t = ptr.Elem()
	}
	if named, ok := t.(*types.Named); ok {
		obj := named.Obj()
		if obj == nil {
			return "", baseTypeName(t.String())
		}
		if obj.Pkg() != nil {
			pkgPath = obj.Pkg().Path()
		}
		return pkgPath, obj.Name()
	}
	return "", baseTypeName(t.String())
}

func isPromotedSelection(sel *types.Selection) bool {
	return sel != nil && len(sel.Index()) > 1
}

func promotedFromQualifiedName(fn *types.Func) string {
	pkgPath, receiver, name, _ := methodIdentityFromFunc(fn)
	if receiver == "" {
		return ""
	}
	if strings.TrimSpace(pkgPath) == "" {
		return fmt.Sprintf("%s.%s", receiver, name)
	}
	return fmt.Sprintf("%s.%s.%s", pkgPath, receiver, name)
}

func promotedFromMethodID(fn *types.Func) string {
	_, receiver, _, id := methodIdentityFromFunc(fn)
	if receiver == "" {
		return ""
	}
	return id
}
