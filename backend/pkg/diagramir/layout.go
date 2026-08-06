package diagramir

import (
	"bufio"
	"bytes"
	"context"
	"fmt"
	"strconv"
	"strings"
	"time"

	"github.com/goccy/go-graphviz"
)

const (
	inchToPixel           = 72.0
	layoutTimeout         = 8 * time.Second
	layoutCanvasPadding   = 32.0
	minRenderedNodeWidth  = 48.0
	minRenderedNodeHeight = 32.0
)

// Layout computes deterministic geometry for the IR via in-process Graphviz.
func Layout(ctx context.Context, ir *IR) (LayoutResult, error) {
	if ir == nil {
		return LayoutResult{}, fmt.Errorf("IR is nil")
	}
	dot := BuildDOT(ir)
	cctx, cancel := context.WithTimeout(ctx, layoutTimeout)
	defer cancel()

	g, err := graphviz.New(cctx)
	if err != nil {
		return LayoutResult{}, fmt.Errorf("graphviz init: %w", err)
	}
	defer g.Close()
	g.SetLayout(layoutEngine(ir.Type))

	graph, err := graphviz.ParseBytes([]byte(dot))
	if err != nil {
		return LayoutResult{}, fmt.Errorf("graphviz parse DOT: %w", err)
	}
	defer graph.Close()

	var buf bytes.Buffer
	if err := g.Render(cctx, graph, graphviz.Format("plain"), &buf); err != nil {
		return LayoutResult{}, fmt.Errorf("graphviz render plain: %w", err)
	}
	return parsePlainLayout(buf.String(), ir)
}

func layoutEngine(t Type) graphviz.Layout {
	switch t {
	case TypeMindmap:
		return graphviz.TWOPI
	default:
		return graphviz.DOT
	}
}

func parsePlainLayout(plain string, ir *IR) (LayoutResult, error) {
	out := LayoutResult{
		Nodes: map[string]Rect{},
		Edges: map[string][]Point{},
	}
	graphHeight := 0.0
	edgeOrdinal := edgeOrdinalMap(ir)
	seenPair := map[string]int{}

	scanner := bufio.NewScanner(strings.NewReader(plain))
	for scanner.Scan() {
		line := strings.TrimSpace(scanner.Text())
		if line == "" {
			continue
		}
		fields := strings.Fields(line)
		if len(fields) == 0 {
			continue
		}
		switch fields[0] {
		case "graph":
			if len(fields) >= 4 {
				if h, err := strconv.ParseFloat(fields[3], 64); err == nil {
					graphHeight = h * inchToPixel
				}
			}
		case "node":
			if len(fields) < 6 {
				return LayoutResult{}, fmt.Errorf("parse graphviz plain node line %q: expected at least 6 fields", line)
			}
			x, err := parsePlainFloat(fields[2], line)
			if err != nil {
				return LayoutResult{}, err
			}
			y, err := parsePlainFloat(fields[3], line)
			if err != nil {
				return LayoutResult{}, err
			}
			w, err := parsePlainFloat(fields[4], line)
			if err != nil {
				return LayoutResult{}, err
			}
			h, err := parsePlainFloat(fields[5], line)
			if err != nil {
				return LayoutResult{}, err
			}
			rect := graphvizRectToDrawio(x, y, w, h, graphHeight)
			out.Nodes[fields[1]] = rect
		case "edge":
			if len(fields) < 6 {
				return LayoutResult{}, fmt.Errorf("parse graphviz plain edge line %q: expected at least 6 fields", line)
			}
			n, err := strconv.Atoi(fields[3])
			if err != nil {
				return LayoutResult{}, fmt.Errorf("parse graphviz plain edge point count in %q: %w", line, err)
			}
			if len(fields) < 4+2*n {
				return LayoutResult{}, fmt.Errorf("parse graphviz plain edge line %q: missing spline points", line)
			}
			points := make([]Point, 0, n)
			for i := 0; i < n; i++ {
				x, err := parsePlainFloat(fields[4+2*i], line)
				if err != nil {
					return LayoutResult{}, err
				}
				y, err := parsePlainFloat(fields[5+2*i], line)
				if err != nil {
					return LayoutResult{}, err
				}
				points = append(points, graphvizPointToDrawio(x, y, graphHeight))
			}
			pair := fields[1] + "\x00" + fields[2]
			occ := seenPair[pair]
			seenPair[pair] = occ + 1
			if idx, ok := edgeOrdinal[pair][occ]; ok {
				out.Edges[edgeKey(idx, ir.Edges[idx])] = points
			}
		case "stop":
			continue
		}
	}
	if err := scanner.Err(); err != nil {
		return LayoutResult{}, fmt.Errorf("scan graphviz plain output: %w", err)
	}
	for _, n := range ir.Nodes {
		if _, ok := out.Nodes[n.ID]; !ok {
			return LayoutResult{}, fmt.Errorf("layout missing node %q", n.ID)
		}
	}
	return out, nil
}

func parsePlainFloat(raw, line string) (float64, error) {
	v, err := strconv.ParseFloat(raw, 64)
	if err != nil {
		return 0, fmt.Errorf("parse graphviz plain float %q in %q: %w", raw, line, err)
	}
	return v, nil
}

func graphvizRectToDrawio(cxIn, cyIn, wIn, hIn, graphHeightPx float64) Rect {
	w := maxFloat(wIn*inchToPixel, minRenderedNodeWidth)
	h := maxFloat(hIn*inchToPixel, minRenderedNodeHeight)
	cx := cxIn * inchToPixel
	cy := cyIn * inchToPixel
	y := cy - h/2
	if graphHeightPx > 0 {
		y = graphHeightPx - cy - h/2
	}
	return Rect{
		X: cx - w/2 + layoutCanvasPadding,
		Y: y + layoutCanvasPadding,
		W: w,
		H: h,
	}
}

func graphvizPointToDrawio(xIn, yIn, graphHeightPx float64) Point {
	x := xIn*inchToPixel + layoutCanvasPadding
	y := yIn*inchToPixel + layoutCanvasPadding
	if graphHeightPx > 0 {
		y = graphHeightPx - yIn*inchToPixel + layoutCanvasPadding
	}
	return Point{X: x, Y: y}
}

func edgeOrdinalMap(ir *IR) map[string]map[int]int {
	out := map[string]map[int]int{}
	counts := map[string]int{}
	for i, e := range ir.Edges {
		pair := e.From + "\x00" + e.To
		occ := counts[pair]
		counts[pair] = occ + 1
		if out[pair] == nil {
			out[pair] = map[int]int{}
		}
		out[pair][occ] = i
	}
	return out
}

func edgeKey(i int, e Edge) string {
	return fmt.Sprintf("%s->%s#%d", e.From, e.To, i)
}

func maxFloat(a, b float64) float64 {
	if a > b {
		return a
	}
	return b
}
