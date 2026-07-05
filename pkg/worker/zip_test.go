package worker

import (
	"archive/zip"
	"bytes"
	"encoding/binary"
	"errors"
	"os"
	"path/filepath"
	"testing"
)

func TestExtractZip(t *testing.T) {
	tests := []struct {
		name        string
		data        func(t *testing.T) []byte
		limits      ZipLimits
		wantErr     bool
		wantErrIs   error
		wantPresent []string
		wantAbsent  []string
	}{
		{
			name: "normal archive extracts",
			data: func(t *testing.T) []byte {
				return makeZip(t, zipTestEntry{name: "ok.txt", body: []byte("ok")})
			},
			limits:      testZipLimits(),
			wantPresent: []string{"ok.txt"},
		},
		{
			name: "file count over limit rejected",
			data: func(t *testing.T) []byte {
				return makeZip(t,
					zipTestEntry{name: "a.txt", body: []byte("a")},
					zipTestEntry{name: "b.txt", body: []byte("b")},
				)
			},
			limits:    ZipLimits{MaxTotalBytes: 100, MaxFiles: 1, MaxFileBytes: 100, MaxRatio: 200},
			wantErr:   true,
			wantErrIs: errZipLimitExceeded,
		},
		{
			name: "declared file size over limit rejected",
			data: func(t *testing.T) []byte {
				data := makeZip(t, zipTestEntry{name: "huge.txt", body: []byte("ok")})
				return patchCentralDirectoryUncompressedSize(t, data, "huge.txt", 11)
			},
			limits:     ZipLimits{MaxTotalBytes: 100, MaxFiles: 10, MaxFileBytes: 10, MaxRatio: 200},
			wantErr:    true,
			wantErrIs:  errZipLimitExceeded,
			wantAbsent: []string{"huge.txt"},
		},
		{
			name: "lying declared size rejected as inconsistent entry",
			data: func(t *testing.T) []byte {
				data := makeZip(t, zipTestEntry{
					name:   "liar.txt",
					body:   bytes.Repeat([]byte("x"), 32),
					method: zip.Deflate,
				})
				return patchCentralDirectoryUncompressedSize(t, data, "liar.txt", 10)
			},
			limits:     ZipLimits{MaxTotalBytes: 100, MaxFiles: 10, MaxFileBytes: 10, MaxRatio: 200},
			wantErr:    true,
			wantErrIs:  errZipEntryInconsistent,
			wantAbsent: []string{"liar.txt"},
		},
		{
			name: "high compression ratio rejected",
			data: func(t *testing.T) []byte {
				return makeZip(t, zipTestEntry{
					name:   "bomb.txt",
					body:   bytes.Repeat([]byte("x"), 11*1024*1024),
					method: zip.Deflate,
				})
			},
			limits:     ZipLimits{MaxTotalBytes: 20 * 1024 * 1024, MaxFiles: 10, MaxFileBytes: 20 * 1024 * 1024, MaxRatio: 2},
			wantErr:    true,
			wantErrIs:  errZipLimitExceeded,
			wantAbsent: []string{"bomb.txt"},
		},
		{
			name: "zip slip rejected",
			data: func(t *testing.T) []byte {
				return makeZip(t, zipTestEntry{name: "../evil.txt", body: []byte("evil")})
			},
			limits:     testZipLimits(),
			wantErr:    true,
			wantErrIs:  errZipInvalidPath,
			wantAbsent: []string{"../evil.txt"},
		},
		{
			name: "total uncompressed size over limit removes partial file",
			data: func(t *testing.T) []byte {
				return makeZip(t,
					zipTestEntry{name: "a.txt", body: bytes.Repeat([]byte("a"), 8)},
					zipTestEntry{name: "b.txt", body: bytes.Repeat([]byte("b"), 8)},
				)
			},
			limits:      ZipLimits{MaxTotalBytes: 10, MaxFiles: 10, MaxFileBytes: 20, MaxRatio: 200},
			wantErr:     true,
			wantErrIs:   errZipLimitExceeded,
			wantPresent: []string{"a.txt"},
			wantAbsent:  []string{"b.txt"},
		},
	}

	for _, tt := range tests {
		t.Run(tt.name, func(t *testing.T) {
			tempDir := t.TempDir()
			src := filepath.Join(tempDir, "source.zip")
			dest := filepath.Join(tempDir, "dest")
			if err := os.WriteFile(src, tt.data(t), 0644); err != nil {
				t.Fatalf("write zip fixture: %v", err)
			}

			err := extractZip(src, dest, tt.limits)
			if tt.wantErr {
				if err == nil {
					t.Fatal("extractZip() error = nil, want error")
				}
				if tt.wantErrIs != nil && !errors.Is(err, tt.wantErrIs) {
					t.Fatalf("extractZip() error = %v, want errors.Is(%v)", err, tt.wantErrIs)
				}
			} else if err != nil {
				t.Fatalf("extractZip() error = %v", err)
			}

			for _, name := range tt.wantPresent {
				path := filepath.Join(dest, name)
				if _, err := os.Stat(path); err != nil {
					t.Fatalf("expected extracted file %s: %v", name, err)
				}
			}
			for _, name := range tt.wantAbsent {
				path := filepath.Clean(filepath.Join(dest, name))
				if _, err := os.Stat(path); !errors.Is(err, os.ErrNotExist) {
					t.Fatalf("partial file %s exists after failure", path)
				}
			}
		})
	}
}

type zipTestEntry struct {
	name   string
	body   []byte
	method uint16
}

func testZipLimits() ZipLimits {
	return ZipLimits{
		MaxTotalBytes: 1024,
		MaxFiles:      10,
		MaxFileBytes:  1024,
		MaxRatio:      200,
	}
}

func makeZip(t *testing.T, entries ...zipTestEntry) []byte {
	t.Helper()

	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	for _, entry := range entries {
		header := &zip.FileHeader{
			Name:   entry.name,
			Method: entry.method,
		}
		header.SetMode(0644)
		w, err := zw.CreateHeader(header)
		if err != nil {
			t.Fatalf("create zip entry %s: %v", entry.name, err)
		}
		if _, err := w.Write(entry.body); err != nil {
			t.Fatalf("write zip entry %s: %v", entry.name, err)
		}
	}
	if err := zw.Close(); err != nil {
		t.Fatalf("close zip writer: %v", err)
	}
	return buf.Bytes()
}

func patchCentralDirectoryUncompressedSize(t *testing.T, data []byte, name string, size uint32) []byte {
	t.Helper()

	out := append([]byte(nil), data...)
	signature := []byte{0x50, 0x4b, 0x01, 0x02}
	for offset := 0; offset < len(out); {
		found := bytes.Index(out[offset:], signature)
		if found < 0 {
			break
		}
		offset += found
		if offset+46 > len(out) {
			break
		}

		nameLen := int(binary.LittleEndian.Uint16(out[offset+28 : offset+30]))
		extraLen := int(binary.LittleEndian.Uint16(out[offset+30 : offset+32]))
		commentLen := int(binary.LittleEndian.Uint16(out[offset+32 : offset+34]))
		nameStart := offset + 46
		nameEnd := nameStart + nameLen
		if nameEnd > len(out) {
			break
		}

		if string(out[nameStart:nameEnd]) == name {
			binary.LittleEndian.PutUint32(out[offset+24:offset+28], size)
			return out
		}

		offset = nameEnd + extraLen + commentLen
	}

	t.Fatalf("central directory entry %q not found", name)
	return nil
}

// TestCheckDeclaredZipEntryZip64Overflow 回归：Zip64 病态头声明值溢出 int64 时
// 必须直接拒绝，不得因转负数静默跳过声明预筛（opus 安全二审 C2）。
func TestCheckDeclaredZipEntryZip64Overflow(t *testing.T) {
	f := &zip.File{FileHeader: zip.FileHeader{
		Name:               "overflow.bin",
		UncompressedSize64: ^uint64(0),
		CompressedSize64:   1,
	}}
	err := checkDeclaredZipEntry(f, testZipLimits())
	if !errors.Is(err, errZipLimitExceeded) {
		t.Fatalf("checkDeclaredZipEntry() error = %v, want errors.Is(errZipLimitExceeded)", err)
	}
}

// TestExtractZipStripsSpecialModeBits 回归：归档条目的 setuid/setgid/sticky
// 位来自攻击者可控输入，写出时必须剥离（opus 安全二审 C3）。
func TestExtractZipStripsSpecialModeBits(t *testing.T) {
	var buf bytes.Buffer
	zw := zip.NewWriter(&buf)
	header := &zip.FileHeader{Name: "suid.bin", Method: zip.Store}
	header.SetMode(0o4755 | 0o2000 | 0o1000)
	w, err := zw.CreateHeader(header)
	if err != nil {
		t.Fatalf("create zip entry: %v", err)
	}
	if _, err := w.Write([]byte("x")); err != nil {
		t.Fatalf("write zip entry: %v", err)
	}
	if err := zw.Close(); err != nil {
		t.Fatalf("close zip writer: %v", err)
	}

	tempDir := t.TempDir()
	src := filepath.Join(tempDir, "source.zip")
	dest := filepath.Join(tempDir, "dest")
	if err := os.WriteFile(src, buf.Bytes(), 0644); err != nil {
		t.Fatalf("write zip fixture: %v", err)
	}
	if err := extractZip(src, dest, testZipLimits()); err != nil {
		t.Fatalf("extractZip() error = %v", err)
	}

	info, err := os.Stat(filepath.Join(dest, "suid.bin"))
	if err != nil {
		t.Fatalf("stat extracted file: %v", err)
	}
	if info.Mode()&(os.ModeSetuid|os.ModeSetgid|os.ModeSticky) != 0 {
		t.Fatalf("extracted mode %v retains special bits", info.Mode())
	}
}
