package app.ascend.training;

import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageInfo;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import androidx.core.content.FileProvider;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.BufferedInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.Locale;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.concurrent.atomic.AtomicBoolean;

@CapacitorPlugin(name = "AscendUpdater")
public class AscendUpdaterPlugin extends Plugin {

    private static final String UPDATES_DIR = "updates";
    private static final String APK_FILENAME = "ascend-update.apk";
    private static final String APK_PART_FILENAME = "ascend-update.apk.part";
    private static final int MAX_REDIRECTS = 6;

    private final ExecutorService executor = Executors.newSingleThreadExecutor();
    private final AtomicBoolean downloading = new AtomicBoolean(false);
    private volatile String pendingVersion = null;

    @SuppressWarnings("deprecation")
    private static long extractVersionCode(PackageInfo info) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            return info.getLongVersionCode();
        }
        return info.versionCode;
    }

    private static boolean canRequestInstalls(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) {
            return true;
        }
        return context.getPackageManager().canRequestPackageInstalls();
    }

    private File getDownloadedApkFile() {
        File dir = new File(getContext().getCacheDir(), UPDATES_DIR);
        return new File(dir, APK_FILENAME);
    }

    private void openUnknownSourcesSettings(Context context) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Intent intent = new Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:" + context.getPackageName())
            );
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            context.startActivity(intent);
        }
    }

    @PluginMethod
    public void getVersionInfo(PluginCall call) {
        try {
            Context context = getContext();
            PackageManager pm = context.getPackageManager();
            PackageInfo info = pm.getPackageInfo(context.getPackageName(), 0);
            File apkFile = getDownloadedApkFile();
            boolean hasPending = apkFile.exists() && apkFile.length() > 0;

            JSObject ret = new JSObject();
            ret.put("versionName", info.versionName != null ? info.versionName : "0.0.0");
            ret.put("versionCode", extractVersionCode(info));
            ret.put("canInstallPackages", canRequestInstalls(context));
            ret.put("hasPendingApk", hasPending);
            ret.put("pendingVersion", hasPending ? pendingVersion : null);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Could not read installed app version.", ex);
        }
    }

    @PluginMethod
    public void canInstallPackages(PluginCall call) {
        JSObject ret = new JSObject();
        ret.put("allowed", canRequestInstalls(getContext()));
        call.resolve(ret);
    }

    @PluginMethod
    public void openInstallPermissionSettings(PluginCall call) {
        try {
            openUnknownSourcesSettings(getContext());
            JSObject ret = new JSObject();
            ret.put("opened", true);
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject("Could not open Android install permission settings.", ex);
        }
    }

    @PluginMethod
    public void downloadApk(PluginCall call) {
        final String urlString = call.getString("url");
        final String expectedSha256 = call.getString("sha256", "");
        final String version = call.getString("version", "");

        if (urlString == null || !urlString.startsWith("https://")) {
            call.reject("Update download URL must use HTTPS.");
            return;
        }

        if (!downloading.compareAndSet(false, true)) {
            call.reject("An update download is already in progress.");
            return;
        }

        executor.execute(() -> {
            HttpURLConnection connection = null;
            File updatesDir = new File(getContext().getCacheDir(), UPDATES_DIR);
            if (!updatesDir.exists() && !updatesDir.mkdirs()) {
                downloading.set(false);
                call.reject("Could not create temporary update directory.");
                return;
            }

            File partFile = new File(updatesDir, APK_PART_FILENAME);
            File finalFile = new File(updatesDir, APK_FILENAME);
            if (partFile.exists()) {
                //noinspection ResultOfMethodCallIgnored
                partFile.delete();
            }

            try {
                String currentUrl = urlString;
                int redirects = 0;
                while (true) {
                    URL url = new URL(currentUrl);
                    if (!"https".equalsIgnoreCase(url.getProtocol())) {
                        throw new IOException("Refusing non-HTTPS redirect during update download.");
                    }
                    connection = (HttpURLConnection) url.openConnection();
                    connection.setInstanceFollowRedirects(false);
                    connection.setConnectTimeout(15_000);
                    connection.setReadTimeout(30_000);
                    connection.setRequestProperty("User-Agent", "Ascend-Android-Updater");
                    connection.setRequestProperty("Accept", "application/octet-stream, */*");
                    connection.connect();

                    int status = connection.getResponseCode();
                    if (
                        status == HttpURLConnection.HTTP_MOVED_PERM ||
                        status == HttpURLConnection.HTTP_MOVED_TEMP ||
                        status == HttpURLConnection.HTTP_SEE_OTHER ||
                        status == 307 ||
                        status == 308
                    ) {
                        if (++redirects > MAX_REDIRECTS) {
                            throw new IOException("Too many redirects while downloading update.");
                        }
                        String location = connection.getHeaderField("Location");
                        connection.disconnect();
                        if (location == null || location.isEmpty()) {
                            throw new IOException("Redirect missing Location header.");
                        }
                        currentUrl = new URL(url, location).toString();
                        continue;
                    }

                    if (status < 200 || status >= 300) {
                        throw new IOException("Download failed with HTTP " + status + ".");
                    }
                    break;
                }

                long totalBytes = connection.getContentLengthLong();
                MessageDigest digest = MessageDigest.getInstance("SHA-256");
                long downloadedBytes = 0L;
                long lastProgressEmitMs = 0L;

                try (
                    InputStream rawIn = new BufferedInputStream(connection.getInputStream());
                    FileOutputStream out = new FileOutputStream(partFile)
                ) {
                    byte[] buffer = new byte[32 * 1024];
                    int read;
                    while ((read = rawIn.read(buffer)) != -1) {
                        out.write(buffer, 0, read);
                        digest.update(buffer, 0, read);
                        downloadedBytes += read;

                        long now = System.currentTimeMillis();
                        if (now - lastProgressEmitMs >= 80L) {
                            lastProgressEmitMs = now;
                            emitProgress(downloadedBytes, totalBytes);
                        }
                    }
                    out.flush();
                    out.getFD().sync();
                }

                if (downloadedBytes <= 0L) {
                    throw new IOException("Downloaded APK file was empty.");
                }

                emitProgress(downloadedBytes, totalBytes > 0 ? totalBytes : downloadedBytes);

                String actualSha256 = bytesToHex(digest.digest());
                if (expectedSha256 != null && !expectedSha256.trim().isEmpty()) {
                    if (!actualSha256.equalsIgnoreCase(expectedSha256.trim())) {
                        //noinspection ResultOfMethodCallIgnored
                        partFile.delete();
                        throw new IOException("Downloaded APK failed SHA-256 checksum verification.");
                    }
                }

                if (finalFile.exists() && !finalFile.delete()) {
                    throw new IOException("Could not replace previous cached update APK.");
                }
                if (!partFile.renameTo(finalFile)) {
                    throw new IOException("Could not finalize downloaded update APK.");
                }

                pendingVersion = version;

                JSObject ret = new JSObject();
                ret.put("downloadedBytes", downloadedBytes);
                ret.put("sha256", actualSha256);
                ret.put("canInstallPackages", canRequestInstalls(getContext()));
                call.resolve(ret);
            } catch (Exception ex) {
                if (partFile.exists()) {
                    //noinspection ResultOfMethodCallIgnored
                    partFile.delete();
                }
                call.reject(
                    ex.getMessage() != null ? ex.getMessage() : "Could not download the update APK.",
                    ex
                );
            } finally {
                if (connection != null) {
                    connection.disconnect();
                }
                downloading.set(false);
            }
        });
    }

    @PluginMethod
    public void installDownloadedApk(PluginCall call) {
        try {
            Context context = getContext();
            File apkFile = getDownloadedApkFile();
            if (!apkFile.exists() || apkFile.length() == 0L) {
                call.reject("No downloaded update APK is ready to install.");
                return;
            }

            if (!canRequestInstalls(context)) {
                openUnknownSourcesSettings(context);
                JSObject ret = new JSObject();
                ret.put("status", "permission_required");
                call.resolve(ret);
                return;
            }

            Uri apkUri = FileProvider.getUriForFile(
                context,
                context.getPackageName() + ".fileprovider",
                apkFile
            );
            Intent installIntent = new Intent(Intent.ACTION_VIEW);
            installIntent.setDataAndType(apkUri, "application/vnd.android.package-archive");
            installIntent.addFlags(
                Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK
            );
            context.startActivity(installIntent);

            JSObject ret = new JSObject();
            ret.put("status", "installer_launched");
            call.resolve(ret);
        } catch (Exception ex) {
            call.reject(
                ex.getMessage() != null ? ex.getMessage() : "Could not launch Android package installer.",
                ex
            );
        }
    }

    private void emitProgress(long downloadedBytes, long totalBytes) {
        JSObject event = new JSObject();
        event.put("downloadedBytes", downloadedBytes);
        event.put("totalBytes", totalBytes);
        int percent = totalBytes > 0
            ? (int) Math.min(100L, Math.round((downloadedBytes * 100.0) / totalBytes))
            : -1;
        event.put("percent", percent);
        notifyListeners("downloadProgress", event);
    }

    private static String bytesToHex(byte[] bytes) {
        StringBuilder sb = new StringBuilder(bytes.length * 2);
        for (byte b : bytes) {
            sb.append(String.format(Locale.US, "%02x", b & 0xff));
        }
        return sb.toString();
    }
}
