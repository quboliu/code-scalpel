package javajdt

import (
	"fmt"
	"regexp"
	"sort"
	"strconv"
	"strings"
	"unicode"

	irv1 "github.com/quboliu/code-scalpel/backend/proto/ir/v1"
)

var reLambdaArrow = regexp.MustCompile(`->`)

func parseCaptures(source []byte, _ *irv1.Node, nodes []*irv1.Node) []*irv1.Edge {
	src := string(source)
	matches := reLambdaArrow.FindAllStringIndex(src, -1)
	if len(matches) == 0 {
		return nil
	}

	fieldsByOwner := indexFieldsByOwner(nodes)
	seen := map[string]bool{}
	var edges []*irv1.Edge
	for _, match := range matches {
		line := lineForByteOffset(src, match[0])
		method := enclosingMethod(nodes, line)
		if method == nil {
			continue
		}
		bodyStart, bodyEnd := lambdaBodySpan(src, match[1])
		if bodyStart < 0 || bodyEnd <= bodyStart {
			continue
		}
		body := src[bodyStart:bodyEnd]
		params := lambdaParams(src, match[0])
		for _, captured := range captureCandidates(method, nodes, fieldsByOwner) {
			if captured == nil || params[captured.Name] || !identifierAppears(body, captured.Name) {
				continue
			}
			key := method.Id + "\x00" + captured.Id
			if seen[key] {
				continue
			}
			seen[key] = true
			edges = append(edges, &irv1.Edge{
				SourceId: method.Id,
				TargetId: captured.Id,
				Type:     irv1.EdgeType_EDGE_TYPE_CAPTURES,
				Properties: map[string]string{
					"provenance": "heuristic_java_lambda_capture",
					"line":       strconv.Itoa(line),
				},
			})
		}
	}
	sort.SliceStable(edges, func(i, j int) bool {
		if edges[i].SourceId == edges[j].SourceId {
			return edges[i].TargetId < edges[j].TargetId
		}
		return edges[i].SourceId < edges[j].SourceId
	})
	return edges
}

func indexFieldsByOwner(nodes []*irv1.Node) map[string][]*irv1.Node {
	out := map[string][]*irv1.Node{}
	for _, node := range nodes {
		if node == nil || node.Type != irv1.NodeType_NODE_TYPE_FIELD {
			continue
		}
		parentID := node.Properties["parent_id"]
		if parentID == "" {
			continue
		}
		out[parentID] = append(out[parentID], node)
	}
	return out
}

func captureCandidates(method *irv1.Node, nodes []*irv1.Node, fieldsByOwner map[string][]*irv1.Node) []*irv1.Node {
	var out []*irv1.Node
	for _, node := range nodes {
		if node == nil {
			continue
		}
		if node.Properties["parent_id"] != method.Id {
			continue
		}
		switch node.Type {
		case irv1.NodeType_NODE_TYPE_PARAMETER, irv1.NodeType_NODE_TYPE_VARIABLE:
			out = append(out, node)
		}
	}
	for _, field := range fieldsByOwner[method.Properties["parent_id"]] {
		out = append(out, field)
	}
	return out
}

func lambdaBodySpan(src string, pos int) (int, int) {
	for pos < len(src) && unicode.IsSpace(rune(src[pos])) {
		pos++
	}
	if pos >= len(src) {
		return -1, -1
	}
	if src[pos] == '{' {
		end := matchingBrace(src, pos)
		if end < 0 {
			return -1, -1
		}
		return pos + 1, end
	}
	end := strings.IndexByte(src[pos:], ';')
	if end < 0 {
		return pos, len(src)
	}
	return pos, pos + end
}

func matchingBrace(src string, open int) int {
	depth := 0
	for i := open; i < len(src); i++ {
		switch src[i] {
		case '{':
			depth++
		case '}':
			depth--
			if depth == 0 {
				return i
			}
		}
	}
	return -1
}

func lambdaParams(src string, arrowStart int) map[string]bool {
	out := map[string]bool{}
	leftEnd := arrowStart
	for leftEnd > 0 && unicode.IsSpace(rune(src[leftEnd-1])) {
		leftEnd--
	}
	if leftEnd == 0 {
		return out
	}
	if src[leftEnd-1] == ')' {
		leftStart := matchingOpenParen(src, leftEnd-1)
		if leftStart < 0 {
			return out
		}
		for _, part := range strings.Split(src[leftStart+1:leftEnd-1], ",") {
			name := lastIdentifier(part)
			if name != "" {
				out[name] = true
			}
		}
		return out
	}
	start := leftEnd - 1
	for start >= 0 && isJavaIdentifierPart(rune(src[start])) {
		start--
	}
	if name := strings.TrimSpace(src[start+1 : leftEnd]); name != "" {
		out[name] = true
	}
	return out
}

func matchingOpenParen(src string, close int) int {
	depth := 0
	for i := close; i >= 0; i-- {
		switch src[i] {
		case ')':
			depth++
		case '(':
			depth--
			if depth == 0 {
				return i
			}
		}
	}
	return -1
}

func lastIdentifier(s string) string {
	fields := regexp.MustCompile(`[A-Za-z_$][\w$]*`).FindAllString(s, -1)
	if len(fields) == 0 {
		return ""
	}
	return fields[len(fields)-1]
}

func identifierAppears(src, name string) bool {
	if name == "" {
		return false
	}
	re := regexp.MustCompile(fmt.Sprintf(`\b%s\b`, regexp.QuoteMeta(name)))
	return re.FindStringIndex(src) != nil
}

func lineForByteOffset(src string, offset int) int {
	if offset < 0 {
		return 1
	}
	if offset > len(src) {
		offset = len(src)
	}
	return 1 + strings.Count(src[:offset], "\n")
}

func isJavaIdentifierPart(r rune) bool {
	return r == '_' || r == '$' || unicode.IsLetter(r) || unicode.IsDigit(r)
}
