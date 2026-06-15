package graph

import (
	"math"
	"testing"
)

func TestRingTopAnchorSticksToTopBoundary(t *testing.T) {
	ring := [][2]float64{
		{0, 0},
		{100, 0},
		{100, 80},
		{0, 80},
	}
	p := ringTopAnchor(ring)
	if math.Abs(p[0]-50) > 0.01 {
		t.Fatalf("x = %v, want centered top anchor", p[0])
	}
	if math.Abs(p[1]) > 0.01 {
		t.Fatalf("y = %v, want top boundary", p[1])
	}
	if d := distPointToRing(p, ring); d > 0.01 {
		t.Fatalf("anchor distance to boundary = %v, want <= 0.01", d)
	}
	if !pointInRing([2]float64{p[0], p[1] + 0.1}, ring) {
		t.Fatal("anchor should let top-anchored chip expand into the ring")
	}
}

func TestRingTopAnchorHandlesCurvedLikeTop(t *testing.T) {
	ring := [][2]float64{
		{0, 40},
		{50, 0},
		{100, 40},
		{100, 100},
		{0, 100},
	}
	p := ringTopAnchor(ring)
	if math.Abs(p[0]-50) > 0.01 {
		t.Fatalf("x = %v, want centered top anchor", p[0])
	}
	if math.Abs(p[1]) > 0.01 {
		t.Fatalf("y = %v, want top boundary on peaked edge", p[1])
	}
	if d := distPointToRing(p, ring); d > 0.01 {
		t.Fatalf("anchor distance to boundary = %v, want <= 0.01", d)
	}
	if !pointInRing([2]float64{p[0], p[1] + 0.1}, ring) {
		t.Fatal("anchor should expand inward below the edge")
	}
}
