package com.mora.app;

import android.Manifest;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.webkit.JavascriptInterface;
import androidx.core.app.ActivityCompat;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;
import org.json.JSONObject;
import java.util.ArrayList;

public class MainActivity extends BridgeActivity {

    private static final String CHANNEL_ID = "mora_share";
    private static volatile String pendingShareJson = null;

    static String consumePendingShare() {
        String val = pendingShareJson;
        pendingShareJson = null;
        return val;
    }

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        createNotificationChannel();
        requestNotificationPermission();
        getBridge().getWebView().addJavascriptInterface(new NativeBridge(), "__moraNativeAndroid");
        extractShareIntent(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        extractShareIntent(intent);
        deliverViaEval();
    }

    private void createNotificationChannel() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel channel = new NotificationChannel(
                CHANNEL_ID, "Mora Captures", NotificationManager.IMPORTANCE_LOW
            );
            channel.setDescription("Share capture status");
            NotificationManager nm = getSystemService(NotificationManager.class);
            if (nm != null) nm.createNotificationChannel(channel);
        }
    }

    private void requestNotificationPermission() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU) {
            if (ContextCompat.checkSelfPermission(this, Manifest.permission.POST_NOTIFICATIONS)
                    != PackageManager.PERMISSION_GRANTED) {
                ActivityCompat.requestPermissions(
                    this,
                    new String[]{Manifest.permission.POST_NOTIFICATIONS},
                    1001
                );
            }
        }
    }

    /**
     * Extract the first HTTP/HTTPS URL from a string.
     * Instagram and other apps often include description text before or after the URL
     * in EXTRA_TEXT — a naive startsWith check would store the entire string as the URL.
     */
    private static String extractFirstUrl(String text) {
        if (text == null) return null;
        for (String prefix : new String[]{"https://", "http://"}) {
            int start = text.indexOf(prefix);
            if (start < 0) continue;
            int end = start;
            while (end < text.length() && !Character.isWhitespace(text.charAt(end))) {
                end++;
            }
            String candidate = text.substring(start, end);
            // Require a dot after the scheme (https://x.com not https://)
            if (candidate.length() > 10 && candidate.indexOf('.') > 7) {
                return candidate;
            }
        }
        return null;
    }

    private void extractShareIntent(Intent intent) {
        if (intent == null) return;
        // Reopening from recents redelivers the old share; it would restore deleted items
        if ((intent.getFlags() & Intent.FLAG_ACTIVITY_LAUNCHED_FROM_HISTORY) != 0) return;
        String action = intent.getAction();
        String type   = intent.getType();
        if (action == null || type == null) return;

        try {
            JSONObject payload = new JSONObject();

            if (Intent.ACTION_SEND.equals(action)) {
                if (type.startsWith("text/")) {
                    String text    = intent.getStringExtra(Intent.EXTRA_TEXT);
                    String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
                    if (text != null) {
                        String extractedUrl = extractFirstUrl(text);
                        if (extractedUrl != null) {
                            payload.put("url", extractedUrl);
                            // Keep any description text that surrounded the URL
                            String caption = text.replace(extractedUrl, "").trim();
                            if (!caption.isEmpty()) payload.put("text", caption);
                        } else {
                            payload.put("text", text);
                        }
                    }
                    if (subject != null) payload.put("title", subject);
                } else if (type.startsWith("image/") || type.startsWith("video/")) {
                    Uri    stream  = intent.getParcelableExtra(Intent.EXTRA_STREAM);
                    String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
                    String text    = intent.getStringExtra(Intent.EXTRA_TEXT);
                    if (stream  != null) payload.put("url",   stream.toString());
                    if (subject != null) payload.put("title", subject);
                    if (text    != null) payload.put("text",  text);
                    payload.put("mediaType", type);
                }

            } else if (Intent.ACTION_SEND_MULTIPLE.equals(action)) {
                if (type.startsWith("image/") || type.startsWith("video/")) {
                    ArrayList<Uri> streams = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                    String subject = intent.getStringExtra(Intent.EXTRA_SUBJECT);
                    if (streams != null && !streams.isEmpty()) {
                        payload.put("url", streams.get(0).toString());
                    }
                    if (subject != null) payload.put("title", subject);
                    payload.put("mediaType", type);
                }
            }

            if (payload.length() > 0) {
                pendingShareJson = payload.toString();
            }
        } catch (Exception ignored) {}
    }

    private void deliverViaEval() {
        if (pendingShareJson == null) return;
        // Consume only once the JS bridge exists, otherwise the share stays pending
        final String script =
            "if(window.__moraBridge){var p=window.__moraNativeAndroid.getPendingShare();"
            + "if(p){window.__moraBridge.receiveSharePayload(JSON.parse(p));}}";
        getBridge().getWebView().post(() ->
            getBridge().getWebView().evaluateJavascript(script, null)
        );
    }

    class NativeBridge {
        @JavascriptInterface
        public String getPendingShare() {
            return consumePendingShare();
        }

        @JavascriptInterface
        public void showNotification(String title, String body) {
            runOnUiThread(() -> {
                try {
                    NotificationManager nm = (NotificationManager)
                        getSystemService(NOTIFICATION_SERVICE);
                    if (nm == null) return;
                    Notification.Builder builder = Build.VERSION.SDK_INT >= Build.VERSION_CODES.O
                        ? new Notification.Builder(MainActivity.this, CHANNEL_ID)
                        : new Notification.Builder(MainActivity.this);
                    builder.setSmallIcon(android.R.drawable.ic_input_add)
                           .setContentTitle(title)
                           .setContentText(body)
                           .setAutoCancel(true);
                    nm.notify((int)(System.currentTimeMillis() & 0xffff), builder.build());
                } catch (Exception ignored) {}
            });
        }

        @JavascriptInterface
        public void moveToBackground() {
            runOnUiThread(() -> moveTaskToBack(true));
        }
    }
}
