import JSZip from 'jszip';
import { FIREBASE_PUBLIC_CONFIG } from '../firebase';
import type { AutoClickProfile } from '../types';

export interface AndroidSourceFile {
  path: string;
  label: string;
  content: string;
}

export interface CompactSyncPayload {
  i: number; // intervalMs
  n: number; // totalClicks (cycles)
  s: number; // startDelayMs
  o: number; // offsetAfterQrMs
  j: number; // randomJitterPx
  w: number; // screenWidth
  h: number; // screenHeight
  p: [number, number, number, number][]; // [xPx, yPx, holdMs, afterDelayMs]
}

export function buildCompactSyncPayload(
  profile: AutoClickProfile,
  effectiveIntervalMs: number,
  effectiveTotalClicks: number
): CompactSyncPayload {
  return {
    i: Math.max(200, Math.round(effectiveIntervalMs)),
    n: Math.max(1, Math.round(effectiveTotalClicks)),
    s: Math.max(0, Math.round(profile.startDelayMs)),
    o: Math.max(0, Math.round(profile.offsetAfterQrMs)),
    j: Math.max(0, Math.round(profile.randomJitterPx)),
    w: profile.screenWidth,
    h: profile.screenHeight,
    p: profile.points.map((pt) => [
      Math.round((pt.xPercent / 100) * profile.screenWidth),
      Math.round((pt.yPercent / 100) * profile.screenHeight),
      Math.max(25, Math.round(pt.holdMs)),
      Math.max(0, Math.round(pt.afterDelayMs)),
    ]),
  };
}

function escapeKotlinString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\$/g, '\\$');
}

export function getAndroidProjectFiles(
  profile: AutoClickProfile,
  effectiveIntervalMs: number,
  effectiveTotalClicks: number,
  syncChannelId = ''
): AndroidSourceFile[] {
  const payload = buildCompactSyncPayload(
    profile,
    effectiveIntervalMs,
    effectiveTotalClicks
  );

  const safeProjectId = escapeKotlinString(FIREBASE_PUBLIC_CONFIG.projectId);
  const safeDatabaseId = escapeKotlinString(
    FIREBASE_PUBLIC_CONFIG.firestoreDatabaseId
  );
  const safeApiKey = escapeKotlinString(FIREBASE_PUBLIC_CONFIG.apiKey);
  const safeChannelId = escapeKotlinString(syncChannelId.trim());

  const kotlinPointsLiteral = profile.points
    .map((pt) => {
      const xPx = Math.round((pt.xPercent / 100) * profile.screenWidth);
      const yPx = Math.round((pt.yPercent / 100) * profile.screenHeight);
      const safeLabel = escapeKotlinString(pt.label);
      return `            TapPoint(label = "${safeLabel}", x = ${xPx}f, y = ${yPx}f, holdMs = ${Math.max(25, Math.round(pt.holdMs))}L, afterDelayMs = ${Math.max(0, Math.round(pt.afterDelayMs))}L)`;
    })
    .join(',\n');

  const settingsGradle = `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        mavenCentral()
    }
}
rootProject.name = "QRBatchAutoClick"
include(":app")
`;

  const rootBuildGradle = `plugins {
    id("com.android.application") version "8.5.2" apply false
    id("org.jetbrains.kotlin.android") version "1.9.24" apply false
}
`;

  const gradleProperties = `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
android.useAndroidX=true
kotlin.code.style=official
android.nonTransitiveRClass=true
`;

  const appBuildGradle = `plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

android {
    namespace = "com.qrbatch.autoclick"
    compileSdk = 34

    defaultConfig {
        applicationId = "com.qrbatch.autoclick"
        minSdk = 26
        targetSdk = 34
        versionCode = 2
        versionName = "1.1.0"
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions {
        jvmTarget = "17"
    }
}

dependencies {
    implementation("androidx.core:core-ktx:1.13.1")
    implementation("androidx.appcompat:appcompat:1.7.0")
    implementation("com.google.android.material:material:1.12.0")
}
`;

  const manifestXml = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher_round"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.QRBatchAutoClick">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:label="@string/app_name">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
        </activity>

        <service
            android:name=".AutoClickAccessibilityService"
            android:exported="false"
            android:label="@string/accessibility_service_label"
            android:permission="android.permission.BIND_ACCESSIBILITY_SERVICE">
            <intent-filter>
                <action android:name="android.accessibilityservice.AccessibilityService" />
            </intent-filter>
            <meta-data
                android:name="android.accessibilityservice"
                android:resource="@xml/accessibility_service_config" />
        </service>

        <service
            android:name=".FloatingControlService"
            android:exported="false"
            android:foregroundServiceType="specialUse">
            <property
                android:name="android.app.PROPERTY_SPECIAL_USE_FGS_SUBTYPE"
                android:value="Floating touch overlay for QRBatch Auto Clicker" />
        </service>

    </application>
</manifest>
`;

  const accessibilityConfigXml = `<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeWindowStateChanged"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:accessibilityFlags="flagDefault"
    android:canPerformGestures="true"
    android:description="@string/accessibility_service_desc"
    android:notificationTimeout="100" />
`;

  const stringsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">QRBatch Auto Click</string>
    <string name="accessibility_service_label">QRBatch Auto Click Service</string>
    <string name="accessibility_service_desc">Tự động chạm theo nhịp đồng bộ với trình chạy mã QR QRBatch.</string>
</resources>
`;

  const themesXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.QRBatchAutoClick" parent="Theme.MaterialComponents.DayNight.NoActionBar">
        <item name="colorPrimary">#1D4ED8</item>
        <item name="colorPrimaryVariant">#1E40AF</item>
        <item name="colorOnPrimary">#FFFFFF</item>
        <item name="android:statusBarColor">#1D4ED8</item>
    </style>
</resources>
`;

  const icLauncherBgXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#1D4ED8"
        android:pathData="M0,0h108v108h-108z" />
</vector>
`;

  const icLauncherFgXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="108dp"
    android:height="108dp"
    android:viewportWidth="108"
    android:viewportHeight="108">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M30,30h16v16h-16zM34,34v8h8v-8zM62,30h16v16h-16zM66,34v8h8v-8zM30,62h16v16h-16zM34,66v8h8v-8z" />
    <path
        android:fillColor="#93C5FD"
        android:pathData="M62,62h6v6h-6zM72,62h6v6h-6zM62,72h6v6h-6zM72,72h6v6h-6z" />
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M54,44a10,10 0 1,0 0,20a10,10 0 1,0 0,-20zM54,49a5,5 0 1,1 0,10a5,5 0 1,1 0,-10z" />
</vector>
`;

  const icLauncherAdaptiveXml = `<?xml version="1.0" encoding="utf-8"?>
<adaptive-icon xmlns:android="http://schemas.android.com/apk/res/android">
    <background android:drawable="@drawable/ic_launcher_background" />
    <foreground android:drawable="@drawable/ic_launcher_foreground" />
</adaptive-icon>
`;

  const autoClickConfigKt = `package com.qrbatch.autoclick

import org.json.JSONObject

data class TapPoint(
    val label: String,
    var x: Float,
    var y: Float,
    val holdMs: Long = 60L,
    val afterDelayMs: Long = 0L
)

data class AutoClickConfig(
    var intervalMs: Long = ${payload.i}L,
    var totalCycles: Int = ${payload.n},
    var startDelayMs: Long = ${payload.s}L,
    var offsetAfterQrMs: Long = ${payload.o}L,
    var randomJitterPx: Int = ${payload.j},
    val points: MutableList<TapPoint> = mutableListOf(
${kotlinPointsLiteral}
    )
) {
    companion object {
        @Volatile
        var current: AutoClickConfig = AutoClickConfig()

        fun applyFromJson(jsonText: String, keepLocalPoints: Boolean = false): Boolean {
            return try {
                val obj = JSONObject(jsonText.trim())
                val nextPoints = mutableListOf<TapPoint>()
                if (!keepLocalPoints) {
                    val arr = obj.optJSONArray("p")
                    if (arr != null) {
                        for (idx in 0 until arr.length()) {
                            val tuple = arr.optJSONArray(idx) ?: continue
                            if (tuple.length() >= 2) {
                                nextPoints.add(
                                    TapPoint(
                                        label = "Điểm \${idx + 1}",
                                        x = tuple.optDouble(0, 540.0).toFloat(),
                                        y = tuple.optDouble(1, 1800.0).toFloat(),
                                        holdMs = tuple.optLong(2, 60L).coerceAtLeast(25L),
                                        afterDelayMs = tuple.optLong(3, 0L).coerceAtLeast(0L)
                                    )
                                )
                            }
                        }
                    }
                }
                current = AutoClickConfig(
                    intervalMs = obj.optLong("i", current.intervalMs).coerceAtLeast(200L),
                    totalCycles = obj.optInt("n", current.totalCycles).coerceAtLeast(1),
                    startDelayMs = obj.optLong("s", current.startDelayMs).coerceAtLeast(0L),
                    offsetAfterQrMs = obj.optLong("o", current.offsetAfterQrMs).coerceAtLeast(0L),
                    randomJitterPx = obj.optInt("j", current.randomJitterPx).coerceAtLeast(0),
                    points = if (!keepLocalPoints && nextPoints.isNotEmpty()) nextPoints else current.points
                )
                true
            } catch (_: Exception) {
                false
            }
        }
    }
}
`;

  const firebaseSyncClientKt = `package com.qrbatch.autoclick

import android.content.Context
import android.os.Handler
import android.os.Looper
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.concurrent.Executors

object FirebaseSyncClient {

    private const val PREFS_NAME = "qrbatch_firebase_sync_prefs"
    private const val KEY_CHANNEL_ID = "sync_channel_id"
    private const val KEY_AUTO_SYNC = "auto_sync_enabled"
    private const val KEY_KEEP_POINTS = "keep_local_points"
    private const val KEY_LAST_UPDATE_TIME = "last_update_time"

    private const val PROJECT_ID = "${safeProjectId}"
    private const val DATABASE_ID = "${safeDatabaseId}"
    private const val API_KEY = "${safeApiKey}"
    const val DEFAULT_CHANNEL_ID = "${safeChannelId}"

    private val executor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

    data class SyncResult(
        val success: Boolean,
        val changed: Boolean,
        val productCount: Int = 0,
        val syncedAtLabel: String = "",
        val message: String = ""
    )

    fun getChannelId(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getString(KEY_CHANNEL_ID, DEFAULT_CHANNEL_ID).orEmpty().trim()
    }

    fun saveChannelId(context: Context, channelId: String) {
        val cleaned = channelId.trim()
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val prev = prefs.getString(KEY_CHANNEL_ID, "").orEmpty()
        val editor = prefs.edit().putString(KEY_CHANNEL_ID, cleaned)
        if (prev != cleaned) {
            editor.remove(KEY_LAST_UPDATE_TIME)
        }
        editor.apply()
    }

    fun isAutoSyncEnabled(context: Context): Boolean {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getBoolean(KEY_AUTO_SYNC, true)
    }

    fun setAutoSyncEnabled(context: Context, enabled: Boolean) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_AUTO_SYNC, enabled)
            .apply()
    }

    fun isKeepLocalPoints(context: Context): Boolean {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getBoolean(KEY_KEEP_POINTS, false)
    }

    fun setKeepLocalPoints(context: Context, keep: Boolean) {
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_KEEP_POINTS, keep)
            .apply()
    }

    fun fetchLatest(
        context: Context,
        forceApply: Boolean,
        onResult: (SyncResult) -> Unit
    ) {
        val appCtx = context.applicationContext
        val channelId = getChannelId(appCtx)
        if (channelId.length < 16) {
            mainHandler.post {
                onResult(
                    SyncResult(
                        success = false,
                        changed = false,
                        message = "Chưa có Mã kênh đồng bộ hợp lệ. Hãy đăng nhập Google trên web QRBatch rồi chép Mã kênh vào đây."
                    )
                )
            }
            return
        }

        executor.execute {
            val result = performHttpFetch(appCtx, channelId, forceApply)
            mainHandler.post { onResult(result) }
        }
    }

    private fun performHttpFetch(
        context: Context,
        channelId: String,
        forceApply: Boolean
    ): SyncResult {
        var conn: HttpURLConnection? = null
        return try {
            val encodedChannel = URLEncoder.encode(channelId, "UTF-8")
            val encodedDb = URLEncoder.encode(DATABASE_ID, "UTF-8")
            val encodedKey = URLEncoder.encode(API_KEY, "UTF-8")
            val urlStr =
                "https://firestore.googleapis.com/v1/projects/\$PROJECT_ID/databases/\$encodedDb/documents/syncChannels/\$encodedChannel?key=\$encodedKey"

            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 6000
                readTimeout = 6000
                setRequestProperty("Accept", "application/json")
            }

            val code = conn.responseCode
            if (code == 404) {
                return SyncResult(
                    success = false,
                    changed = false,
                    message = "Chưa tìm thấy kênh này trên Firebase. Hãy mở web QRBatch và bấm Đồng bộ lên Firebase."
                )
            }
            if (code != 200) {
                return SyncResult(
                    success = false,
                    changed = false,
                    message = "Không thể đọc Firebase (HTTP \$code)."
                )
            }

            val body = conn.inputStream.bufferedReader().use { it.readText() }
            val root = JSONObject(body)
            val updateTime = root.optString("updateTime", "")
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val lastSeen = prefs.getString(KEY_LAST_UPDATE_TIME, "").orEmpty()

            val fields = root.optJSONObject("fields")
                ?: return SyncResult(
                    success = false,
                    changed = false,
                    message = "Dữ liệu Firebase trống."
                )

            val productCount = readInt(fields, "productCount", 0)
            val timeLabel = SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date())

            if (!forceApply && updateTime.isNotEmpty() && updateTime == lastSeen) {
                return SyncResult(
                    success = true,
                    changed = false,
                    productCount = productCount,
                    syncedAtLabel = timeLabel,
                    message = "Đã khớp bản mới nhất trên Firebase"
                )
            }

            val intervalMs = readLong(fields, "intervalMs", AutoClickConfig.current.intervalMs).coerceAtLeast(200L)
            val totalClicks = readInt(fields, "totalClicks", AutoClickConfig.current.totalCycles).coerceAtLeast(1)
            val startDelayMs = readLong(fields, "startDelayMs", AutoClickConfig.current.startDelayMs).coerceAtLeast(0L)
            val offsetAfterQrMs = readLong(fields, "offsetAfterQrMs", AutoClickConfig.current.offsetAfterQrMs).coerceAtLeast(0L)
            val randomJitterPx = readInt(fields, "randomJitterPx", AutoClickConfig.current.randomJitterPx).coerceAtLeast(0)

            val keepLocalPoints = isKeepLocalPoints(context)
            val nextPoints = mutableListOf<TapPoint>()
            if (!keepLocalPoints) {
                val metrics = context.resources.displayMetrics
                val screenW = metrics.widthPixels.toFloat().coerceAtLeast(320f)
                val screenH = metrics.heightPixels.toFloat().coerceAtLeast(480f)
                val arrValues = fields
                    .optJSONObject("points")
                    ?.optJSONObject("arrayValue")
                    ?.optJSONArray("values")

                if (arrValues != null) {
                    for (i in 0 until arrValues.length()) {
                        val ptFields = arrValues
                            .optJSONObject(i)
                            ?.optJSONObject("mapValue")
                            ?.optJSONObject("fields") ?: continue

                        val label = readString(ptFields, "label", "Điểm \${i + 1}")
                        val xPct = readDouble(ptFields, "xPercent", 50.0).coerceIn(2.0, 98.0)
                        val yPct = readDouble(ptFields, "yPercent", 85.0).coerceIn(2.0, 98.0)
                        val holdMs = readLong(ptFields, "holdMs", 60L).coerceAtLeast(25L)
                        val afterDelayMs = readLong(ptFields, "afterDelayMs", 0L).coerceAtLeast(0L)

                        nextPoints.add(
                            TapPoint(
                                label = label,
                                x = (xPct / 100.0 * screenW).toFloat(),
                                y = (yPct / 100.0 * screenH).toFloat(),
                                holdMs = holdMs,
                                afterDelayMs = afterDelayMs
                            )
                        )
                    }
                }
            }

            AutoClickConfig.current = AutoClickConfig(
                intervalMs = intervalMs,
                totalCycles = totalClicks,
                startDelayMs = startDelayMs,
                offsetAfterQrMs = offsetAfterQrMs,
                randomJitterPx = randomJitterPx,
                points = if (!keepLocalPoints && nextPoints.isNotEmpty()) nextPoints else AutoClickConfig.current.points
            )

            if (updateTime.isNotEmpty()) {
                prefs.edit().putString(KEY_LAST_UPDATE_TIME, updateTime).apply()
            }

            SyncResult(
                success = true,
                changed = true,
                productCount = productCount,
                syncedAtLabel = timeLabel,
                message = "Đã cập nhật từ Firebase lúc \$timeLabel"
            )
        } catch (e: Exception) {
            SyncResult(
                success = false,
                changed = false,
                message = "Lỗi kết nối mạng: \${e.message ?: "Không xác định"}"
            )
        } finally {
            conn?.disconnect()
        }
    }

    private fun readInt(fields: JSONObject, key: String, fallback: Int): Int {
        val obj = fields.optJSONObject(key) ?: return fallback
        if (obj.has("integerValue")) {
            return obj.optString("integerValue").toIntOrNull() ?: fallback
        }
        if (obj.has("doubleValue")) {
            return obj.optDouble("doubleValue", fallback.toDouble()).toInt()
        }
        return fallback
    }

    private fun readLong(fields: JSONObject, key: String, fallback: Long): Long {
        val obj = fields.optJSONObject(key) ?: return fallback
        if (obj.has("integerValue")) {
            return obj.optString("integerValue").toLongOrNull() ?: fallback
        }
        if (obj.has("doubleValue")) {
            return obj.optDouble("doubleValue", fallback.toDouble()).toLong()
        }
        return fallback
    }

    private fun readDouble(fields: JSONObject, key: String, fallback: Double): Double {
        val obj = fields.optJSONObject(key) ?: return fallback
        if (obj.has("doubleValue")) {
            return obj.optDouble("doubleValue", fallback)
        }
        if (obj.has("integerValue")) {
            return obj.optString("integerValue").toDoubleOrNull() ?: fallback
        }
        return fallback
    }

    private fun readString(fields: JSONObject, key: String, fallback: String): String {
        val obj = fields.optJSONObject(key) ?: return fallback
        val str = obj.optString("stringValue", "")
        return if (str.isNotEmpty()) str else fallback
    }
}
`;

  const accessibilityServiceKt = `package com.qrbatch.autoclick

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.graphics.Path
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import kotlin.random.Random

class AutoClickAccessibilityService : AccessibilityService() {

    private val handler = Handler(Looper.getMainLooper())
    private var isRunning = false
    private var completedCycles = 0

    interface StatusListener {
        fun onProgress(running: Boolean, completed: Int, total: Int)
    }

    companion object {
        @Volatile
        var instance: AutoClickAccessibilityService? = null
            private set

        var statusListener: StatusListener? = null
    }

    override fun onServiceConnected() {
        super.onServiceConnected()
        instance = this
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        // Gesture-only automation; no event snooping needed.
    }

    override fun onInterrupt() {
        stopClicking()
    }

    override fun onDestroy() {
        stopClicking()
        if (instance === this) instance = null
        super.onDestroy()
    }

    fun isClicking(): Boolean = isRunning

    fun startClicking() {
        val cfg = AutoClickConfig.current
        if (cfg.points.isEmpty()) return

        stopClicking()
        isRunning = true
        completedCycles = 0
        notifyListener()

        val initialWait = cfg.startDelayMs + cfg.offsetAfterQrMs
        handler.postDelayed({ runCycle() }, initialWait)
    }

    fun stopClicking() {
        isRunning = false
        handler.removeCallbacksAndMessages(null)
        notifyListener()
    }

    private fun runCycle() {
        if (!isRunning) return
        val cfg = AutoClickConfig.current
        if (completedCycles >= cfg.totalCycles) {
            stopClicking()
            return
        }

        val cycleStartMs = System.currentTimeMillis()
        executePointSequence(cfg, 0, cycleStartMs)
    }

    private fun executePointSequence(
        cfg: AutoClickConfig,
        pointIdx: Int,
        cycleStartMs: Long
    ) {
        if (!isRunning) return
        if (pointIdx >= cfg.points.size) {
            completedCycles++
            notifyListener()
            if (completedCycles >= cfg.totalCycles) {
                stopClicking()
                return
            }
            val elapsed = System.currentTimeMillis() - cycleStartMs
            val waitRemaining = (cfg.intervalMs - elapsed).coerceAtLeast(50L)
            handler.postDelayed({ runCycle() }, waitRemaining)
            return
        }

        val pt = cfg.points[pointIdx]
        val jitter = cfg.randomJitterPx
        val dx = if (jitter > 0) Random.nextInt(-jitter, jitter + 1) else 0
        val dy = if (jitter > 0) Random.nextInt(-jitter, jitter + 1) else 0
        val targetX = (pt.x + dx).coerceAtLeast(1f)
        val targetY = (pt.y + dy).coerceAtLeast(1f)

        performTap(targetX, targetY, pt.holdMs) {
            if (!isRunning) return@performTap
            handler.postDelayed(
                { executePointSequence(cfg, pointIdx + 1, cycleStartMs) },
                pt.afterDelayMs
            )
        }
    }

    private fun performTap(x: Float, y: Float, holdMs: Long, onDone: () -> Unit) {
        val path = Path().apply { moveTo(x, y) }
        val stroke = GestureDescription.StrokeDescription(path, 0L, holdMs.coerceAtLeast(25L))
        val gesture = GestureDescription.Builder().addStroke(stroke).build()

        val dispatched = dispatchGesture(
            gesture,
            object : GestureResultCallback() {
                override fun onCompleted(gestureDescription: GestureDescription?) {
                    onDone()
                }

                override fun onCancelled(gestureDescription: GestureDescription?) {
                    onDone()
                }
            },
            null
        )

        if (!dispatched) {
            onDone()
        }
    }

    private fun notifyListener() {
        val total = AutoClickConfig.current.totalCycles
        handler.post {
            statusListener?.onProgress(isRunning, completedCycles, total)
        }
    }
}
`;

  const floatingServiceKt = `package com.qrbatch.autoclick

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.PixelFormat
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Build
import android.os.IBinder
import android.view.Gravity
import android.view.MotionEvent
import android.view.View
import android.view.WindowManager
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast

class FloatingControlService : Service(), AutoClickAccessibilityService.StatusListener {

    companion object {
        @Volatile
        var isOverlayActive: Boolean = false
            private set
    }

    private lateinit var windowManager: WindowManager
    private var controlBar: LinearLayout? = null
    private var statusText: TextView? = null
    private var playPauseBtn: TextView? = null
    private var toggleVisBtn: TextView? = null
    private var markersVisible = true

    private data class MarkerEntry(
        val view: TargetMarkerView,
        val params: WindowManager.LayoutParams,
        val point: TapPoint
    )

    private val markers = mutableListOf<MarkerEntry>()

    override fun onCreate() {
        super.onCreate()
        isOverlayActive = true
        windowManager = getSystemService(WINDOW_SERVICE) as WindowManager
        startForegroundNotification()
        rebuildMarkers()
        createControlBar()
        AutoClickAccessibilityService.statusListener = this
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        isOverlayActive = false
        AutoClickAccessibilityService.instance?.stopClicking()
        AutoClickAccessibilityService.statusListener = null
        controlBar?.let { runCatching { windowManager.removeView(it) } }
        clearMarkers()
        super.onDestroy()
    }

    override fun onProgress(running: Boolean, completed: Int, total: Int) {
        statusText?.text = "\$completed/\$total"
        playPauseBtn?.apply {
            text = if (running) "Dừng" else "Chạy"
            background = makeRoundedBg(
                colorHex = if (running) "#D97706" else "#2563EB",
                radiusDp = 10f
            )
        }
        setMarkersClickThrough(running)
    }

    private fun setMarkersClickThrough(clickThrough: Boolean) {
        markers.forEach { entry ->
            entry.params.flags = if (clickThrough) {
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                    WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
            } else {
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
            }
            entry.view.alpha = if (clickThrough) 0.45f else 1f
            runCatching { windowManager.updateViewLayout(entry.view, entry.params) }
        }
    }

    private fun startForegroundNotification() {
        val channelId = "qrbatch_autoclick_overlay"
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val channel = NotificationChannel(
                channelId,
                "QRBatch Auto Click",
                NotificationManager.IMPORTANCE_LOW
            )
            val nm = getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(channel)
        }
        val builder = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            Notification.Builder(this, channelId)
        } else {
            @Suppress("DEPRECATION")
            Notification.Builder(this)
        }
        val notification = builder
            .setContentTitle("QRBatch Auto Click đang bật")
            .setContentText("Kéo tâm ngắm tới nút cần chạm rồi nhấn Chạy.")
            .setSmallIcon(android.R.drawable.ic_menu_mylocation)
            .build()
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            startForeground(
                1001,
                notification,
                ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
            )
        } else {
            startForeground(1001, notification)
        }
    }

    private fun dp(value: Float): Int = (value * resources.displayMetrics.density).toInt()

    private fun makeRoundedBg(
        colorHex: String,
        radiusDp: Float,
        strokeHex: String? = null
    ): GradientDrawable {
        return GradientDrawable().apply {
            setColor(Color.parseColor(colorHex))
            cornerRadius = radiusDp * resources.displayMetrics.density
            if (strokeHex != null) {
                setStroke(dp(1f).coerceAtLeast(1), Color.parseColor(strokeHex))
            }
        }
    }

    private fun makeDockButton(
        label: String,
        bgHex: String,
        textHex: String = "#FFFFFF",
        onClick: () -> Unit
    ): TextView {
        return TextView(this).apply {
            text = label
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(textHex))
            gravity = Gravity.CENTER
            background = makeRoundedBg(bgHex, 10f)
            setPadding(dp(10f), dp(7f), dp(10f), dp(7f))
            val lp = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                setMargins(dp(4f), 0, 0, 0)
            }
            layoutParams = lp
            setOnClickListener { onClick() }
        }
    }

    private fun createControlBar() {
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(10f), dp(7f), dp(8f), dp(7f))
            elevation = dp(8f).toFloat()
            background = makeRoundedBg("#F20F172A", 16f, "#334155")
        }

        val grip = TextView(this).apply {
            text = "⋮⋮"
            textSize = 14f
            setTextColor(Color.parseColor("#94A3B8"))
            setPadding(dp(2f), 0, dp(8f), 0)
        }

        val status = TextView(this).apply {
            text = "0/\${AutoClickConfig.current.totalCycles}"
            textSize = 12.5f
            typeface = Typeface.MONOSPACE
            setTextColor(Color.parseColor("#F8FAFC"))
            setPadding(0, 0, dp(6f), 0)
        }
        statusText = status

        val toggleBtn = makeDockButton("Chạy", "#2563EB") {
            val svc = AutoClickAccessibilityService.instance
            if (svc == null) {
                Toast.makeText(
                    this@FloatingControlService,
                    "Hãy bật Dịch vụ Trợ năng cho QRBatch Auto Click trước.",
                    Toast.LENGTH_SHORT
                ).show()
                return@makeDockButton
            }
            if (svc.isClicking()) {
                svc.stopClicking()
            } else {
                syncMarkerCoordinates()
                svc.startClicking()
            }
        }
        playPauseBtn = toggleBtn

        val syncBtn = makeDockButton("↻", "#1E293B", "#93C5FD") {
            if (AutoClickAccessibilityService.instance?.isClicking() == true) return@makeDockButton
            FirebaseSyncClient.fetchLatest(this@FloatingControlService, forceApply = true) { res ->
                if (res.success) {
                    statusText?.text = "0/\${AutoClickConfig.current.totalCycles}"
                    if (!FirebaseSyncClient.isKeepLocalPoints(this@FloatingControlService)) {
                        rebuildMarkers()
                    }
                    Toast.makeText(
                        this@FloatingControlService,
                        "Đã lấy Firebase: \${AutoClickConfig.current.intervalMs}ms · \${AutoClickConfig.current.totalCycles} lượt",
                        Toast.LENGTH_SHORT
                    ).show()
                } else {
                    Toast.makeText(
                        this@FloatingControlService,
                        res.message,
                        Toast.LENGTH_SHORT
                    ).show()
                }
            }
        }

        val addBtn = makeDockButton("+", "#1E293B", "#E2E8F0") {
            if (AutoClickAccessibilityService.instance?.isClicking() == true) return@makeDockButton
            val metrics = resources.displayMetrics
            val idx = AutoClickConfig.current.points.size + 1
            AutoClickConfig.current.points.add(
                TapPoint(
                    label = "Điểm \$idx",
                    x = metrics.widthPixels * 0.5f,
                    y = (metrics.heightPixels * 0.55f + (idx - 1) * dp(36f)).coerceAtMost(metrics.heightPixels * 0.85f)
                )
            )
            rebuildMarkers()
        }

        val removeBtn = makeDockButton("−", "#1E293B", "#E2E8F0") {
            if (AutoClickAccessibilityService.instance?.isClicking() == true) return@makeDockButton
            if (AutoClickConfig.current.points.size > 1) {
                AutoClickConfig.current.points.removeAt(AutoClickConfig.current.points.lastIndex)
                rebuildMarkers()
            }
        }

        val hideBtn = makeDockButton("Ẩn", "#1E293B", "#CBD5E1") {
            markersVisible = !markersVisible
            toggleVisBtn?.text = if (markersVisible) "Ẩn" else "Hiện"
            markers.forEach { entry ->
                entry.view.visibility = if (markersVisible) View.VISIBLE else View.GONE
            }
        }
        toggleVisBtn = hideBtn

        val closeBtn = makeDockButton("✕", "#334155", "#F8FAFC") {
            stopSelf()
        }

        container.addView(grip)
        container.addView(status)
        container.addView(toggleBtn)
        container.addView(syncBtn)
        container.addView(addBtn)
        container.addView(removeBtn)
        container.addView(hideBtn)
        container.addView(closeBtn)

        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = dp(12f)
            y = dp(110f)
        }

        attachDragListener(container, params)
        windowManager.addView(container, params)
        controlBar = container
    }

    private fun clearMarkers() {
        markers.forEach { entry -> runCatching { windowManager.removeView(entry.view) } }
        markers.clear()
    }

    private fun rebuildMarkers() {
        clearMarkers()
        val sizePx = dp(46f)
        val isRunningNow = AutoClickAccessibilityService.instance?.isClicking() == true

        AutoClickConfig.current.points.forEachIndexed { idx, point ->
            val marker = TargetMarkerView(this, idx + 1).apply {
                visibility = if (markersVisible) View.VISIBLE else View.GONE
                alpha = if (isRunningNow) 0.45f else 1f
            }

            val params = WindowManager.LayoutParams(
                sizePx,
                sizePx,
                WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
                if (isRunningNow) {
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                        WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE
                } else {
                    WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                },
                PixelFormat.TRANSLUCENT
            ).apply {
                gravity = Gravity.TOP or Gravity.START
                x = (point.x - sizePx / 2f).toInt().coerceAtLeast(0)
                y = (point.y - sizePx / 2f).toInt().coerceAtLeast(0)
            }

            attachDragListener(marker, params) {
                val loc = IntArray(2)
                marker.getLocationOnScreen(loc)
                point.x = loc[0] + sizePx / 2f
                point.y = loc[1] + sizePx / 2f
            }

            windowManager.addView(marker, params)
            markers.add(MarkerEntry(marker, params, point))
        }
    }

    private fun syncMarkerCoordinates() {
        val sizePx = dp(46f)
        markers.forEach { entry ->
            val loc = IntArray(2)
            entry.view.getLocationOnScreen(loc)
            if (loc[0] > 0 || loc[1] > 0) {
                entry.point.x = loc[0] + sizePx / 2f
                entry.point.y = loc[1] + sizePx / 2f
            }
        }
    }

    private fun attachDragListener(
        view: View,
        params: WindowManager.LayoutParams,
        onMoved: (() -> Unit)? = null
    ) {
        var initialX = 0
        var initialY = 0
        var touchX = 0f
        var touchY = 0f

        view.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = params.x
                    initialY = params.y
                    touchX = event.rawX
                    touchY = event.rawY
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    params.x = initialX + (event.rawX - touchX).toInt()
                    params.y = initialY + (event.rawY - touchY).toInt()
                    windowManager.updateViewLayout(view, params)
                    onMoved?.invoke()
                    true
                }
                else -> false
            }
        }
    }

    private class TargetMarkerView(
        context: Context,
        private val indexNum: Int
    ) : View(context) {
        private val fillPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#441D4ED8")
            style = Paint.Style.FILL
        }
        private val ringPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#2563EB")
            style = Paint.Style.STROKE
            strokeWidth = 2.5f * resources.displayMetrics.density
        }
        private val crossPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            style = Paint.Style.STROKE
            strokeWidth = 1.5f * resources.displayMetrics.density
        }
        private val badgePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#1D4ED8")
            style = Paint.Style.FILL
        }
        private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textAlign = Paint.Align.CENTER
            typeface = Typeface.DEFAULT_BOLD
            textSize = 11f * resources.displayMetrics.density
        }

        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            val cx = width / 2f
            val cy = height / 2f
            val r = (minOf(width, height) / 2f) - ringPaint.strokeWidth

            canvas.drawCircle(cx, cy, r, fillPaint)
            canvas.drawCircle(cx, cy, r, ringPaint)

            val arm = r * 0.45f
            canvas.drawLine(cx - arm, cy, cx + arm, cy, crossPaint)
            canvas.drawLine(cx, cy - arm, cx, cy + arm, crossPaint)

            val badgeR = 10f * resources.displayMetrics.density
            canvas.drawCircle(cx, cy, badgeR, badgePaint)
            val textY = cy - ((textPaint.descent() + textPaint.ascent()) / 2f)
            canvas.drawText(indexNum.toString(), cx, textY, textPaint)
        }
    }
}
`;

  const mainActivityKt = `package com.qrbatch.autoclick

import android.content.ClipboardManager
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.Editable
import android.text.InputType
import android.text.TextWatcher
import android.view.Gravity
import android.view.View
import android.widget.CheckBox
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity

class MainActivity : AppCompatActivity() {

    private lateinit var overlayBadge: TextView
    private lateinit var accBadge: TextView
    private lateinit var summaryLine: TextView
    private lateinit var pointsCountLabel: TextView
    private lateinit var launchBtn: TextView
    private lateinit var firebaseStatusText: TextView

    private lateinit var intervalInput: EditText
    private lateinit var totalInput: EditText
    private lateinit var delayInput: EditText
    private lateinit var offsetInput: EditText
    private lateinit var channelInput: EditText
    private lateinit var autoSyncCheck: CheckBox
    private lateinit var keepPointsCheck: CheckBox

    private val speedPresetViews = mutableListOf<Pair<Long, TextView>>()
    private val pollHandler = Handler(Looper.getMainLooper())
    private var isProgrammaticUpdate = false

    private val pollRunnable = object : Runnable {
        override fun run() {
            if (FirebaseSyncClient.isAutoSyncEnabled(this@MainActivity)) {
                triggerFirebaseSync(forceApply = false, showToast = false)
            }
            pollHandler.postDelayed(this, 4000L)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        val rootLayout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#F1F5F9"))
        }

        // Top App Bar
        val header = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#0F172A"))
            setPadding(dp(20f), dp(22f), dp(20f), dp(20f))
        }
        header.addView(TextView(this).apply {
            text = "QRBatch Auto Click"
            textSize = 21f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.WHITE)
        })
        header.addView(TextView(this).apply {
            text = "Tự động lấy dữ liệu Firebase từ web QRBatch & tùy chỉnh trực tiếp"
            textSize = 12.5f
            setTextColor(Color.parseColor("#94A3B8"))
            setPadding(0, dp(4f), 0, 0)
        })

        // Scrollable Body
        val scrollView = ScrollView(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
            isVerticalScrollBarEnabled = false
        }

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16f), dp(16f), dp(16f), dp(20f))
        }

        // Card 1: Permissions & Restricted Settings Unlock
        val permCard = makeCard("1. Cấp quyền hoạt động")
        overlayBadge = makeStatusText()
        accBadge = makeStatusText()

        permCard.addView(
            makePermissionRow(
                title = "Hiển thị trên ứng dụng khác",
                badge = overlayBadge,
                actionLabel = "Cấp quyền"
            ) {
                startActivity(
                    Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:\$packageName")
                    )
                )
            }
        )

        permCard.addView(makeDivider())

        permCard.addView(
            makePermissionRow(
                title = "Dịch vụ Trợ năng (Accessibility)",
                badge = accBadge,
                actionLabel = "Bật ngay"
            ) {
                startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
            }
        )

        permCard.addView(makeDivider())

        val restrictedBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg("#FFFBEB", 10f, "#FDE68A")
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(4f) }
        }
        restrictedBox.addView(TextView(this).apply {
            text = "Bị báo “Ứng dụng bị từ chối cấp quyền” trên Android 13+/Xiaomi?"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#92400E"))
        })
        restrictedBox.addView(TextView(this).apply {
            text = "Bấm nút dưới để mở Thông tin ứng dụng → chạm dấu 3 chấm (⋮) góc phải hoặc cuộn xuống cuối → bật “Cho phép cài đặt bị hạn chế”, sau đó quay lại bật Trợ năng."
            textSize = 11.5f
            setTextColor(Color.parseColor("#78350F"))
            setPadding(0, dp(4f), 0, dp(8f))
            setLineSpacing(dp(2f).toFloat(), 1f)
        })
        restrictedBox.addView(
            makeOutlineButton("Mở Thông tin ứng dụng để mở khóa", "#B45309", "#F59E0B") {
                val intent = Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:\$packageName")
                )
                startActivity(intent)
            }
        )
        permCard.addView(restrictedBox)
        content.addView(permCard)

        // Card 2: Firebase Cloud Auto-Sync
        val syncCard = makeCard("2. Đồng bộ Firebase tự động")

        firebaseStatusText = TextView(this).apply {
            text = "Đang chờ đồng bộ từ Firebase..."
            textSize = 12f
            setTextColor(Color.parseColor("#475569"))
            setPadding(0, 0, 0, dp(8f))
        }
        syncCard.addView(firebaseStatusText)

        syncCard.addView(TextView(this).apply {
            text = "Mã kênh đồng bộ (lấy từ tab Auto Click trên web QRBatch)"
            textSize = 11.5f
            setTextColor(Color.parseColor("#475569"))
            setPadding(0, 0, 0, dp(4f))
        })

        channelInput = EditText(this).apply {
            setText(FirebaseSyncClient.getChannelId(this@MainActivity))
            hint = "qrb_xxxxxxxxxxxxxxxxxxxx"
            textSize = 13f
            typeface = Typeface.MONOSPACE
            isSingleLine = true
            setTextColor(Color.parseColor("#0F172A"))
            setHintTextColor(Color.parseColor("#94A3B8"))
            background = makeRoundedBg("#F8FAFC", 10f, "#CBD5E1")
            setPadding(dp(12f), dp(9f), dp(12f), dp(9f))
            addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
                override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
                override fun afterTextChanged(s: Editable?) {
                    FirebaseSyncClient.saveChannelId(this@MainActivity, s?.toString().orEmpty())
                }
            })
        }
        syncCard.addView(channelInput)

        autoSyncCheck = CheckBox(this).apply {
            text = "Tự động lấy dữ liệu mới từ Firebase (mỗi 4 giây)"
            textSize = 12.5f
            setTextColor(Color.parseColor("#0F172A"))
            isChecked = FirebaseSyncClient.isAutoSyncEnabled(this@MainActivity)
            setPadding(0, dp(8f), 0, dp(2f))
            setOnCheckedChangeListener { _, checked ->
                FirebaseSyncClient.setAutoSyncEnabled(this@MainActivity, checked)
                if (checked) {
                    triggerFirebaseSync(forceApply = false, showToast = false)
                }
            }
        }
        syncCard.addView(autoSyncCheck)

        keepPointsCheck = CheckBox(this).apply {
            text = "Giữ nguyên vị trí điểm chạm đã kéo trên máy"
            textSize = 12.5f
            setTextColor(Color.parseColor("#334155"))
            isChecked = FirebaseSyncClient.isKeepLocalPoints(this@MainActivity)
            setPadding(0, dp(2f), 0, dp(8f))
            setOnCheckedChangeListener { _, checked ->
                FirebaseSyncClient.setKeepLocalPoints(this@MainActivity, checked)
            }
        }
        syncCard.addView(keepPointsCheck)

        val syncBtnRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(4f) }
        }
        val fetchNowBtn = TextView(this).apply {
            text = "Lấy từ Firebase ngay"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            background = makeRoundedBg("#1D4ED8", 10f)
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1.2f)
            setOnClickListener {
                FirebaseSyncClient.saveChannelId(this@MainActivity, channelInput.text.toString())
                triggerFirebaseSync(forceApply = true, showToast = true)
            }
        }
        val pasteJsonBtn = makeOutlineButton("Dán JSON dự phòng", "#334155", "#CBD5E1") {
            val cm = getSystemService(CLIPBOARD_SERVICE) as ClipboardManager
            val clipText = cm.primaryClip?.getItemAt(0)?.coerceToText(this)?.toString().orEmpty()
            if (clipText.isBlank()) {
                Toast.makeText(this, "Bộ nhớ tạm đang trống.", Toast.LENGTH_SHORT).show()
            } else if (AutoClickConfig.applyFromJson(clipText, keepPointsCheck.isChecked)) {
                applyConfigToInputs()
                Toast.makeText(this, "Đã nhập cấu hình từ JSON!", Toast.LENGTH_SHORT).show()
            } else {
                Toast.makeText(this, "Bộ nhớ tạm không phải chuỗi JSON QRBatch.", Toast.LENGTH_SHORT).show()
            }
        }.apply {
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                leftMargin = dp(8f)
            }
        }
        syncBtnRow.addView(fetchNowBtn)
        syncBtnRow.addView(pasteJsonBtn)
        syncCard.addView(syncBtnRow)
        content.addView(syncCard)

        // Card 3: Local Fine-Tuning & Tap Points (editable right after Firebase sync)
        val timingCard = makeCard("3. Điều chỉnh nhịp chạy & điểm chạm")

        summaryLine = TextView(this).apply {
            textSize = 12f
            typeface = Typeface.MONOSPACE
            setTextColor(Color.parseColor("#1D4ED8"))
            setPadding(0, 0, 0, dp(4f))
        }
        timingCard.addView(summaryLine)

        timingCard.addView(TextView(this).apply {
            text = "Sau khi lấy dữ liệu Firebase, bạn vẫn có thể chỉnh sửa trực tiếp các thông số dưới đây."
            textSize = 11.5f
            setTextColor(Color.parseColor("#64748B"))
            setPadding(0, 0, 0, dp(10f))
        })

        intervalInput = makeNumberInput(AutoClickConfig.current.intervalMs.toString())
        totalInput = makeNumberInput(AutoClickConfig.current.totalCycles.toString())
        delayInput = makeNumberInput(AutoClickConfig.current.startDelayMs.toString())
        offsetInput = makeNumberInput(AutoClickConfig.current.offsetAfterQrMs.toString())

        val watcher = object : TextWatcher {
            override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
            override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
            override fun afterTextChanged(s: Editable?) {
                if (!isProgrammaticUpdate) {
                    saveInputsToConfig()
                }
                updateSummaryPreview()
            }
        }
        intervalInput.addTextChangedListener(watcher)
        totalInput.addTextChangedListener(watcher)
        delayInput.addTextChangedListener(watcher)
        offsetInput.addTextChangedListener(watcher)

        timingCard.addView(
            makeTwoColRow(
                makeFieldColumn("Chu kỳ chạm (ms)", intervalInput),
                makeFieldColumn("Tổng lượt chạm", totalInput)
            )
        )

        val presetRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(8f)
                bottomMargin = dp(10f)
            }
        }
        listOf(500L, 1000L, 1200L, 2000L, 3000L).forEachIndexed { idx, ms ->
            val chip = TextView(this).apply {
                text = if (ms % 1000L == 0L) "\${ms / 1000}s" else "\${ms / 1000.0}s"
                textSize = 11.5f
                typeface = Typeface.MONOSPACE
                gravity = Gravity.CENTER
                setPadding(dp(8f), dp(6f), dp(8f), dp(6f))
                layoutParams = LinearLayout.LayoutParams(
                    0,
                    LinearLayout.LayoutParams.WRAP_CONTENT,
                    1f
                ).apply {
                    if (idx > 0) leftMargin = dp(6f)
                }
                setOnClickListener {
                    intervalInput.setText(ms.toString())
                    refreshPresetStyles(ms)
                }
            }
            speedPresetViews.add(ms to chip)
            presetRow.addView(chip)
        }
        timingCard.addView(presetRow)

        timingCard.addView(
            makeTwoColRow(
                makeFieldColumn("Trễ khởi động (ms)", delayInput),
                makeFieldColumn("Lệch sau đổi QR (ms)", offsetInput)
            )
        )

        val pointRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, dp(12f), 0, 0)
        }
        pointsCountLabel = TextView(this).apply {
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#0F172A"))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val minusPtBtn = makeSmallSquareBtn("−") {
            if (AutoClickConfig.current.points.size > 1) {
                AutoClickConfig.current.points.removeAt(AutoClickConfig.current.points.lastIndex)
                updateSummaryPreview()
            }
        }
        val plusPtBtn = makeSmallSquareBtn("+") {
            val metrics = resources.displayMetrics
            val idx = AutoClickConfig.current.points.size + 1
            AutoClickConfig.current.points.add(
                TapPoint(
                    label = "Điểm \$idx",
                    x = metrics.widthPixels * 0.5f,
                    y = (metrics.heightPixels * 0.72f - (idx - 1) * dp(44f)).coerceAtLeast(metrics.heightPixels * 0.25f)
                )
            )
            updateSummaryPreview()
        }
        pointRow.addView(pointsCountLabel)
        pointRow.addView(minusPtBtn)
        pointRow.addView(plusPtBtn)
        timingCard.addView(pointRow)

        content.addView(timingCard)
        scrollView.addView(content)

        // Bottom Sticky Launch Bar
        val bottomBar = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.WHITE)
            setPadding(dp(16f), dp(12f), dp(16f), dp(16f))
            elevation = dp(8f).toFloat()
        }

        launchBtn = TextView(this).apply {
            textSize = 15f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            setPadding(dp(16f), dp(14f), dp(16f), dp(14f))
            setOnClickListener { toggleFloatingOverlay() }
        }
        bottomBar.addView(launchBtn)

        rootLayout.addView(header)
        rootLayout.addView(scrollView)
        rootLayout.addView(bottomBar)
        setContentView(rootLayout)

        updateSummaryPreview()
        refreshOverlayButtonState()
    }

    override fun onResume() {
        super.onResume()
        refreshPermissionBadges()
        refreshOverlayButtonState()
        updateSummaryPreview()
        pollHandler.removeCallbacks(pollRunnable)
        if (FirebaseSyncClient.isAutoSyncEnabled(this)) {
            triggerFirebaseSync(forceApply = false, showToast = false)
            pollHandler.postDelayed(pollRunnable, 4000L)
        }
    }

    override fun onPause() {
        pollHandler.removeCallbacks(pollRunnable)
        super.onPause()
    }

    private fun triggerFirebaseSync(forceApply: Boolean, showToast: Boolean) {
        if (forceApply) {
            firebaseStatusText.text = "Đang lấy dữ liệu từ Firebase..."
            firebaseStatusText.setTextColor(Color.parseColor("#1D4ED8"))
        }
        FirebaseSyncClient.fetchLatest(this, forceApply) { res ->
            if (res.success) {
                if (res.changed) {
                    applyConfigToInputs()
                }
                val prodInfo = if (res.productCount > 0) " · \${res.productCount} mã SP" else ""
                firebaseStatusText.text = "\${res.message}\$prodInfo"
                firebaseStatusText.setTextColor(Color.parseColor("#15803D"))
                if (showToast) {
                    Toast.makeText(
                        this,
                        "Đã cập nhật: \${AutoClickConfig.current.intervalMs}ms · \${AutoClickConfig.current.totalCycles} lượt",
                        Toast.LENGTH_SHORT
                    ).show()
                }
            } else {
                firebaseStatusText.text = res.message
                firebaseStatusText.setTextColor(Color.parseColor("#B45309"))
                if (showToast) {
                    Toast.makeText(this, res.message, Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    private fun applyConfigToInputs() {
        isProgrammaticUpdate = true
        intervalInput.setText(AutoClickConfig.current.intervalMs.toString())
        totalInput.setText(AutoClickConfig.current.totalCycles.toString())
        delayInput.setText(AutoClickConfig.current.startDelayMs.toString())
        offsetInput.setText(AutoClickConfig.current.offsetAfterQrMs.toString())
        isProgrammaticUpdate = false
        updateSummaryPreview()
    }

    private fun saveInputsToConfig() {
        AutoClickConfig.current.intervalMs =
            intervalInput.text.toString().toLongOrNull()?.coerceAtLeast(200L) ?: AutoClickConfig.current.intervalMs
        AutoClickConfig.current.totalCycles =
            totalInput.text.toString().toIntOrNull()?.coerceAtLeast(1) ?: AutoClickConfig.current.totalCycles
        AutoClickConfig.current.startDelayMs =
            delayInput.text.toString().toLongOrNull()?.coerceAtLeast(0L) ?: AutoClickConfig.current.startDelayMs
        AutoClickConfig.current.offsetAfterQrMs =
            offsetInput.text.toString().toLongOrNull()?.coerceAtLeast(0L) ?: AutoClickConfig.current.offsetAfterQrMs
    }

    private fun toggleFloatingOverlay() {
        if (FloatingControlService.isOverlayActive) {
            stopService(Intent(this, FloatingControlService::class.java))
            launchBtn.postDelayed({ refreshOverlayButtonState() }, 150)
            return
        }

        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Vui lòng bật quyền Hiển thị trên ứng dụng khác trước.", Toast.LENGTH_SHORT).show()
            return
        }

        saveInputsToConfig()

        val serviceIntent = Intent(this, FloatingControlService::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(serviceIntent)
        } else {
            startService(serviceIntent)
        }
        Toast.makeText(this, "Đã mở bảng nổi! Kéo tâm ngắm vào nút cần chạm.", Toast.LENGTH_SHORT).show()
        launchBtn.postDelayed({ refreshOverlayButtonState() }, 200)
    }

    private fun refreshPermissionBadges() {
        val hasOverlay = Settings.canDrawOverlays(this)
        val hasAcc = AutoClickAccessibilityService.instance != null

        overlayBadge.text = if (hasOverlay) "Đã bật" else "Chưa bật"
        overlayBadge.setTextColor(Color.parseColor(if (hasOverlay) "#15803D" else "#B45309"))

        accBadge.text = if (hasAcc) "Đã bật" else "Chưa bật"
        accBadge.setTextColor(Color.parseColor(if (hasAcc) "#15803D" else "#B45309"))
    }

    private fun refreshOverlayButtonState() {
        val active = FloatingControlService.isOverlayActive
        launchBtn.text = if (active) "Tắt bảng điều khiển nổi" else "Bật bảng điều khiển nổi"
        launchBtn.background = makeRoundedBg(if (active) "#DC2626" else "#1D4ED8", 12f)
    }

    private fun updateSummaryPreview() {
        val interval = intervalInput.text.toString().toLongOrNull()?.coerceAtLeast(200L) ?: AutoClickConfig.current.intervalMs
        val total = totalInput.text.toString().toIntOrNull()?.coerceAtLeast(1) ?: AutoClickConfig.current.totalCycles
        val delay = delayInput.text.toString().toLongOrNull()?.coerceAtLeast(0L) ?: AutoClickConfig.current.startDelayMs
        val estSec = (interval * total + delay) / 1000.0
        val ptCount = AutoClickConfig.current.points.size

        summaryLine.text = String.format("Ước tính: %.1fs · %d lượt · %d điểm chạm", estSec, total, ptCount)
        pointsCountLabel.text = "Số điểm chạm trên màn hình: \$ptCount"
        refreshPresetStyles(interval)
    }

    private fun refreshPresetStyles(selectedMs: Long) {
        speedPresetViews.forEach { (ms, view) ->
            val isSelected = ms == selectedMs
            view.background = makeRoundedBg(
                colorHex = if (isSelected) "#1D4ED8" else "#F1F5F9",
                radiusDp = 8f,
                strokeHex = if (isSelected) "#1D4ED8" else "#E2E8F0"
            )
            view.setTextColor(Color.parseColor(if (isSelected) "#FFFFFF" else "#334155"))
        }
    }

    private fun dp(value: Float): Int = (value * resources.displayMetrics.density).toInt()

    private fun makeRoundedBg(
        colorHex: String,
        radiusDp: Float,
        strokeHex: String? = null
    ): GradientDrawable {
        return GradientDrawable().apply {
            setColor(Color.parseColor(colorHex))
            cornerRadius = radiusDp * resources.displayMetrics.density
            if (strokeHex != null) {
                setStroke(dp(1f).coerceAtLeast(1), Color.parseColor(strokeHex))
            }
        }
    }

    private fun makeCard(titleText: String): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg("#FFFFFF", 14f, "#E2E8F0")
            setPadding(dp(16f), dp(14f), dp(16f), dp(16f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(14f) }

            addView(TextView(this@MainActivity).apply {
                text = titleText
                textSize = 14.5f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor("#0F172A"))
                setPadding(0, 0, 0, dp(10f))
            })
        }
    }

    private fun makeStatusText(): TextView {
        return TextView(this).apply {
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setPadding(0, dp(2f), 0, 0)
        }
    }

    private fun makePermissionRow(
        title: String,
        badge: TextView,
        actionLabel: String,
        onClick: () -> Unit
    ): LinearLayout {
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, dp(6f), 0, dp(6f))
        }
        val left = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            addView(TextView(this@MainActivity).apply {
                text = title
                textSize = 13.5f
                setTextColor(Color.parseColor("#0F172A"))
            })
            addView(badge)
        }
        val actionBtn = TextView(this).apply {
            text = actionLabel
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#1D4ED8"))
            background = makeRoundedBg("#EFF6FF", 8f, "#BFDBFE")
            setPadding(dp(12f), dp(7f), dp(12f), dp(7f))
            setOnClickListener { onClick() }
        }
        row.addView(left)
        row.addView(actionBtn)
        return row
    }

    private fun makeDivider(): View {
        return View(this).apply {
            setBackgroundColor(Color.parseColor("#F1F5F9"))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(1f).coerceAtLeast(1)
            ).apply {
                topMargin = dp(4f)
                bottomMargin = dp(4f)
            }
        }
    }

    private fun makeNumberInput(initial: String): EditText {
        return EditText(this).apply {
            setText(initial)
            inputType = InputType.TYPE_CLASS_NUMBER
            textSize = 14f
            typeface = Typeface.MONOSPACE
            setTextColor(Color.parseColor("#0F172A"))
            gravity = Gravity.END
            background = makeRoundedBg("#F8FAFC", 10f, "#CBD5E1")
            setPadding(dp(12f), dp(9f), dp(12f), dp(9f))
        }
    }

    private fun makeFieldColumn(label: String, input: EditText): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            addView(TextView(this@MainActivity).apply {
                text = label
                textSize = 11.5f
                setTextColor(Color.parseColor("#475569"))
                setPadding(0, 0, 0, dp(4f))
            })
            addView(input)
        }
    }

    private fun makeTwoColRow(left: View, right: View): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            val lpRight = right.layoutParams as LinearLayout.LayoutParams
            lpRight.leftMargin = dp(10f)
            right.layoutParams = lpRight
            addView(left)
            addView(right)
        }
    }

    private fun makeSmallSquareBtn(label: String, onClick: () -> Unit): TextView {
        return TextView(this).apply {
            text = label
            textSize = 16f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor("#0F172A"))
            background = makeRoundedBg("#F1F5F9", 8f, "#CBD5E1")
            layoutParams = LinearLayout.LayoutParams(dp(38f), dp(34f)).apply {
                leftMargin = dp(8f)
            }
            setOnClickListener { onClick() }
        }
    }

    private fun makeOutlineButton(
        label: String,
        textHex: String,
        borderHex: String,
        onClick: () -> Unit
    ): TextView {
        return TextView(this).apply {
            text = label
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(textHex))
            background = makeRoundedBg("#FFFFFF", 10f, borderHex)
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            setOnClickListener { onClick() }
        }
    }
}
`;

  const githubWorkflowYml = `name: Build QRBatch AutoClick APK

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

jobs:
  build-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout source
        uses: actions/checkout@v4

      - name: Set up JDK 17
        uses: actions/setup-java@v5
        with:
          distribution: temurin
          java-version: 17

      - name: Setup Gradle 8.7
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: 8.7

      - name: Build Debug APK
        run: gradle assembleDebug

      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: QRBatch-AutoClick-APK
          path: app/build/outputs/apk/debug/app-debug.apk
`;

  const readmeMd = `# QRBatch Auto Click (Android APK · Đồng bộ Firebase)

Ứng dụng Android Auto Click không cần root (dùng AccessibilityService + Floating Overlay + đồng bộ trực tiếp Firebase Firestore) được cấu hình sẵn theo nhịp chạy của web **QRBatch**:
- Chu kỳ chạm mặc định: **${payload.i} ms**
- Tổng lượt chạm mặc định: **${payload.n} lượt**
- Độ trễ khởi động: **${payload.s} ms**
- Độ lệch sau khi đổi QR: **${payload.o} ms**
- Số điểm chạm mỗi lượt: **${profile.points.length} điểm**
- Mã kênh đồng bộ Firebase: \`${syncChannelId || '(nhập trong ứng dụng sau khi đăng nhập Google trên web)'}\`

## Đồng bộ Firebase tự động & tự điều chỉnh trong app
1. Đăng nhập Google trên web **QRBatch** để tự động đẩy bảng Excel, tốc độ QR và điểm chạm lên Firebase.
2. Mở ứng dụng **QRBatch Auto Click** trên Android: app tự động lấy dữ liệu mới nhất mỗi 4 giây (hoặc bấm **Lấy từ Firebase ngay** / nút **↻** trên thanh nổi).
3. Sau khi lấy dữ liệu, bạn có thể chỉnh trực tiếp chu kỳ, tổng lượt, độ trễ hoặc kéo điểm chạm ngay trên điện thoại.

## Build file .APK qua GitHub Actions
1. Giải nén file zip này và đẩy toàn bộ lên repository GitHub.
2. Mở tab **Actions** → chọn **Build QRBatch AutoClick APK** → nhấn **Run workflow**.
3. Tải Artifact **QRBatch-AutoClick-APK** về giải nén lấy file \`app-debug.apk\` cài lên Android.
`;

  return [
    {
      path: 'app/src/main/java/com/qrbatch/autoclick/FirebaseSyncClient.kt',
      label: 'FirebaseSyncClient.kt',
      content: firebaseSyncClientKt,
    },
    {
      path: 'app/src/main/java/com/qrbatch/autoclick/MainActivity.kt',
      label: 'MainActivity.kt',
      content: mainActivityKt,
    },
    {
      path: 'app/src/main/java/com/qrbatch/autoclick/FloatingControlService.kt',
      label: 'FloatingControlService.kt',
      content: floatingServiceKt,
    },
    {
      path: 'app/src/main/java/com/qrbatch/autoclick/AutoClickAccessibilityService.kt',
      label: 'AutoClickAccessibilityService.kt',
      content: accessibilityServiceKt,
    },
    {
      path: 'app/src/main/java/com/qrbatch/autoclick/AutoClickConfig.kt',
      label: 'AutoClickConfig.kt',
      content: autoClickConfigKt,
    },
    {
      path: '.github/workflows/build-apk.yml',
      label: 'GitHub Actions build-apk.yml',
      content: githubWorkflowYml,
    },
    {
      path: 'app/src/main/AndroidManifest.xml',
      label: 'AndroidManifest.xml',
      content: manifestXml,
    },
    {
      path: 'app/src/main/res/xml/accessibility_service_config.xml',
      label: 'accessibility_service_config.xml',
      content: accessibilityConfigXml,
    },
    {
      path: 'app/src/main/res/values/strings.xml',
      label: 'strings.xml',
      content: stringsXml,
    },
    {
      path: 'app/src/main/res/values/themes.xml',
      label: 'themes.xml',
      content: themesXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_launcher_background.xml',
      label: 'ic_launcher_background.xml',
      content: icLauncherBgXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_launcher_foreground.xml',
      label: 'ic_launcher_foreground.xml',
      content: icLauncherFgXml,
    },
    {
      path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher.xml',
      label: 'ic_launcher.xml',
      content: icLauncherAdaptiveXml,
    },
    {
      path: 'app/src/main/res/mipmap-anydpi-v26/ic_launcher_round.xml',
      label: 'ic_launcher_round.xml',
      content: icLauncherAdaptiveXml,
    },
    {
      path: 'app/build.gradle.kts',
      label: 'app/build.gradle.kts',
      content: appBuildGradle,
    },
    {
      path: 'build.gradle.kts',
      label: 'build.gradle.kts',
      content: rootBuildGradle,
    },
    {
      path: 'settings.gradle.kts',
      label: 'settings.gradle.kts',
      content: settingsGradle,
    },
    {
      path: 'gradle.properties',
      label: 'gradle.properties',
      content: gradleProperties,
    },
    {
      path: 'README.md',
      label: 'README.md',
      content: readmeMd,
    },
  ];
}

export async function downloadAndroidProjectZip(
  profile: AutoClickProfile,
  effectiveIntervalMs: number,
  effectiveTotalClicks: number,
  syncChannelId = ''
): Promise<void> {
  const zip = new JSZip();
  const rootFolder = zip.folder('QRBatch-AutoClick-Android');
  if (!rootFolder) return;

  const files = getAndroidProjectFiles(
    profile,
    effectiveIntervalMs,
    effectiveTotalClicks,
    syncChannelId
  );

  for (const file of files) {
    rootFolder.file(file.path, file.content);
  }

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'QRBatch-AutoClick-Android.zip';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function downloadAutoClickConfigJson(
  profile: AutoClickProfile,
  effectiveIntervalMs: number,
  effectiveTotalClicks: number
): void {
  const payload = buildCompactSyncPayload(
    profile,
    effectiveIntervalMs,
    effectiveTotalClicks
  );
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = 'qrbatch-autoclick-config.json';
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1000);
}
