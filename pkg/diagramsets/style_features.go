// Package diagramsets owns out-of-band processing for Diagram Sets: queueing,
// heuristic tagging, style feature extraction, embedding, and the background
// runner. Synchronous CRUD lives in pkg/api/diagramset.
package diagramsets

import (
	"regexp"
	"sort"
	"strings"
)

// ExtractStyleFingerprint produces a short, deterministic text fingerprint of
// a diagram's visual style, derived purely from the source DSL by per-engine
// heuristics. The fingerprint feeds an embedding model so that two diagrams
// with similar formatting choices cluster in vector space.
//
// Why pure heuristics rather than LLM:
//   - cheap (no token cost per index)
//   - deterministic (same input ⇒ same vector ⇒ no churn during re-index)
//   - bounded (the LLM tagger can layer on top later if needed)
func ExtractStyleFingerprint(engine, source string) string {
	switch strings.ToLower(strings.TrimSpace(engine)) {
	case "mermaid":
		return mermaidStyleFingerprint(source)
	case "plantuml":
		return plantumlStyleFingerprint(source)
	case "graphviz":
		return graphvizStyleFingerprint(source)
	case "d2":
		return d2StyleFingerprint(source)
	case "markmap":
		return markmapStyleFingerprint(source)
	case "excalidraw":
		return excalidrawStyleFingerprint(source)
	case "drawio":
		return drawioStyleFingerprint(source)
	default:
		return "engine=" + engine
	}
}

var (
	mermaidDirectionRe = regexp.MustCompile(`(?m)^\s*(?:flowchart|graph)\s+(TD|TB|BT|LR|RL)`)
	mermaidClassDefRe  = regexp.MustCompile(`(?m)^\s*classDef\s+`)
	mermaidStyleRe     = regexp.MustCompile(`(?m)^\s*style\s+`)
	mermaidThemeRe     = regexp.MustCompile(`%%\{\s*init\s*:\s*\{[^}]*"theme"\s*:\s*"([^"]+)"`)
)

func mermaidStyleFingerprint(source string) string {
	parts := []string{"engine=mermaid"}
	if m := mermaidDirectionRe.FindStringSubmatch(source); m != nil {
		parts = append(parts, "direction="+m[1])
	}
	if cnt := len(mermaidClassDefRe.FindAllString(source, -1)); cnt > 0 {
		parts = append(parts, kvInt("classDefs", cnt))
	}
	if cnt := len(mermaidStyleRe.FindAllString(source, -1)); cnt > 0 {
		parts = append(parts, kvInt("styles", cnt))
	}
	if m := mermaidThemeRe.FindStringSubmatch(source); m != nil {
		parts = append(parts, "theme="+m[1])
	}
	return strings.Join(parts, "; ")
}

var (
	plantumlStartRe     = regexp.MustCompile(`(?m)^\s*@start(\w+)`)
	plantumlSkinRe      = regexp.MustCompile(`(?m)^\s*skinparam\s+(\w+)`)
	plantumlThemeRe     = regexp.MustCompile(`(?m)^\s*!theme\s+(\S+)`)
	plantumlIncludeRe   = regexp.MustCompile(`(?m)^\s*!include\s+`)
)

func plantumlStyleFingerprint(source string) string {
	parts := []string{"engine=plantuml"}
	if m := plantumlStartRe.FindStringSubmatch(source); m != nil {
		parts = append(parts, "type="+strings.ToLower(m[1]))
	}
	if m := plantumlThemeRe.FindStringSubmatch(source); m != nil {
		parts = append(parts, "theme="+m[1])
	}
	if hits := plantumlSkinRe.FindAllStringSubmatch(source, -1); len(hits) > 0 {
		skins := uniqueLowerStrings(hits, 1)
		if len(skins) > 8 {
			skins = skins[:8]
		}
		parts = append(parts, "skinparams="+strings.Join(skins, ","))
	}
	if cnt := len(plantumlIncludeRe.FindAllString(source, -1)); cnt > 0 {
		parts = append(parts, kvInt("includes", cnt))
	}
	return strings.Join(parts, "; ")
}

var (
	graphvizDirectiveRe = regexp.MustCompile(`(?m)\b(digraph|graph)\b`)
	graphvizRankdirRe   = regexp.MustCompile(`rankdir\s*=\s*([A-Za-z]+)`)
	graphvizShapeRe     = regexp.MustCompile(`shape\s*=\s*([A-Za-z]+)`)
	graphvizFillRe      = regexp.MustCompile(`(?i)\b(fillcolor|color|fontcolor)\s*=\s*[\"#]?([\w]+)`)
)

func graphvizStyleFingerprint(source string) string {
	parts := []string{"engine=graphviz"}
	if m := graphvizDirectiveRe.FindStringSubmatch(source); m != nil {
		parts = append(parts, "type="+m[1])
	}
	if m := graphvizRankdirRe.FindStringSubmatch(source); m != nil {
		parts = append(parts, "rankdir="+m[1])
	}
	if hits := graphvizShapeRe.FindAllStringSubmatch(source, -1); len(hits) > 0 {
		shapes := uniqueLowerStrings(hits, 1)
		if len(shapes) > 6 {
			shapes = shapes[:6]
		}
		parts = append(parts, "shapes="+strings.Join(shapes, ","))
	}
	if cnt := len(graphvizFillRe.FindAllString(source, -1)); cnt > 0 {
		parts = append(parts, kvInt("colorAttrs", cnt))
	}
	return strings.Join(parts, "; ")
}

var (
	d2ShapeRe = regexp.MustCompile(`shape\s*:\s*([A-Za-z_-]+)`)
	d2StyleRe = regexp.MustCompile(`style\s*\.\s*([A-Za-z_-]+)`)
	d2ArrowRe = regexp.MustCompile(`->|--`)
)

func d2StyleFingerprint(source string) string {
	parts := []string{"engine=d2"}
	if hits := d2ShapeRe.FindAllStringSubmatch(source, -1); len(hits) > 0 {
		shapes := uniqueLowerStrings(hits, 1)
		if len(shapes) > 6 {
			shapes = shapes[:6]
		}
		parts = append(parts, "shapes="+strings.Join(shapes, ","))
	}
	if hits := d2StyleRe.FindAllStringSubmatch(source, -1); len(hits) > 0 {
		props := uniqueLowerStrings(hits, 1)
		if len(props) > 6 {
			props = props[:6]
		}
		parts = append(parts, "styleProps="+strings.Join(props, ","))
	}
	if cnt := len(d2ArrowRe.FindAllString(source, -1)); cnt > 0 {
		parts = append(parts, kvInt("connections", cnt))
	}
	return strings.Join(parts, "; ")
}

var (
	// markmap 源码是 Markdown：标题层级与列表项构成思维导图的树。
	markmapHeadingRe = regexp.MustCompile(`(?m)^(#{1,6})\s+\S`)
	markmapBulletRe  = regexp.MustCompile(`(?m)^\s*[-*+]\s+\S`)
	markmapOrderedRe = regexp.MustCompile(`(?m)^\s*\d+\.\s+\S`)
)

// markmapStyleFingerprint derives a deterministic style fingerprint from a
// markmap (Markdown) source. The visual "style" of a mind map is essentially
// its structural shape: how deep the heading hierarchy goes and how many list
// items hang off it.
func markmapStyleFingerprint(source string) string {
	parts := []string{"engine=markmap"}
	maxDepth := 0
	for _, m := range markmapHeadingRe.FindAllStringSubmatch(source, -1) {
		if d := len(m[1]); d > maxDepth {
			maxDepth = d
		}
	}
	if maxDepth > 0 {
		parts = append(parts, kvInt("headingDepth", maxDepth))
	}
	bullets := len(markmapBulletRe.FindAllString(source, -1)) +
		len(markmapOrderedRe.FindAllString(source, -1))
	if bullets > 0 {
		parts = append(parts, kvInt("listItems", bullets))
	}
	return strings.Join(parts, "; ")
}

var (
	excalidrawStrokeRe = regexp.MustCompile(`"strokeColor"\s*:\s*"([^"]+)"`)
	excalidrawBgRe     = regexp.MustCompile(`"backgroundColor"\s*:\s*"([^"]+)"`)
	excalidrawRoughRe  = regexp.MustCompile(`"roughness"\s*:\s*(\d+)`)
	excalidrawTypeRe   = regexp.MustCompile(`"type"\s*:\s*"(rectangle|ellipse|diamond|arrow|line|text|freedraw|image|frame)"`)
)

func excalidrawStyleFingerprint(source string) string {
	parts := []string{"engine=excalidraw"}
	if cnt := len(excalidrawTypeRe.FindAllString(source, -1)); cnt > 0 {
		parts = append(parts, kvInt("elements", cnt))
	}
	if strokes := uniqueLowerStrings(excalidrawStrokeRe.FindAllStringSubmatch(source, -1), 1); len(strokes) > 0 {
		if len(strokes) > 4 {
			strokes = strokes[:4]
		}
		parts = append(parts, "strokes="+strings.Join(strokes, ","))
	}
	if bgs := uniqueLowerStrings(excalidrawBgRe.FindAllStringSubmatch(source, -1), 1); len(bgs) > 0 {
		if len(bgs) > 4 {
			bgs = bgs[:4]
		}
		parts = append(parts, "fills="+strings.Join(bgs, ","))
	}
	if hits := excalidrawRoughRe.FindAllStringSubmatch(source, -1); len(hits) > 0 {
		buckets := uniqueLowerStrings(hits, 1)
		parts = append(parts, "roughness="+strings.Join(buckets, ","))
	}
	return strings.Join(parts, "; ")
}

var (
	drawioCellRe  = regexp.MustCompile(`<mxCell\b`)
	drawioStyleRe = regexp.MustCompile(`style="([^"]+)"`)
)

func drawioStyleFingerprint(source string) string {
	parts := []string{"engine=drawio"}
	if cnt := len(drawioCellRe.FindAllString(source, -1)); cnt > 0 {
		parts = append(parts, kvInt("cells", cnt))
	}
	if hits := drawioStyleRe.FindAllStringSubmatch(source, -1); len(hits) > 0 {
		props := map[string]struct{}{}
		for _, h := range hits {
			for _, seg := range strings.Split(h[1], ";") {
				kv := strings.SplitN(seg, "=", 2)
				key := strings.ToLower(strings.TrimSpace(kv[0]))
				if key != "" {
					props[key] = struct{}{}
				}
			}
		}
		keys := make([]string, 0, len(props))
		for k := range props {
			keys = append(keys, k)
		}
		sort.Strings(keys)
		if len(keys) > 8 {
			keys = keys[:8]
		}
		parts = append(parts, "styleProps="+strings.Join(keys, ","))
	}
	return strings.Join(parts, "; ")
}

func uniqueLowerStrings(matches [][]string, captureIdx int) []string {
	seen := map[string]struct{}{}
	out := []string{}
	for _, m := range matches {
		if len(m) <= captureIdx {
			continue
		}
		k := strings.ToLower(strings.TrimSpace(m[captureIdx]))
		if k == "" {
			continue
		}
		if _, ok := seen[k]; ok {
			continue
		}
		seen[k] = struct{}{}
		out = append(out, k)
	}
	sort.Strings(out)
	return out
}

func kvInt(key string, n int) string {
	// repr like "classDefs=3" without strconv dep churn
	digits := []byte{}
	if n == 0 {
		digits = []byte{'0'}
	} else {
		for n > 0 {
			digits = append([]byte{byte('0' + n%10)}, digits...)
			n /= 10
		}
	}
	return key + "=" + string(digits)
}
