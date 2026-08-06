package composerctx

import (
	"fmt"
	"strings"
)

// ReferenceContextProjection is the rendered @ context plus the input
// references that successfully contributed to that rendering.
type ReferenceContextProjection struct {
	Text   string
	Inputs []ProjectedInputReference
}

// ProjectedInputReference points back to a structured composer reference that
// resolved into either a handle or inline block.
type ProjectedInputReference struct {
	Index     int
	Reference Reference
}

type referenceProjectionKey struct {
	kind string
	id   string
}

// RenderReferenceContext renders Result handles and inline blocks in the same
// order as the input references. It is the shared text projection used by agent
// surfaces before adding their own outer prompt markers.
func RenderReferenceContext(result Result, refs []Reference) string {
	return ProjectReferenceContext(result, refs).Text
}

// ProjectReferenceContext renders Result and returns which input references
// were actually projected, so surface adapters can attach their own events.
func ProjectReferenceContext(result Result, refs []Reference) ReferenceContextProjection {
	var b strings.Builder
	handles := groupHandlesByReference(result.Handles)
	blocks := groupBlocksByReference(result.InlineBlocks)
	projected := make([]ProjectedInputReference, 0, len(refs))

	for i, ref := range refs {
		key := referenceProjectionKey{kind: strings.TrimSpace(ref.Kind), id: strings.TrimSpace(ref.ID)}
		if key.kind == "" || key.id == "" {
			continue
		}
		if queue := handles[key]; len(queue) > 0 {
			appendHandleReference(&b, queue[0])
			handles[key] = queue[1:]
			projected = append(projected, ProjectedInputReference{Index: i, Reference: ref})
			continue
		}
		if queue := blocks[key]; len(queue) > 0 {
			appendInlineBlock(&b, queue[0])
			blocks[key] = queue[1:]
			projected = append(projected, ProjectedInputReference{Index: i, Reference: ref})
		}
	}

	for _, handle := range result.Handles {
		if handle.InputID == "" {
			appendHandleReference(&b, handle)
		}
	}
	for _, block := range result.InlineBlocks {
		if block.InputID == "" {
			appendInlineBlock(&b, block)
		}
	}

	return ReferenceContextProjection{
		Text:   strings.TrimSpace(b.String()),
		Inputs: projected,
	}
}

func groupHandlesByReference(handles []HandleReference) map[referenceProjectionKey][]HandleReference {
	out := make(map[referenceProjectionKey][]HandleReference, len(handles))
	for _, handle := range handles {
		key := referenceProjectionKey{kind: handle.Kind, id: firstNonEmpty(handle.InputID, handle.ID)}
		out[key] = append(out[key], handle)
	}
	return out
}

func groupBlocksByReference(blocks []InlineBlock) map[referenceProjectionKey][]InlineBlock {
	out := make(map[referenceProjectionKey][]InlineBlock, len(blocks))
	for _, block := range blocks {
		key := referenceProjectionKey{kind: block.Kind, id: firstNonEmpty(block.InputID, block.ID)}
		out[key] = append(out[key], block)
	}
	return out
}

func firstNonEmpty(values ...string) string {
	for _, value := range values {
		if strings.TrimSpace(value) != "" {
			return strings.TrimSpace(value)
		}
	}
	return ""
}

func appendHandleReference(b *strings.Builder, handle HandleReference) {
	if handle.Name == "project_id" {
		fmt.Fprintf(b, "- [%s] %s（project_id=%s）—— 大资源，未 inline；"+
			"如需其代码内容请用 codeset 检索 / 图谱工具按需查询。\n", handle.Kind, handle.Title, handle.Value)
		return
	}
	fmt.Fprintf(b, "- [%s] %s（%s=%s）—— 大资源，未 inline。\n", handle.Kind, handle.Title, handle.Name, handle.Value)
}

func appendInlineBlock(b *strings.Builder, block InlineBlock) {
	if block.Omitted {
		fmt.Fprintf(b, "- [%s] %s —— （已达本轮引用注入总额上限，正文省略）\n", block.Kind, block.Title)
		return
	}
	body := strings.TrimSpace(block.Body)
	if body == "" {
		fmt.Fprintf(b, "- [%s] %s —— （正文为空）\n", block.Kind, block.Title)
		return
	}
	fmt.Fprintf(b, "\n## [%s] %s\n", block.Kind, block.Title)
	b.WriteString(body)
	if block.Truncated {
		b.WriteString("\n…（正文超长，已截断）")
	}
	b.WriteString("\n")
}
