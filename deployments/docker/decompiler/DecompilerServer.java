import com.sun.net.httpserver.HttpExchange;
import com.sun.net.httpserver.HttpServer;

import java.io.IOException;
import java.io.OutputStream;
import java.net.InetSocketAddress;
import java.net.URI;
import java.net.http.HttpClient;
import java.net.http.HttpRequest;
import java.net.http.HttpResponse;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.time.Duration;
import java.util.List;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;

public final class DecompilerServer {
    private static final int PORT = 8090;
    private static final int MAX_CLASS_BYTES = 20 * 1024 * 1024;
    private static final Duration CFR_TIMEOUT = Duration.ofSeconds(20);
    private static final Path CFR_JAR = Path.of("/app/cfr.jar");

    public static void main(String[] args) throws IOException {
        HttpServer server = HttpServer.create(new InetSocketAddress(PORT), 0);
        server.createContext("/health", DecompilerServer::handleHealth);
        server.createContext("/decompile", DecompilerServer::handleDecompile);
        server.setExecutor(Executors.newFixedThreadPool(4));
        server.start();
    }

    private static void handleHealth(HttpExchange exchange) throws IOException {
        if (!"GET".equals(exchange.getRequestMethod())) {
            write(exchange, 405, "method not allowed");
            return;
        }
        write(exchange, 200, "ok");
    }

    private static void handleDecompile(HttpExchange exchange) throws IOException {
        if (!"POST".equals(exchange.getRequestMethod())) {
            write(exchange, 405, "method not allowed");
            return;
        }

        byte[] classBytes = exchange.getRequestBody().readNBytes(MAX_CLASS_BYTES + 1);
        if (classBytes.length == 0) {
            write(exchange, 400, "empty class body");
            return;
        }
        if (classBytes.length > MAX_CLASS_BYTES) {
            write(exchange, 413, "class body too large");
            return;
        }

        Path tempFile = Files.createTempFile("codescalpel-", ".class");
        try {
            Files.write(tempFile, classBytes);
            String javaSource = decompile(tempFile);
            exchange.getResponseHeaders().set("Content-Type", "text/plain; charset=utf-8");
            write(exchange, 200, javaSource);
        } catch (Exception err) {
            write(exchange, 500, err.getMessage() == null ? "decompile failed" : err.getMessage());
        } finally {
            Files.deleteIfExists(tempFile);
        }
    }

    private static String decompile(Path classFile) throws IOException, InterruptedException {
        Path outputFile = Files.createTempFile("codescalpel-cfr-", ".txt");
        try {
            ProcessBuilder builder = new ProcessBuilder(List.of(
                    "java",
                    "-jar",
                    CFR_JAR.toString(),
                    classFile.toString(),
                    "--silent",
                    "true"
            ));
            builder.redirectErrorStream(true);
            builder.redirectOutput(outputFile.toFile());

            Process process = builder.start();
            boolean completed = process.waitFor(CFR_TIMEOUT.toMillis(), TimeUnit.MILLISECONDS);
            if (!completed) {
                process.destroyForcibly();
                throw new IOException("CFR timed out");
            }

            String output = Files.readString(outputFile, StandardCharsets.UTF_8);
            if (process.exitValue() != 0) {
                throw new IOException(output.isBlank() ? "CFR failed" : output.trim());
            }
            if (output.isBlank()) {
                throw new IOException("CFR returned empty output");
            }
            return output;
        } finally {
            Files.deleteIfExists(outputFile);
        }
    }

    private static void write(HttpExchange exchange, int status, String body) throws IOException {
        byte[] bytes = body.getBytes(StandardCharsets.UTF_8);
        exchange.sendResponseHeaders(status, bytes.length);
        try (OutputStream os = exchange.getResponseBody()) {
            os.write(bytes);
        }
    }
}

final class DecompilerHealthcheck {
    public static void main(String[] args) throws Exception {
        HttpClient client = HttpClient.newBuilder()
                .connectTimeout(Duration.ofSeconds(2))
                .build();
        HttpRequest request = HttpRequest.newBuilder()
                .uri(URI.create("http://127.0.0.1:8090/health"))
                .timeout(Duration.ofSeconds(2))
                .GET()
                .build();
        HttpResponse<Void> response = client.send(request, HttpResponse.BodyHandlers.discarding());
        if (response.statusCode() != 200) {
            System.exit(1);
        }
    }
}
