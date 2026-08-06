package diagramir

import (
	"bytes"
	"encoding/json"
	"fmt"
	"regexp"
	"strings"
)

var idUnsafe = regexp.MustCompile(`[^A-Za-z0-9_-]+`)

// ParseAndValidateIR parses a JSON IR document, normalizes closed enums and ids,
// and returns actionable referential-integrity errors.
func ParseAndValidateIR(data []byte) (*IR, error) {
	data = bytes.TrimSpace(data)
	if len(data) == 0 {
		return nil, fmt.Errorf("IR JSON is empty")
	}
	if data[0] != '{' {
		return nil, fmt.Errorf("IR JSON must be a single object")
	}

	var ir IR
	dec := json.NewDecoder(bytes.NewReader(data))
	if err := dec.Decode(&ir); err != nil {
		return nil, fmt.Errorf("parse IR JSON: %w", err)
	}

	ir.Type = normalizeType(ir.Type)
	ir.Direction = normalizeDirection(ir.Direction)
	if len(ir.Nodes) == 0 {
		return nil, fmt.Errorf("nodes must contain at least one node")
	}

	nodeIDs := make(map[string]string, len(ir.Nodes)*2)
	seenNodes := make(map[string]int, len(ir.Nodes))
	for i := range ir.Nodes {
		n := &ir.Nodes[i]
		rawID := strings.TrimSpace(n.ID)
		if rawID == "" {
			rawID = fmt.Sprintf("n%d", i+1)
		}
		id := sanitizeID(rawID, "n", i+1)
		if first, ok := seenNodes[id]; ok {
			return nil, fmt.Errorf("nodes[%d].id %q normalizes to duplicate id %q already used by nodes[%d]", i, rawID, id, first)
		}
		seenNodes[id] = i
		nodeIDs[rawID] = id
		nodeIDs[id] = id
		n.ID = id
		n.Label = strings.TrimSpace(n.Label)
		if n.Label == "" {
			n.Label = id
		}
		n.Shape = normalizeShape(n.Shape)
		n.Group = strings.TrimSpace(n.Group)
		if n.Group != "" {
			n.Group = sanitizeID(n.Group, "g", i+1)
		}
		n.Style = normalizeStyle(n.Style)
	}

	groupIDs := make(map[string]string, len(ir.Groups)*2)
	seenGroups := make(map[string]int, len(ir.Groups))
	for i := range ir.Groups {
		g := &ir.Groups[i]
		rawID := strings.TrimSpace(g.ID)
		if rawID == "" {
			rawID = fmt.Sprintf("g%d", i+1)
		}
		id := sanitizeID(rawID, "g", i+1)
		if first, ok := seenGroups[id]; ok {
			return nil, fmt.Errorf("groups[%d].id %q normalizes to duplicate id %q already used by groups[%d]", i, rawID, id, first)
		}
		seenGroups[id] = i
		groupIDs[rawID] = id
		groupIDs[id] = id
		g.ID = id
		g.Label = strings.TrimSpace(g.Label)
		if g.Label == "" {
			g.Label = id
		}
		g.Style = normalizeStyle(g.Style)
		for j, member := range g.Members {
			resolved, ok := nodeIDs[strings.TrimSpace(member)]
			if !ok {
				return nil, fmt.Errorf("groups[%d].members[%d] references unknown node id %q", i, j, member)
			}
			g.Members[j] = resolved
		}
		g.Members = dedupeStrings(g.Members)
	}
	for i := range ir.Nodes {
		if resolved, ok := groupIDs[ir.Nodes[i].Group]; ok {
			ir.Nodes[i].Group = resolved
		}
	}

	for i := range ir.Edges {
		e := &ir.Edges[i]
		from, ok := nodeIDs[strings.TrimSpace(e.From)]
		if !ok {
			return nil, fmt.Errorf("edges[%d].from references unknown node id %q", i, e.From)
		}
		to, ok := nodeIDs[strings.TrimSpace(e.To)]
		if !ok {
			return nil, fmt.Errorf("edges[%d].to references unknown node id %q", i, e.To)
		}
		e.From = from
		e.To = to
		e.Label = strings.TrimSpace(e.Label)
		e.Kind = normalizeEdgeKind(e.Kind)
		e.Dir = normalizeEdgeDir(e.Dir)
	}

	return &ir, nil
}

// MarshalIR returns a stable compact JSON representation of a validated IR.
func MarshalIR(ir *IR) (string, error) {
	if ir == nil {
		return "", fmt.Errorf("IR is nil")
	}
	data, err := json.Marshal(ir)
	if err != nil {
		return "", fmt.Errorf("marshal IR: %w", err)
	}
	return string(data), nil
}

func sanitizeID(raw, prefix string, seq int) string {
	id := strings.TrimSpace(raw)
	id = idUnsafe.ReplaceAllString(id, "_")
	id = strings.Trim(id, "_-")
	if id == "" {
		id = fmt.Sprintf("%s%d", prefix, seq)
	}
	if (id[0] < 'A' || id[0] > 'Z') && (id[0] < 'a' || id[0] > 'z') && id[0] != '_' {
		id = prefix + "_" + id
	}
	if id == "0" || id == "1" {
		id = prefix + "_" + id
	}
	return id
}

func normalizeType(v Type) Type {
	switch Type(strings.ToLower(strings.TrimSpace(string(v)))) {
	case TypeFlowchart:
		return TypeFlowchart
	case TypeCallgraph:
		return TypeCallgraph
	case TypeArchitecture:
		return TypeArchitecture
	case TypeER:
		return TypeER
	case TypeClass:
		return TypeClass
	case TypeState:
		return TypeState
	case TypeOrgchart:
		return TypeOrgchart
	case TypeMindmap:
		return TypeMindmap
	case TypeTree:
		return TypeTree
	case TypeGraph:
		return TypeGraph
	default:
		return TypeGraph
	}
}

func normalizeDirection(v Direction) Direction {
	switch Direction(strings.ToUpper(strings.TrimSpace(string(v)))) {
	case DirectionTB:
		return DirectionTB
	case DirectionLR:
		return DirectionLR
	case DirectionBT:
		return DirectionBT
	case DirectionRL:
		return DirectionRL
	default:
		return DirectionTB
	}
}

func normalizeShape(v Shape) Shape {
	switch Shape(strings.ToLower(strings.TrimSpace(string(v)))) {
	case ShapeStart:
		return ShapeStart
	case ShapeEnd:
		return ShapeEnd
	case ShapeProcess:
		return ShapeProcess
	case ShapeDecision:
		return ShapeDecision
	case ShapeData:
		return ShapeData
	case ShapeDB:
		return ShapeDB
	case ShapeActor:
		return ShapeActor
	case ShapeComponent:
		return ShapeComponent
	case ShapeClass:
		return ShapeClass
	case ShapeState:
		return ShapeState
	case ShapeNote:
		return ShapeNote
	default:
		return ShapeProcess
	}
}

func normalizeEdgeKind(v EdgeKind) EdgeKind {
	switch EdgeKind(strings.ToLower(strings.TrimSpace(string(v)))) {
	case EdgeKindArrow:
		return EdgeKindArrow
	case EdgeKindDashed:
		return EdgeKindDashed
	case EdgeKindInherit:
		return EdgeKindInherit
	case EdgeKindCompose:
		return EdgeKindCompose
	case EdgeKindAssoc:
		return EdgeKindAssoc
	case EdgeKindDependency:
		return EdgeKindDependency
	default:
		return EdgeKindArrow
	}
}

func normalizeEdgeDir(v EdgeDir) EdgeDir {
	switch EdgeDir(strings.ToLower(strings.TrimSpace(string(v)))) {
	case EdgeDirForward:
		return EdgeDirForward
	case EdgeDirNone:
		return EdgeDirNone
	case EdgeDirBoth:
		return EdgeDirBoth
	default:
		return EdgeDirForward
	}
}

func normalizeStyle(s Style) Style {
	return Style{
		Fill:   strings.TrimSpace(s.Fill),
		Stroke: strings.TrimSpace(s.Stroke),
	}
}

func dedupeStrings(in []string) []string {
	seen := make(map[string]struct{}, len(in))
	out := in[:0]
	for _, v := range in {
		if v == "" {
			continue
		}
		if _, ok := seen[v]; ok {
			continue
		}
		seen[v] = struct{}{}
		out = append(out, v)
	}
	return out
}
