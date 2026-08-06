// d2-renderer: lightweight HTTP service that renders D2 diagrams to SVG.
package main

import (
	"fmt"
	"io"
	"log"
	"net/http"
	"os"
	"os/exec"
)

func main() {
	port := os.Getenv("PORT")
	if port == "" {
		port = "3002"
	}

	http.HandleFunc("/render", handleRender)
	http.HandleFunc("/health", func(w http.ResponseWriter, r *http.Request) {
		if _, err := w.Write([]byte(`{"status":"healthy"}`)); err != nil {
			log.Printf("health response write failed: %v", err)
		}
	})

	log.Printf("d2-renderer listening on :%s", port)
	log.Fatal(http.ListenAndServe(":"+port, nil))
}

func handleRender(w http.ResponseWriter, r *http.Request) {
	if r.Method != http.MethodPost {
		http.Error(w, "POST only", http.StatusMethodNotAllowed)
		return
	}

	body, err := io.ReadAll(r.Body)
	if err != nil {
		http.Error(w, "failed to read body", http.StatusBadRequest)
		return
	}

	// Write source to temp file
	tmpIn, err := os.CreateTemp("", "d2-*.d2")
	if err != nil {
		http.Error(w, "failed to create temp file", http.StatusInternalServerError)
		return
	}
	defer os.Remove(tmpIn.Name())

	if _, err := tmpIn.Write(body); err != nil {
		if closeErr := tmpIn.Close(); closeErr != nil {
			log.Printf("temp file close after write failure: %v", closeErr)
		}
		http.Error(w, "failed to write temp file", http.StatusInternalServerError)
		return
	}
	if err := tmpIn.Close(); err != nil {
		http.Error(w, "failed to close temp file", http.StatusInternalServerError)
		return
	}

	outPath := tmpIn.Name() + ".svg"
	defer os.Remove(outPath)

	// Run d2 CLI
	cmd := exec.Command("d2", "--theme", "0", tmpIn.Name(), outPath)
	output, err := cmd.CombinedOutput()
	if err != nil {
		w.Header().Set("Content-Type", "text/plain")
		w.WriteHeader(http.StatusUnprocessableEntity)
		fmt.Fprintf(w, "d2 render error: %s\n%s", err, output)
		return
	}

	svg, err := os.ReadFile(outPath)
	if err != nil {
		http.Error(w, "failed to read output", http.StatusInternalServerError)
		return
	}

	w.Header().Set("Content-Type", "image/svg+xml")
	if _, err := w.Write(svg); err != nil {
		log.Printf("render response write failed: %v", err)
	}
}
