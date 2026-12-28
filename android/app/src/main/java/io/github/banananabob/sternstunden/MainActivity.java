package io.github.banananabob.sternstunden;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.ClipData;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.graphics.Color;
import android.graphics.Insets;
import android.hardware.Sensor;
import android.hardware.SensorEvent;
import android.hardware.SensorEventListener;
import android.hardware.SensorManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.util.Base64;
import android.view.View;
import android.view.WindowInsets;
import android.view.WindowManager;
import android.webkit.GeolocationPermissions;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import java.io.ByteArrayInputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

/** Zeigt die Web-App aus der APK und gibt ihr, was ein Browser nicht kann: Lagesensor, Erinnerung, Teilen. */
public class MainActivity extends Activity implements SensorEventListener {
    // Von Google für App-Inhalte reservierte Adresse; sie wird nie aus dem Netz geladen.
    private static final String HOST = "appassets.androidplatform.net", START = "https://" + HOST + "/index.html";
    private static final int ORT = 1, MITTEILUNG = 2, DATEI = 3;
    private WebView web;
    private FrameLayout rahmen;
    private SensorManager sensoren;
    private boolean weiser;
    private long letzte;
    private ValueCallback<Uri[]> dateiAntwort;
    private GeolocationPermissions.Callback ortAntwort;
    private String ortFuer;
    private volatile String raender = "";

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        sensoren = (SensorManager) getSystemService(SENSOR_SERVICE);
        rahmen = new FrameLayout(this);
        rahmen.setBackgroundColor(Color.rgb(12, 44, 54));
        if (BuildConfig.DEBUG) WebView.setWebContentsDebuggingEnabled(true);
        web = new WebView(this);
        web.setBackgroundColor(Color.rgb(4, 20, 27));
        rahmen.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(rahmen);
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setGeolocationEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(true);
        web.setOverScrollMode(View.OVER_SCROLL_NEVER);
        web.addJavascriptInterface(new Bruecke(), "Native");
        web.setWebViewClient(new Seiten());
        web.setWebChromeClient(new Fenster());
        if (Build.VERSION.SDK_INT >= 30) randlos();
        web.loadUrl(START);
    }

    /** Himmel bis unter Status- und Navigationsleiste; die Seite bekommt deren Höhe als CSS-Variablen. */
    private void randlos() {
        getWindow().setDecorFitsSystemWindows(false);
        getWindow().setStatusBarColor(Color.TRANSPARENT);
        getWindow().setNavigationBarColor(Color.TRANSPARENT);
        rahmen.setOnApplyWindowInsetsListener((v, i) -> {
            Insets l = i.getInsets(WindowInsets.Type.systemBars() | WindowInsets.Type.displayCutout());
            Insets t = i.getInsets(WindowInsets.Type.ime());
            boolean tasten = i.isVisible(WindowInsets.Type.ime());
            rahmen.setPadding(l.left, 0, l.right, tasten ? t.bottom : 0);
            float d = getResources().getDisplayMetrics().density;
            raender = String.format(Locale.ROOT, "%.1f,%.1f", l.top / d, tasten ? 0f : l.bottom / d);
            js("window.__rand&&__rand('" + raender + "')");
            return WindowInsets.CONSUMED;
        });
    }

    private void js(String code) { runOnUiThread(() -> web.evaluateJavascript(code, null)); }

    private static final Map<String, String> ARTEN = new HashMap<>();
    static {
        ARTEN.put("html", "text/html"); ARTEN.put("js", "text/javascript"); ARTEN.put("json", "application/json");
        ARTEN.put("png", "image/png"); ARTEN.put("woff2", "font/woff2"); ARTEN.put("svg", "image/svg+xml");
    }

    private class Seiten extends WebViewClient {
        @Override public WebResourceResponse shouldInterceptRequest(WebView v, WebResourceRequest r) {
            Uri u = r.getUrl();
            if (!HOST.equals(u.getHost())) return null;
            String p = u.getPath() == null || u.getPath().equals("/") ? "index.html" : u.getPath().substring(1);
            String art = ARTEN.get(p.substring(p.lastIndexOf('.') + 1));
            try {
                return new WebResourceResponse(art == null ? "application/octet-stream" : art, art != null && art.startsWith("text") ? "utf-8" : null, getAssets().open(p));
            } catch (IOException e) {
                return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
            }
        }

        @Override public boolean shouldOverrideUrlLoading(WebView v, WebResourceRequest r) {
            if (HOST.equals(r.getUrl().getHost())) return false;
            extern(r.getUrl());
            return true;
        }
    }

    private void extern(Uri u) {
        if (!"https".equals(u.getScheme())) return;
        try { startActivity(new Intent(Intent.ACTION_VIEW, u)); } catch (ActivityNotFoundException ignored) { }
    }

    private class Fenster extends WebChromeClient {
        @Override public void onGeolocationPermissionsShowPrompt(String origin, GeolocationPermissions.Callback c) {
            if (darf(Manifest.permission.ACCESS_COARSE_LOCATION)) { c.invoke(origin, true, false); return; }
            ortAntwort = c; ortFuer = origin;
            requestPermissions(new String[] {Manifest.permission.ACCESS_FINE_LOCATION, Manifest.permission.ACCESS_COARSE_LOCATION}, ORT);
        }

        @Override public boolean onShowFileChooser(WebView v, ValueCallback<Uri[]> antwort, FileChooserParams p) {
            if (dateiAntwort != null) dateiAntwort.onReceiveValue(null);
            dateiAntwort = antwort;
            String[] arten = p.getAcceptTypes();
            boolean bild = arten.length > 0 && arten[0].startsWith("image");
            // Für Sicherungen alle Dateien anbieten: Viele Dateimanager kennen den Typ JSON nicht.
            Intent i = new Intent(Intent.ACTION_GET_CONTENT).addCategory(Intent.CATEGORY_OPENABLE).setType(bild ? "image/*" : "*/*");
            try { startActivityForResult(i, DATEI); } catch (ActivityNotFoundException e) { dateiAntwort = null; antwort.onReceiveValue(null); }
            return true;
        }
    }

    private boolean darf(String recht) { return checkSelfPermission(recht) == PackageManager.PERMISSION_GRANTED; }

    @Override protected void onActivityResult(int code, int result, Intent d) {
        if (code != DATEI || dateiAntwort == null) return;
        dateiAntwort.onReceiveValue(result == RESULT_OK && d != null && d.getData() != null ? new Uri[] {d.getData()} : null);
        dateiAntwort = null;
    }

    @Override public void onRequestPermissionsResult(int code, String[] p, int[] r) {
        if (code == ORT && ortAntwort != null) { ortAntwort.invoke(ortFuer, darf(Manifest.permission.ACCESS_COARSE_LOCATION), false); ortAntwort = null; }
        if (code == MITTEILUNG && Build.VERSION.SDK_INT >= 33 && !darf(Manifest.permission.POST_NOTIFICATIONS)) js("window.__keineMitteilung&&__keineMitteilung()");
    }

    /** Aufrufbar aus app.js als Native.… – es wird nur die eigene Seite aus der APK geladen. */
    private class Bruecke {
        @JavascriptInterface public String version() { return String.valueOf(BuildConfig.VERSION_CODE); }

        /** Höhe von Status- und Navigationsleiste in CSS-Pixeln, "oben,unten". */
        @JavascriptInterface public String rand() { return raender; }

        @JavascriptInterface public void lage(boolean an) { runOnUiThread(() -> { weiser = an; sensor(an); }); }

        @JavascriptInterface public void wach(boolean an) {
            runOnUiThread(() -> { if (an) getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); else getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON); });
        }

        @JavascriptInterface public void oeffnen(String url) { runOnUiThread(() -> extern(Uri.parse(url))); }

        @JavascriptInterface public void text(String t) {
            Intent i = new Intent(Intent.ACTION_SEND).setType("text/plain").putExtra(Intent.EXTRA_TEXT, t);
            runOnUiThread(() -> startActivity(Intent.createChooser(i, null)));
        }

        @JavascriptInterface public void datei(String name, String art, String b64) {
            File f = new File(new File(getCacheDir(), "teilen"), new File(name).getName());
            f.getParentFile().mkdirs();
            File[] alt = f.getParentFile().listFiles();
            if (alt != null) for (File a : alt) a.delete();
            try (FileOutputStream o = new FileOutputStream(f)) { o.write(Base64.decode(b64, Base64.DEFAULT)); } catch (IOException e) { return; }
            Uri u = new Uri.Builder().scheme("content").authority(getPackageName() + ".teilen").appendPath(f.getName()).build();
            Intent i = new Intent(Intent.ACTION_SEND).setType(art).putExtra(Intent.EXTRA_STREAM, u).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION);
            i.setClipData(ClipData.newRawUri(null, u));
            runOnUiThread(() -> startActivity(Intent.createChooser(i, null).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)));
        }

        @JavascriptInterface public void erinnern(int min) {
            Erinnerung.daten(MainActivity.this).edit().putInt("min", min).apply();
            Erinnerung.stellen(MainActivity.this);
            if (min >= 0 && Build.VERSION.SDK_INT >= 33 && !darf(Manifest.permission.POST_NOTIFICATIONS))
                runOnUiThread(() -> requestPermissions(new String[] {Manifest.permission.POST_NOTIFICATIONS}, MITTEILUNG));
        }

        @JavascriptInterface public void gemerkt(String tag) { Erinnerung.daten(MainActivity.this).edit().putString("gemerkt", tag).apply(); }
    }

    private void sensor(boolean an) {
        sensoren.unregisterListener(this);
        Sensor s = an ? sensoren.getDefaultSensor(Sensor.TYPE_ROTATION_VECTOR) : null;
        if (s != null) sensoren.registerListener(this, s, SensorManager.SENSOR_DELAY_GAME);
    }

    @Override public void onSensorChanged(SensorEvent e) {
        long t = System.currentTimeMillis();
        if (t - letzte < 28) return;
        letzte = t;
        float[] m = new float[9];
        SensorManager.getRotationMatrixFromVector(m, e.values);
        StringBuilder o = new StringBuilder("window.__lage&&__lage(");
        for (int i = 0; i < 9; i++) o.append(i > 0 ? "," : "").append(String.format(Locale.ROOT, "%.5f", m[i]));
        web.evaluateJavascript(o.append(")").toString(), null);
    }

    @Override public void onAccuracyChanged(Sensor s, int a) { }

    @Override protected void onResume() { super.onResume(); web.onResume(); if (weiser) sensor(true); }

    @Override protected void onPause() { sensor(false); web.onPause(); super.onPause(); }

    @Override protected void onDestroy() { rahmen.removeAllViews(); web.destroy(); super.onDestroy(); }

    @Override public void onBackPressed() {
        web.evaluateJavascript("!!(window.__zurueck&&__zurueck())", r -> { if (!"true".equals(r)) moveTaskToBack(true); });
    }
}
