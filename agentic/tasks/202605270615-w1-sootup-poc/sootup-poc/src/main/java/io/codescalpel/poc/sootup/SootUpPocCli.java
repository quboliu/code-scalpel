package io.codescalpel.poc.sootup;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import sootup.core.graph.StmtGraph;
import sootup.core.inputlocation.AnalysisInputLocation;
import sootup.core.jimple.common.expr.AbstractInvokeExpr;
import sootup.core.jimple.common.stmt.Stmt;
import sootup.core.model.Body;
import sootup.core.model.MethodModifier;
import sootup.core.model.SourceType;
import sootup.core.signatures.MethodSignature;
import sootup.core.types.ClassType;
import sootup.java.bytecode.frontend.inputlocation.ArchiveBasedAnalysisInputLocation;
import sootup.java.core.JavaSootClass;
import sootup.java.core.JavaSootField;
import sootup.java.core.JavaSootMethod;
import sootup.java.core.views.JavaView;

import java.io.IOException;
import java.nio.file.Files;
import java.nio.file.Path;
import java.nio.file.Paths;
import java.util.ArrayList;
import java.util.Comparator;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.concurrent.TimeUnit;
import java.util.stream.Collectors;

public final class SootUpPocCli {
    private SootUpPocCli() {
    }

    public static void main(String[] args) throws Exception {
        if (args.length != 1) {
            System.err.println("Usage: java -jar sootup-poc.jar <classpath-jar>");
            System.exit(2);
        }

        Path input = Paths.get(args[0]).toAbsolutePath().normalize();
        if (!Files.isRegularFile(input)) {
            System.err.println("Input must be a readable JAR file: " + input);
            System.exit(2);
        }

        long started = System.nanoTime();
        GraphEmitter emitter = new GraphEmitter(input);
        AnalysisResult result = emitter.analyze();
        result.stats.elapsed_ms = TimeUnit.NANOSECONDS.toMillis(System.nanoTime() - started);
        Runtime runtime = Runtime.getRuntime();
        result.stats.used_memory_bytes = runtime.totalMemory() - runtime.freeMemory();

        ObjectMapper mapper = new ObjectMapper().enable(SerializationFeature.INDENT_OUTPUT);
        mapper.writeValue(System.out, result);
        System.out.println();
    }

    private static final class GraphEmitter {
        private final Path input;
        private final AnalysisResult result = new AnalysisResult();
        private final Set<String> nodeKeys = new HashSet<>();
        private final Set<String> edgeKeys = new HashSet<>();

        private GraphEmitter(Path input) {
            this.input = input;
        }

        private AnalysisResult analyze() {
            AnalysisInputLocation inputLocation =
                    new ArchiveBasedAnalysisInputLocation(input, SourceType.Application);
            JavaView view = new JavaView(inputLocation);

            List<JavaSootClass> classes = view.getClasses()
                    .sorted(Comparator.comparing(cls -> cls.getType().getFullyQualifiedName()))
                    .collect(Collectors.toList());

            for (JavaSootClass cls : classes) {
                emitClass(cls);
            }

            result.stats.total_nodes = result.nodes.size();
            result.stats.total_edges = result.edges.size();
            result.stats.java21_features = detectJava21Features();
            return result;
        }

        private void emitClass(JavaSootClass cls) {
            String classId = classId(cls.getType());
            String packageId = packageId(cls.getType().getPackageName().getName());
            addNode(packageId, "PACKAGE", emptyToDefault(cls.getType().getPackageName().getName(), "(default)"));
            addNode(classId, classNodeType(cls), cls.getType().getClassName());
            addEdge(packageId, classId, "CONTAINS");

            Optional<? extends ClassType> superclass = cls.getSuperclass();
            if (superclass.isPresent()) {
                ClassType target = superclass.get();
                addNode(classId(target), "CLASS", target.getClassName());
                addEdge(classId, classId(target), "EXTENDS");
            }

            for (ClassType iface : sortClassTypes(cls.getInterfaces())) {
                addNode(classId(iface), "INTERFACE", iface.getClassName());
                addEdge(classId, classId(iface), cls.isInterface() ? "EXTENDS" : "IMPLEMENTS");
            }

            List<JavaSootField> fields = new ArrayList<>(cls.getFields());
            fields.sort(Comparator.comparing(field -> field.getSignature().toString()));
            for (JavaSootField field : fields) {
                String fieldId = "field:" + field.getSignature();
                addNode(fieldId, "FIELD", field.getName());
                addEdge(classId, fieldId, "DEFINES");
            }

            List<JavaSootMethod> methods = new ArrayList<>(cls.getMethods());
            methods.sort(Comparator.comparing(method -> method.getSignature().toString()));
            for (JavaSootMethod method : methods) {
                emitMethod(classId, method);
            }
        }

        private void emitMethod(String classId, JavaSootMethod method) {
            String methodId = methodId(method.getSignature());
            addNode(methodId, "METHOD", method.getName());
            addEdge(classId, methodId, "DEFINES");

            if (!method.hasBody() || method.isAbstract() || method.isNative()) {
                return;
            }

            Body body;
            try {
                body = method.getBody();
            } catch (RuntimeException ex) {
                result.stats.body_errors++;
                result.errors.add(new ErrorRecord(methodId, ex.getClass().getSimpleName(), ex.getMessage()));
                return;
            }

            StmtGraph<?> graph = body.getStmtGraph();
            List<Stmt> stmts = new ArrayList<>(body.getStmts());
            Map<Stmt, String> stmtIds = new HashMap<>();
            for (int i = 0; i < stmts.size(); i++) {
                Stmt stmt = stmts.get(i);
                String stmtId = methodId + ":stmt:" + i;
                stmtIds.put(stmt, stmtId);
                addNode(stmtId, "BASIC_BLOCK", "stmt_" + i);
                addEdge(methodId, stmtId, "CONTAINS");

                if (stmt.isInvokableStmt()) {
                    stmt.asInvokableStmt().getInvokeExpr().ifPresent(invoke -> emitCall(methodId, invoke));
                }
            }

            for (Stmt stmt : stmts) {
                String source = stmtIds.get(stmt);
                if (source == null) {
                    continue;
                }
                for (Stmt successor : graph.successors(stmt)) {
                    String target = stmtIds.get(successor);
                    if (target != null) {
                        addEdge(source, target, "CFG");
                    }
                }
                for (Stmt successor : graph.exceptionalSuccessors(stmt).values()) {
                    String target = stmtIds.get(successor);
                    if (target != null) {
                        addEdge(source, target, "CFG");
                    }
                }
            }
        }

        private void emitCall(String sourceMethodId, AbstractInvokeExpr invoke) {
            MethodSignature signature = invoke.getMethodSignature();
            String targetMethodId = methodId(signature);
            ClassType owner = signature.getDeclClassType();
            addNode(classId(owner), "CLASS", owner.getClassName());
            addNode(targetMethodId, "METHOD", signature.getName());
            addEdge(sourceMethodId, targetMethodId, "CALLS");
        }

        private Map<String, String> detectJava21Features() {
            Map<String, String> features = new LinkedHashMap<>();
            features.put("lambda", detectLambda());
            features.put("record", detectRecord());
            features.put("sealed_class", detectSealed());
            features.put("virtual_thread", detectVirtualThread());
            return features;
        }

        private String detectLambda() {
            boolean classLoaded = hasNode("class:pocfixtures.LambdaSample");
            boolean syntheticMethod = hasNodeContaining("method:<pocfixtures.LambdaSample:", " lambda$");
            boolean calls = hasCallFrom("method:<pocfixtures.LambdaSample:");
            if (classLoaded && syntheticMethod && calls) {
                return "supported";
            }
            if (classLoaded) {
                return "partial";
            }
            return "unsupported";
        }

        private String detectRecord() {
            boolean pointLoaded = hasNode("class:pocfixtures.RecordSample$Point");
            boolean extendsRecord = hasEdge("class:pocfixtures.RecordSample$Point", "class:java.lang.Record", "EXTENDS");
            boolean hasAccessors = hasNodeContaining("method:<pocfixtures.RecordSample$Point:", " int x()")
                    && hasNodeContaining("method:<pocfixtures.RecordSample$Point:", " int y()");
            boolean hasFields = hasNodeContaining("field:<pocfixtures.RecordSample$Point:", " int x>")
                    && hasNodeContaining("field:<pocfixtures.RecordSample$Point:", " int y>");
            if (pointLoaded && extendsRecord && hasAccessors && hasFields) {
                return "supported";
            }
            if (pointLoaded) {
                return "partial";
            }
            return "unsupported";
        }

        private String detectSealed() {
            boolean shapeLoaded = hasNode("class:pocfixtures.SealedSample$Shape");
            boolean circleImplements = hasEdge("class:pocfixtures.SealedSample$Circle",
                    "class:pocfixtures.SealedSample$Shape", "IMPLEMENTS");
            boolean squareImplements = hasEdge("class:pocfixtures.SealedSample$Square",
                    "class:pocfixtures.SealedSample$Shape", "IMPLEMENTS");
            if (shapeLoaded && circleImplements && squareImplements) {
                return "partial";
            }
            if (shapeLoaded) {
                return "partial";
            }
            return "unsupported";
        }

        private String detectVirtualThread() {
            boolean classLoaded = hasNode("class:pocfixtures.VirtualThreadSample");
            boolean callsVirtualThreadApi = hasCallTargetContaining("java.lang.Thread: java.lang.Thread$Builder$OfVirtual ofVirtual()")
                    || hasCallTargetContaining("java.lang.Thread$Builder$OfVirtual: java.lang.Thread start(");
            if (classLoaded && callsVirtualThreadApi) {
                return "supported";
            }
            if (classLoaded) {
                return "partial";
            }
            return "unsupported";
        }

        private boolean hasNode(String id) {
            return nodeKeys.contains(id);
        }

        private boolean hasNodeContaining(String prefix, String fragment) {
            for (String id : nodeKeys) {
                if (id.startsWith(prefix) && id.contains(fragment)) {
                    return true;
                }
            }
            return false;
        }

        private boolean hasEdge(String source, String target, String type) {
            return edgeKeys.contains(type + "\u0000" + source + "\u0000" + target);
        }

        private boolean hasCallFrom(String sourcePrefix) {
            for (Edge edge : result.edges) {
                if ("CALLS".equals(edge.type) && edge.source_id.startsWith(sourcePrefix)) {
                    return true;
                }
            }
            return false;
        }

        private boolean hasCallTargetContaining(String fragment) {
            for (Edge edge : result.edges) {
                if ("CALLS".equals(edge.type) && edge.target_id.contains(fragment)) {
                    return true;
                }
            }
            return false;
        }

        private void addNode(String id, String type, String name) {
            if (nodeKeys.add(id)) {
                result.nodes.add(new Node(id, type, name));
            }
        }

        private void addEdge(String source, String target, String type) {
            String key = type + "\u0000" + source + "\u0000" + target;
            if (edgeKeys.add(key)) {
                result.edges.add(new Edge(source, target, type));
                result.stats.edges_by_type.merge(type, 1, Integer::sum);
            }
        }

        private static String classNodeType(JavaSootClass cls) {
            if (cls.isInterface() || cls.isAnnotation()) {
                return "INTERFACE";
            }
            if (cls.isEnum()) {
                return "ENUM";
            }
            return "CLASS";
        }

        private static List<ClassType> sortClassTypes(Set<? extends ClassType> types) {
            List<ClassType> result = new ArrayList<>(types);
            result.sort(Comparator.comparing(ClassType::getFullyQualifiedName));
            return result;
        }

        private static String packageId(String packageName) {
            return "package:" + emptyToDefault(packageName, "(default)");
        }

        private static String classId(ClassType type) {
            return "class:" + type.getFullyQualifiedName();
        }

        private static String methodId(MethodSignature signature) {
            return "method:" + signature;
        }

        private static String emptyToDefault(String value, String fallback) {
            return value == null || value.isEmpty() ? fallback : value;
        }
    }

    public static final class AnalysisResult {
        public final List<Node> nodes = new ArrayList<>();
        public final List<Edge> edges = new ArrayList<>();
        public final Stats stats = new Stats();
        public final List<ErrorRecord> errors = new ArrayList<>();
    }

    public static final class Node {
        public final String id;
        public final String type;
        public final String name;

        private Node(String id, String type, String name) {
            this.id = id;
            this.type = type;
            this.name = name;
        }
    }

    public static final class Edge {
        public final String source_id;
        public final String target_id;
        public final String type;

        private Edge(String sourceId, String targetId, String type) {
            this.source_id = sourceId;
            this.target_id = targetId;
            this.type = type;
        }
    }

    public static final class Stats {
        public int total_nodes;
        public int total_edges;
        public final Map<String, Integer> edges_by_type = new LinkedHashMap<>();
        public long elapsed_ms;
        public long used_memory_bytes;
        public int body_errors;
        public Map<String, String> java21_features = new LinkedHashMap<>();
    }

    public static final class ErrorRecord {
        public final String context;
        public final String type;
        public final String message;

        private ErrorRecord(String context, String type, String message) {
            this.context = context;
            this.type = type;
            this.message = message;
        }
    }
}
