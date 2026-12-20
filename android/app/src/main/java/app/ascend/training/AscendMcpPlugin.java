package app.ascend.training;

import android.app.Activity;
import android.content.Context;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.PowerManager;
import android.view.WindowManager;
import com.getcapacitor.JSArray;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.Inet4Address;
import java.net.InetAddress;
import java.net.InetSocketAddress;
import java.net.NetworkInterface;
import java.net.ServerSocket;
import java.net.Socket;
import java.net.SocketException;
import java.net.URLDecoder;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.util.ArrayList;
import java.util.Collections;
import java.util.Comparator;
import java.util.Enumeration;
import java.util.HashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.UUID;
import java.util.concurrent.CompletableFuture;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.TimeUnit;
import java.util.concurrent.TimeoutException;
import java.util.concurrent.atomic.AtomicLong;

/**
 * Pure-JDK HTTP/1.1 LAN MCP server plugin.
 *
 * Accepts Streamable HTTP POST requests on /mcp (or /) authenticated by bearer token,
 * forwards the raw JSON-RPC payload to the Capacitor WebView via the "mcpRequest" event,
 * and returns the response supplied via respond().
 */
@CapacitorPlugin(name = "AscendMcp")
public class AscendMcpPlugin extends Plugin {

    private static final int DEFAULT_PORT = 8765;
    private static final int MIN_PORT = 1024;
    private static final int MAX_PORT = 65535;
    private static final int MIN_TOKEN_LENGTH = 16;
    private static final int MAX_HEADER_BYTES = 32 * 1024;
    private static final int MAX_BODY_BYTES = 2 * 1024 * 1024;
    private static final int SOCKET_READ_TIMEOUT_MS = 10_000;
    private static final int RESPONSE_TIMEOUT_SECONDS = 25;
    private static final int WORKER_THREADS = 8;

    private final Object lifecycleLock = new Object();
    private final ConcurrentHashMap<String, CompletableFuture<PendingResponse>> pendingResponses =
        new ConcurrentHashMap<>();
    private final AtomicLong requestCount = new AtomicLong(0);

    private volatile boolean running = false;
    private volatile int port = DEFAULT_PORT;
    private volatile String token = "";

    private ServerSocket serverSocket;
    private Thread acceptThread;
    private ExecutorService clientPool;
    private PowerManager.WakeLock wakeLock;
    private WifiManager.WifiLock wifiLock;

    private static final class PendingResponse {

        final int status;
        final String contentType;
        final String body;

        PendingResponse(int status, String contentType, String body) {
            this.status = status;
            this.contentType = contentType;
            this.body = body;
        }
    }

    private static final class HttpRequest {

        final String method;
        final String path;
        final String query;
        final Map<String, String> headers;
        final String body;

        HttpRequest(
            String method,
            String path,
            String query,
            Map<String, String> headers,
            String body
        ) {
            this.method = method;
            this.path = path;
            this.query = query;
            this.headers = headers;
            this.body = body;
        }
    }

    private static final class CandidateIp {

        final String ip;
        final int rank;

        CandidateIp(String ip, int rank) {
            this.ip = ip;
            this.rank = rank;
        }
    }

    private static final class RequestTooLargeException extends IOException {

        RequestTooLargeException(String message) {
            super(message);
        }
    }

    @PluginMethod
    public void start(PluginCall call) {
        Integer requestedPort = call.getInt("port", DEFAULT_PORT);
        int bindPort = requestedPort == null ? DEFAULT_PORT : requestedPort;
        if (bindPort < MIN_PORT || bindPort > MAX_PORT) {
            call.reject("Port must be between " + MIN_PORT + " and " + MAX_PORT + ".");
            return;
        }
        String requestedToken = call.getString("token", "");
        if (requestedToken == null || requestedToken.trim().length() < MIN_TOKEN_LENGTH) {
            call.reject("Auth token must be at least " + MIN_TOKEN_LENGTH + " characters.");
            return;
        }
        String cleanToken = requestedToken.trim();

        synchronized (lifecycleLock) {
            stopServerLocked();
            try {
                ServerSocket socket = new ServerSocket();
                socket.setReuseAddress(true);
                socket.bind(new InetSocketAddress("0.0.0.0", bindPort));

                this.serverSocket = socket;
                this.port = bindPort;
                this.token = cleanToken;
                this.running = true;
                this.clientPool = Executors.newFixedThreadPool(WORKER_THREADS);

                Thread thread = new Thread(() -> acceptLoop(socket), "ascend-mcp-accept");
                thread.setDaemon(true);
                this.acceptThread = thread;
                thread.start();

                acquireLocksLocked();
                setKeepScreenOn(true);
            } catch (IOException e) {
                stopServerLocked();
                call.reject("Could not start MCP server on port " + bindPort + ": " + e.getMessage(), e);
                return;
            }
        }

        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void stop(PluginCall call) {
        synchronized (lifecycleLock) {
            stopServerLocked();
        }
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void getStatus(PluginCall call) {
        call.resolve(buildStatusObject());
    }

    @PluginMethod
    public void respond(PluginCall call) {
        String requestId = call.getString("requestId", "");
        if (requestId == null || requestId.isEmpty()) {
            call.reject("Missing requestId.");
            return;
        }
        Integer statusObj = call.getInt("status", 200);
        int status = statusObj == null ? 200 : statusObj;
        String contentType = call.getString("contentType", "application/json; charset=utf-8");
        String body = call.getString("body", "");
        CompletableFuture<PendingResponse> future = pendingResponses.remove(requestId);
        if (future != null) {
            future.complete(
                new PendingResponse(
                    status,
                    contentType == null ? "application/json; charset=utf-8" : contentType,
                    body == null ? "" : body
                )
            );
        }
        JSObject result = new JSObject();
        result.put("ok", future != null);
        call.resolve(result);
    }

    @Override
    protected void handleOnDestroy() {
        synchronized (lifecycleLock) {
            stopServerLocked();
        }
        super.handleOnDestroy();
    }

    private void stopServerLocked() {
        running = false;
        if (serverSocket != null) {
            try {
                serverSocket.close();
            } catch (IOException ignored) {
                // Closing wakes up the accept thread.
            }
            serverSocket = null;
        }
        if (acceptThread != null) {
            acceptThread.interrupt();
            acceptThread = null;
        }
        if (clientPool != null) {
            clientPool.shutdownNow();
            clientPool = null;
        }
        for (Map.Entry<String, CompletableFuture<PendingResponse>> entry : pendingResponses.entrySet()) {
            entry.getValue().cancel(true);
        }
        pendingResponses.clear();
        releaseLocksLocked();
        setKeepScreenOn(false);
    }

    @SuppressWarnings("deprecation")
    private void acquireLocksLocked() {
        try {
            Context appContext = getContext().getApplicationContext();
            PowerManager powerManager = (PowerManager) appContext.getSystemService(Context.POWER_SERVICE);
            if (powerManager != null && wakeLock == null) {
                PowerManager.WakeLock wl = powerManager.newWakeLock(
                    PowerManager.PARTIAL_WAKE_LOCK,
                    "ascend:mcp-server"
                );
                wl.setReferenceCounted(false);
                wl.acquire();
                wakeLock = wl;
            }
            WifiManager wifiManager = (WifiManager) appContext.getSystemService(Context.WIFI_SERVICE);
            if (wifiManager != null && wifiLock == null) {
                int mode = Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q
                    ? WifiManager.WIFI_MODE_FULL_LOW_LATENCY
                    : WifiManager.WIFI_MODE_FULL_HIGH_PERF;
                WifiManager.WifiLock wfl = wifiManager.createWifiLock(mode, "ascend:mcp-wifi");
                wfl.setReferenceCounted(false);
                wfl.acquire();
                wifiLock = wfl;
            }
        } catch (RuntimeException ignored) {
            // Best-effort wake/wifi lock acquisition.
        }
    }

    private void releaseLocksLocked() {
        try {
            if (wakeLock != null && wakeLock.isHeld()) {
                wakeLock.release();
            }
        } catch (RuntimeException ignored) {
            // Ignore lock release failures.
        }
        wakeLock = null;
        try {
            if (wifiLock != null && wifiLock.isHeld()) {
                wifiLock.release();
            }
        } catch (RuntimeException ignored) {
            // Ignore lock release failures.
        }
        wifiLock = null;
    }

    private void setKeepScreenOn(boolean keepOn) {
        Activity activity = getActivity();
        if (activity == null) {
            return;
        }
        activity.runOnUiThread(() -> {
            if (activity.getWindow() == null) {
                return;
            }
            if (keepOn) {
                activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
        });
    }

    private void acceptLoop(ServerSocket socket) {
        while (running && !socket.isClosed()) {
            try {
                Socket client = socket.accept();
                ExecutorService pool = this.clientPool;
                if (pool != null && !pool.isShutdown()) {
                    pool.execute(() -> handleClient(client));
                } else {
                    client.close();
                }
            } catch (IOException e) {
                if (!running || socket.isClosed()) {
                    break;
                }
            }
        }
    }

    private void handleClient(Socket socket) {
        try (Socket s = socket) {
            s.setSoTimeout(SOCKET_READ_TIMEOUT_MS);
            BufferedInputStream in = new BufferedInputStream(s.getInputStream());
            OutputStream out = s.getOutputStream();

            HttpRequest req;
            try {
                req = readHttpRequest(in);
            } catch (RequestTooLargeException e) {
                writeResponse(
                    out,
                    413,
                    "application/json; charset=utf-8",
                    "{\"error\":\"Request body too large.\"}",
                    null
                );
                return;
            } catch (IOException e) {
                writeResponse(
                    out,
                    400,
                    "application/json; charset=utf-8",
                    "{\"error\":\"Malformed HTTP request.\"}",
                    null
                );
                return;
            }
            if (req == null) {
                return;
            }

            if ("OPTIONS".equals(req.method)) {
                writeResponse(out, 204, "text/plain; charset=utf-8", "", null);
                return;
            }

            if ("GET".equals(req.method) && "/health".equals(req.path)) {
                writeResponse(
                    out,
                    200,
                    "application/json; charset=utf-8",
                    "{\"ok\":true,\"service\":\"ascend-mcp\",\"version\":\"1\"}",
                    null
                );
                return;
            }

            if (!isAuthorized(req)) {
                Map<String, String> extra = new HashMap<>();
                extra.put("WWW-Authenticate", "Bearer realm=\"Ascend MCP\"");
                writeResponse(
                    out,
                    401,
                    "application/json; charset=utf-8",
                    "{\"error\":\"Unauthorized\"}",
                    extra
                );
                return;
            }

            if (!"/mcp".equals(req.path) && !"/".equals(req.path)) {
                writeResponse(
                    out,
                    404,
                    "application/json; charset=utf-8",
                    "{\"error\":\"Not found. Use POST /mcp.\"}",
                    null
                );
                return;
            }

            if ("GET".equals(req.method)) {
                Map<String, String> extra = new HashMap<>();
                extra.put("Allow", "POST, DELETE, OPTIONS");
                writeResponse(
                    out,
                    405,
                    "application/json; charset=utf-8",
                    "{\"error\":\"Method not allowed. Send JSON-RPC via POST /mcp.\"}",
                    extra
                );
                return;
            }

            if ("DELETE".equals(req.method)) {
                writeResponse(out, 200, "application/json; charset=utf-8", "{}", null);
                return;
            }

            if (!"POST".equals(req.method)) {
                Map<String, String> extra = new HashMap<>();
                extra.put("Allow", "POST, DELETE, OPTIONS");
                writeResponse(
                    out,
                    405,
                    "application/json; charset=utf-8",
                    "{\"error\":\"Method not allowed.\"}",
                    extra
                );
                return;
            }

            requestCount.incrementAndGet();
            String requestId = UUID.randomUUID().toString();
            CompletableFuture<PendingResponse> future = new CompletableFuture<>();
            pendingResponses.put(requestId, future);

            try {
                JSObject payload = new JSObject();
                payload.put("requestId", requestId);
                payload.put("method", req.method);
                payload.put("path", req.path);
                payload.put("body", req.body);
                notifyListeners("mcpRequest", payload);

                PendingResponse response = future.get(RESPONSE_TIMEOUT_SECONDS, TimeUnit.SECONDS);
                writeResponse(out, response.status, response.contentType, response.body, null);
            } catch (TimeoutException e) {
                writeResponse(
                    out,
                    504,
                    "application/json; charset=utf-8",
                    "{\"jsonrpc\":\"2.0\",\"id\":null,\"error\":{\"code\":-32603,\"message\":\"App timed out handling MCP request.\"}}",
                    null
                );
            } catch (Exception e) {
                writeResponse(
                    out,
                    500,
                    "application/json; charset=utf-8",
                    "{\"jsonrpc\":\"2.0\",\"id\":null,\"error\":{\"code\":-32603,\"message\":\"Internal MCP bridge error.\"}}",
                    null
                );
            } finally {
                pendingResponses.remove(requestId);
            }
        } catch (IOException ignored) {
            // Client closed connection or write failed.
        }
    }

    private boolean isAuthorized(HttpRequest req) {
        String expected = this.token;
        if (expected == null || expected.isEmpty()) {
            return false;
        }
        String candidate = null;
        String authHeader = req.headers.get("authorization");
        if (authHeader != null) {
            String trimmed = authHeader.trim();
            if (trimmed.length() > 7 && trimmed.substring(0, 7).equalsIgnoreCase("Bearer ")) {
                candidate = trimmed.substring(7).trim();
            }
        }
        if ((candidate == null || candidate.isEmpty()) && req.query != null && !req.query.isEmpty()) {
            candidate = extractQueryParam(req.query, "token");
        }
        if (candidate == null || candidate.isEmpty()) {
            return false;
        }
        byte[] a = candidate.getBytes(StandardCharsets.UTF_8);
        byte[] b = expected.getBytes(StandardCharsets.UTF_8);
        return MessageDigest.isEqual(a, b);
    }

    private static String extractQueryParam(String query, String key) {
        String[] pairs = query.split("&");
        for (String pair : pairs) {
            int eq = pair.indexOf('=');
            if (eq < 0) {
                continue;
            }
            try {
                String k = URLDecoder.decode(pair.substring(0, eq), "UTF-8");
                if (key.equals(k)) {
                    return URLDecoder.decode(pair.substring(eq + 1), "UTF-8");
                }
            } catch (Exception ignored) {
                // Skip malformed percent-encoding.
            }
        }
        return null;
    }

    private static HttpRequest readHttpRequest(BufferedInputStream in) throws IOException {
        byte[] headerBytes = readHeaderBlock(in);
        if (headerBytes == null || headerBytes.length == 0) {
            return null;
        }
        String headerText = new String(headerBytes, StandardCharsets.ISO_8859_1);
        String[] lines = headerText.split("\\r?\\n");
        if (lines.length == 0 || lines[0].trim().isEmpty()) {
            return null;
        }
        String[] requestLine = lines[0].trim().split("\\s+");
        if (requestLine.length < 2) {
            throw new IOException("Invalid request line");
        }
        String method = requestLine[0].toUpperCase(Locale.ROOT);
        String target = requestLine[1];
        String path = target;
        String query = "";
        int qIdx = target.indexOf('?');
        if (qIdx >= 0) {
            path = target.substring(0, qIdx);
            query = target.substring(qIdx + 1);
        }

        Map<String, String> headers = new HashMap<>();
        for (int i = 1; i < lines.length; i++) {
            int colon = lines[i].indexOf(':');
            if (colon <= 0) {
                continue;
            }
            String name = lines[i].substring(0, colon).trim().toLowerCase(Locale.ROOT);
            String value = lines[i].substring(colon + 1).trim();
            headers.put(name, value);
        }

        String body = "";
        String transferEncoding = headers.get("transfer-encoding");
        if (transferEncoding != null && transferEncoding.toLowerCase(Locale.ROOT).contains("chunked")) {
            body = new String(readChunkedBody(in), StandardCharsets.UTF_8);
        } else {
            String lengthHeader = headers.get("content-length");
            if (lengthHeader != null && !lengthHeader.isEmpty()) {
                int contentLength;
                try {
                    contentLength = Integer.parseInt(lengthHeader.trim());
                } catch (NumberFormatException e) {
                    throw new IOException("Invalid Content-Length");
                }
                if (contentLength < 0) {
                    throw new IOException("Negative Content-Length");
                }
                if (contentLength > MAX_BODY_BYTES) {
                    throw new RequestTooLargeException("Body exceeds max size");
                }
                body = new String(readExactBytes(in, contentLength), StandardCharsets.UTF_8);
            }
        }

        return new HttpRequest(method, path, query, headers, body);
    }

    private static byte[] readHeaderBlock(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        int matchState = 0;
        int prev = -1;
        while (true) {
            int b = in.read();
            if (b == -1) {
                if (out.size() == 0) {
                    return null;
                }
                break;
            }
            out.write(b);
            if (out.size() > MAX_HEADER_BYTES) {
                throw new RequestTooLargeException("Headers exceed max size");
            }
            if (matchState == 0 && b == '\r') {
                matchState = 1;
            } else if (matchState == 1 && b == '\n') {
                matchState = 2;
            } else if (matchState == 2 && b == '\r') {
                matchState = 3;
            } else if (matchState == 3 && b == '\n') {
                break;
            } else if (prev == '\n' && b == '\n') {
                break;
            } else {
                matchState = b == '\r' ? 1 : 0;
            }
            prev = b;
        }
        return out.toByteArray();
    }

    private static byte[] readExactBytes(InputStream in, int length) throws IOException {
        byte[] buffer = new byte[length];
        int offset = 0;
        while (offset < length) {
            int read = in.read(buffer, offset, length - offset);
            if (read == -1) {
                throw new IOException("Unexpected EOF reading body");
            }
            offset += read;
        }
        return buffer;
    }

    private static byte[] readChunkedBody(InputStream in) throws IOException {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        while (true) {
            String sizeLine = readLineAscii(in).trim();
            int semi = sizeLine.indexOf(';');
            if (semi >= 0) {
                sizeLine = sizeLine.substring(0, semi).trim();
            }
            int chunkSize;
            try {
                chunkSize = Integer.parseInt(sizeLine, 16);
            } catch (NumberFormatException e) {
                throw new IOException("Invalid chunk size");
            }
            if (chunkSize < 0) {
                throw new IOException("Negative chunk size");
            }
            if (chunkSize == 0) {
                // Consume optional trailing headers until blank line.
                while (!readLineAscii(in).isEmpty()) {
                    // Skip trailer line.
                }
                break;
            }
            if (out.size() + chunkSize > MAX_BODY_BYTES) {
                throw new RequestTooLargeException("Chunked body exceeds max size");
            }
            byte[] chunk = readExactBytes(in, chunkSize);
            out.write(chunk);
            readLineAscii(in); // Trailing CRLF after chunk data.
        }
        return out.toByteArray();
    }

    private static String readLineAscii(InputStream in) throws IOException {
        ByteArrayOutputStream line = new ByteArrayOutputStream();
        while (true) {
            int b = in.read();
            if (b == -1) {
                break;
            }
            if (b == '\n') {
                break;
            }
            if (b != '\r') {
                line.write(b);
            }
            if (line.size() > MAX_HEADER_BYTES) {
                throw new RequestTooLargeException("Line exceeds max size");
            }
        }
        return new String(line.toByteArray(), StandardCharsets.ISO_8859_1);
    }

    private static String reasonPhrase(int status) {
        switch (status) {
            case 200:
                return "OK";
            case 202:
                return "Accepted";
            case 204:
                return "No Content";
            case 400:
                return "Bad Request";
            case 401:
                return "Unauthorized";
            case 404:
                return "Not Found";
            case 405:
                return "Method Not Allowed";
            case 413:
                return "Payload Too Large";
            case 500:
                return "Internal Server Error";
            case 504:
                return "Gateway Timeout";
            default:
                return "OK";
        }
    }

    private static void writeResponse(
        OutputStream out,
        int status,
        String contentType,
        String body,
        Map<String, String> extraHeaders
    ) throws IOException {
        byte[] bodyBytes = body == null ? new byte[0] : body.getBytes(StandardCharsets.UTF_8);
        StringBuilder sb = new StringBuilder();
        sb.append("HTTP/1.1 ").append(status).append(' ').append(reasonPhrase(status)).append("\r\n");
        if (bodyBytes.length > 0 && contentType != null && !contentType.isEmpty()) {
            sb.append("Content-Type: ").append(contentType).append("\r\n");
        }
        sb.append("Content-Length: ").append(bodyBytes.length).append("\r\n");
        sb.append("Access-Control-Allow-Origin: *\r\n");
        sb.append("Access-Control-Allow-Methods: GET, POST, DELETE, OPTIONS\r\n");
        sb.append(
            "Access-Control-Allow-Headers: Authorization, Content-Type, Accept, Mcp-Session-Id, Last-Event-ID, MCP-Protocol-Version\r\n"
        );
        if (extraHeaders != null) {
            for (Map.Entry<String, String> entry : extraHeaders.entrySet()) {
                sb.append(entry.getKey()).append(": ").append(entry.getValue()).append("\r\n");
            }
        }
        sb.append("Connection: close\r\n\r\n");
        out.write(sb.toString().getBytes(StandardCharsets.ISO_8859_1));
        if (bodyBytes.length > 0) {
            out.write(bodyBytes);
        }
        out.flush();
    }

    private JSObject buildStatusObject() {
        List<String> ips = getLanIpv4Addresses();
        JSArray ipArray = new JSArray();
        JSArray urlArray = new JSArray();
        for (String ip : ips) {
            ipArray.put(ip);
            urlArray.put("http://" + ip + ":" + port + "/mcp");
        }
        JSObject obj = new JSObject();
        obj.put("running", running);
        obj.put("port", port);
        obj.put("ips", ipArray);
        obj.put("urls", urlArray);
        obj.put("requestCount", requestCount.get());
        return obj;
    }

    private static List<String> getLanIpv4Addresses() {
        List<CandidateIp> candidates = new ArrayList<>();
        try {
            Enumeration<NetworkInterface> interfaces = NetworkInterface.getNetworkInterfaces();
            if (interfaces == null) {
                return Collections.emptyList();
            }
            while (interfaces.hasMoreElements()) {
                NetworkInterface iface = interfaces.nextElement();
                if (!iface.isUp() || iface.isLoopback() || iface.isVirtual()) {
                    continue;
                }
                String name = iface.getName() == null ? "" : iface.getName().toLowerCase(Locale.ROOT);
                boolean isWifi = name.startsWith("wlan") || name.startsWith("wifi") || name.startsWith("ap");
                Enumeration<InetAddress> addrs = iface.getInetAddresses();
                while (addrs.hasMoreElements()) {
                    InetAddress addr = addrs.nextElement();
                    if (!(addr instanceof Inet4Address) || addr.isLoopbackAddress() || addr.isLinkLocalAddress()) {
                        continue;
                    }
                    String ip = addr.getHostAddress();
                    if (ip == null || ip.isEmpty()) {
                        continue;
                    }
                    boolean isPrivate = ip.startsWith("192.168.") || ip.startsWith("10.") || is172Private(ip);
                    int rank = (isWifi ? 0 : 2) + (isPrivate ? 0 : 1);
                    candidates.add(new CandidateIp(ip, rank));
                }
            }
        } catch (SocketException ignored) {
            return Collections.emptyList();
        }
        candidates.sort(Comparator.comparingInt(c -> c.rank));
        List<String> result = new ArrayList<>();
        for (CandidateIp c : candidates) {
            if (!result.contains(c.ip)) {
                result.add(c.ip);
            }
        }
        return result;
    }

    private static boolean is172Private(String ip) {
        if (!ip.startsWith("172.")) {
            return false;
        }
        String[] parts = ip.split("\\.");
        if (parts.length != 4) {
            return false;
        }
        try {
            int second = Integer.parseInt(parts[1]);
            return second >= 16 && second <= 31;
        } catch (NumberFormatException e) {
            return false;
        }
    }
}
