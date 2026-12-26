import JSZip from 'jszip';
import { FIREBASE_PUBLIC_CONFIG } from '../firebase';
import type { AutoClickProfile } from '../types';
import {
  APK_TEMPLATE_VERSION_CODE,
  APK_TEMPLATE_VERSION_NAME,
  DEFAULT_APK_GITHUB_REPO,
  getCurrentWebAppUrl,
  normalizeGithubRepo,
} from './githubRelease';

export interface AndroidSourceFile {
  path: string;
  label: string;
  content: string;
}

// Fixed deterministic PKCS12 debug keystore (alias: qrbatchkey, pass: qrbatchdebug, valid 10000 days)
// Embedded directly inside app/qrbatch-debug.p12 so every GitHub Actions & local APK build
// shares the exact same signing certificate and in-app updates never hit signature conflicts.
const FIXED_DEBUG_KEYSTORE_BASE64 =
  'MIIKdAIBAzCCCioGCSqGSIb3DQEHAaCCChsEggoXMIIKEzCCBGIGCSqGSIb3DQEHBqCCBFMwggRPAgEAMIIESAYJKoZIhvcNAQcBMFcGCSqGSIb3DQEFDTBKMCkGCSqGSIb3DQEFDDAcBAjFph1Q3aMUzAICCAAwDAYIKoZIhvcNAgkFADAdBglghkgBZQMEASoEEFzbcc8mY+7cPi2sS5fMJmOAggPgrRDU4isJVm7nMkZ96BXUTG5BsfWufDOXv5/xGsH0PIPkS9D03kiiSQ4ixZ6lDD2DjHLbstsjDpfrR1AQcZhXncsCWB7mmgJhlwCnrRtYKL+OmkC76vCt9JJKmsFw7dAi3ZDgNmlBnW5G1KZEd6n6rAt+Iy6aex244zSKcKHeUrUyqaluMuxuUXCYzgpJj0EJ8rZrexE2RsoMYG8sbt7fOCCDosLN1/4CqipoeRWu/aC3kpRoINP2UOHBqxjHtwmxLCNzwDusUcHHbfhbhmCgMV3kOeOpTpMxbS9dGm/JessXk9HAc84C+na5jDCagabuWI+Vm1fx0wPmZ5UYryIgkCgXi7SW1Zd9qPmD6BuL1WG9zsyCTAiu+lH9SIFqQFFya8v0U9lHiKYfpwA7NWkMLcu5aDlE9LqpEVuvOaRy/wzf/N9IDdlUITl6ODd4dec+jUsxCWVW0Ngn6dA0er6i5uH0pzObl4RkV2lB/8q4Js/l+htB8TgMOY91s1iZ7cA3hpiNkaX1xsa9pPs5P347LDTfQ/VlEELtjAGLXZDPOAJk2z3KVk/ZaFUEh968O2Gpicpno0IsRnxW+e4O+LsJSeY1nM5Kmw44k2p187AsersRFB645bg4BpWsnnhYBCfPSuurqr/79EgSvl1mHM2Ob1x7DBV7X55i4aS5MOcStjPu0O8WgIQh+dqs9ReFS1MKOjVls/xiUp2me5WVwj3l9pkOxD/U6SPpCvrfPtW/7JU0RAIIaiNjHvUMg7E96PQ3k3zPcNrmAj/aDlqusCbY4pkjoihy3NygGwAyMgYDmHjXM2+hlFGjr3hqYz+YbRBZ6ONbyvZ7jkD7iFpIppDBtzwDO57K/RGzbeKtIqkmAvAUEe/pJSAnbhcYQAtP6IBbMxdMIiquszOtd5BhiBAfwPVmWzkeSAmf+edfyy43xmpaqM+tyfWGiLYZy9YgDVjAOGrF4T/cIxwSfXwM1EdNXKdxC+pD3l0izjGFmILba4OynDcIcIBEYZ/R8XuVyAjGq4wMIPVPIuuHD7Dzm/gLHrffinUYiTJJeo0r35NdEOCFoHRNCuY/fWktnt3OCpd1VIyf0WSVesTgUGCZOjCNECpn99ecnr6eKCTmXW1FfYGPIGRfCLap/u8rWxxaglMgYJCyMfSHgaFddTLgfV1jI+HSsjwmGBD7Cza7Nj5j3IH8G+9ztOiDqrm8XI8hNGZvEZODzLbOKof1l7NE74QMeSC6p7zlMst7uH8fTg2sbYbw/wKzK5i91rm/6+QV/1xPDFOvwtbDCuceP88ghZvawAqGZee1XNblbgge8LcyuIMwggWpBgkqhkiG9w0BBwGgggWaBIIFljCCBZIwggWOBgsqhkiG9w0BDAoBAqCCBTEwggUtMFcGCSqGSIb3DQEFDTBKMCkGCSqGSIb3DQEFDDAcBAjlOYSOIeGPyAICCAAwDAYIKoZIhvcNAgkFADAdBglghkgBZQMEASoEEJE6920QJj+DrcBy6ZqPZxAEggTQnGwA5SDzzI2wL+//WZchmYvrHfeHRZ3eGale0sK77yh9rdNuHtZnJeir5IzsgybBA/j6qK0C8glMWDjnHzSED+ZTdrvS/AKVs8UwSu7IhxjEAUaBIUpWZPt5BBg5e/Kfkb+vZzs4BYJEdi/rYlGMhjSTlh6N9BbOl2n0jkuNWVbxK+tNvLRoSPyQ94A+SD1/rnsUC3sHmtU3UStxImDlDCRvZx5cW+jYk8LpKs+1ZVtvzF7vXWZRvjVXCPIFuP6uBhE8HinD7byi5CTZQng7mxpJ6WiDevjN1TkRy5uWTyiVhxiwu/166KPTeBYaanHJSwqkOWlQHugNdnkaUnT1chompH9xQxGafwyZgXAK63Sv0hWfff3VmKHkqZvaiC/4zr5hOk38feR9sYfWcXqicuVyHy44LXbA2Kn1ZEClScePQFAY/AvdZArGhPXHummd/pe5celWpvhAd/9YRppmHOGshGAuYrnhaSNFj481N5+QABjzylWkuTDrhsihADukVbQcvEMWeEGKHAncVLdeXG3j312UH3PkQrEGkomJxbLccshYX26DADaz7S/JPtfpRhvVr1WIvZIt2nan7A5AkJ3XebMX7icpPcvNHrS1MmZnXx9q20OOugqM5xak08+a9USJnrxNnFQQHc+H9dvaa0QTRN4J041gmxdTz5uSQucrsLcg7a/ExyAjKlOzeg/+nOCsyiQhTJ8vCG7rC9NmtOpsDk8laY+Kb+h7l1HC+vd9MHHVnWS1zyJnz10OsEofkhH22k5q8oi4cd9rT2hxklFj3gmIp2Ngs9fR8y35SF92pXkhiyBbRgVqvS94WG1tzZEiZ4YQWiS016ZzWt3/Z84XzG7xlkSaSOXRRrA4XIa8vuXYwOPXyqna7YgTeUW/DdvVQrI6WUZs4SNawWZKW2Bbhk/IyhXuwDxwJimYwOf6JVXplWAR68FqkRk9cQkhSOiOsZoDIOEYVKJWKnNH6RVf5pboirVDTesBjV/LsX+dhJtihRiMzsM1gTLp0MukUuPWIoSuyHCPSyqOEdhLerZuJBh5ON9+bRMA7JzDI1rqgKfwOCgQCMZ9kljderlrPwllOQ7F2riMC6iqWNmAg8Aa4ZHQ5LafF5ogyK+nWSJs/fZOec4yGUC770pUCwyUO+u4hMJdgjk5PGjuclcr58d7cMFShdSUs1PZNEP62SNICVh9F87w91XHkgPcN6GwITvHlGFyOq6K1HOLtu3lD4DpOE97M8bwzGjnEqEGwWbspOktDSKLpnsf13WLZ9iAR47gONfTJpQutQ0+NpCh0XiJFSGG2nk4q9MJxL5BH9rPwPr1onjEtE9hIWRcDAkODohtYkTAm7a19U33Dd1i3buRVT7oD24FgV9iRUlaEwUpOpujzAHcYq5fo2eiclnmLITdUsZSokAGw1aoQzTuTTPg6vdor+DDuYK1Wuc1jGRHWROfkmQFW0jJwoYkcH7qVYUJNaRJMqGVPY018iex2jfcULVqIHJlWSd0YrMYIPx3Cjq2DpkDYzqahqiQPPGOkmTUVkWUaJixuijzZVmdf4vUTcDtCBquXnRs0RCUHiQb0IQsG52ubXxQ5fDhmm+qt7GhADaLxN5Yrtr99LNtzrTrgL7lOaOCGqr+qQ2+1MExSjAjBgkqhkiG9w0BCRQxFh4UAHEAcgBiAGEAdABjAGgAawBlAHkwIwYJKoZIhvcNAQkVMRYEFNYF5psuuN4vEl3zHHKd9h4b3a9kMEEwMTANBglghkgBZQMEAgEFAAQg3TE8KvEsH3kzA/gZnTJ674OATg+ewrpRqFFKqpCekHkECMb+gSGDDbIIAgIIAA==';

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
  syncChannelId = '',
  githubRepo = DEFAULT_APK_GITHUB_REPO,
  webAppUrl = getCurrentWebAppUrl()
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
  const normalizedRepo = normalizeGithubRepo(githubRepo) || DEFAULT_APK_GITHUB_REPO;
  const safeGithubRepo = escapeKotlinString(normalizedRepo);
  const safeWebAppUrl = escapeKotlinString(
    (webAppUrl || getCurrentWebAppUrl()).trim().replace(/\/+$/, '')
  );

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
        versionCode = ${APK_TEMPLATE_VERSION_CODE}
        versionName = "${APK_TEMPLATE_VERSION_NAME}"
    }

    signingConfigs {
        getByName("debug") {
            val fixedKeystore = file("qrbatch-debug.p12")
            if (fixedKeystore.exists()) {
                storeFile = fixedKeystore
                storeType = "PKCS12"
                storePassword = "qrbatchdebug"
                keyAlias = "qrbatchkey"
                keyPassword = "qrbatchdebug"
            }
        }
    }

    buildTypes {
        debug {
            signingConfig = signingConfigs.getByName("debug")
        }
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
    implementation("com.journeyapps:zxing-android-embedded:4.3.0")
    implementation("com.google.zxing:core:3.5.3")
}
`;

  const manifestXml = `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.CAMERA" />
    <uses-permission android:name="android.permission.REQUEST_INSTALL_PACKAGES" />
    <uses-permission android:name="android.permission.SYSTEM_ALERT_WINDOW" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE" />
    <uses-permission android:name="android.permission.FOREGROUND_SERVICE_SPECIAL_USE" />
    <uses-permission android:name="android.permission.POST_NOTIFICATIONS" />

    <uses-feature android:name="android.hardware.camera" android:required="false" />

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
            android:launchMode="singleTask"
            android:label="@string/app_name">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
            </intent-filter>
            <intent-filter>
                <action android:name="android.intent.action.VIEW" />
                <category android:name="android.intent.category.DEFAULT" />
                <category android:name="android.intent.category.BROWSABLE" />
                <data android:scheme="qrbatch" android:host="pair" />
                <data android:scheme="qrbatch" android:host="join" />
            </intent-filter>
        </activity>

        <activity
            android:name=".QrScanActivity"
            android:exported="false"
            android:screenOrientation="portrait"
            android:stateNotNeeded="true"
            android:theme="@style/Theme.QRBatchAutoClick"
            android:windowSoftInputMode="stateAlwaysHidden" />

        <provider
            android:name="androidx.core.content.FileProvider"
            android:authorities="\${applicationId}.fileprovider"
            android:exported="false"
            android:grantUriPermissions="true">
            <meta-data
                android:name="android.support.FILE_PROVIDER_PATHS"
                android:resource="@xml/file_paths" />
        </provider>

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

        <service
            android:name=".BarcodeImeService"
            android:exported="true"
            android:label="@string/barcode_ime_label"
            android:permission="android.permission.BIND_INPUT_METHOD">
            <intent-filter>
                <action android:name="android.view.InputMethod" />
            </intent-filter>
            <meta-data
                android:name="android.view.im"
                android:resource="@xml/barcode_ime_method" />
        </service>

    </application>
</manifest>
`;

  const filePathsXml = `<?xml version="1.0" encoding="utf-8"?>
<paths xmlns:android="http://schemas.android.com/apk/res/android">
    <cache-path name="apk_updates" path="updates/" />
    <external-files-path name="apk_ext_updates" path="Download/" />
</paths>
`;

  const accessibilityConfigXml = `<?xml version="1.0" encoding="utf-8"?>
<accessibility-service xmlns:android="http://schemas.android.com/apk/res/android"
    android:accessibilityEventTypes="typeWindowStateChanged"
    android:accessibilityFeedbackType="feedbackGeneric"
    android:accessibilityFlags="flagDefault"
    android:canPerformGestures="true"
    android:canRetrieveWindowContent="false"
    android:description="@string/accessibility_service_desc"
    android:notificationTimeout="100" />
`;

  const barcodeImeMethodXml = `<?xml version="1.0" encoding="utf-8"?>
<input-method xmlns:android="http://schemas.android.com/apk/res/android"
    android:supportsSwitchingToNextInputMethod="true">
    <subtype
        android:label="@string/barcode_ime_subtype"
        android:imeSubtypeLocale="vi_VN"
        android:imeSubtypeMode="keyboard" />
</input-method>
`;

  const stringsXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">QRBatch Auto Click</string>
    <string name="accessibility_service_label">QRBatch Auto Click Service</string>
    <string name="accessibility_service_desc">Tự động chạm theo nhịp đồng bộ với trình chạy mã QR QRBatch.</string>
    <string name="barcode_ime_label">QRBatch Máy bắn mã vạch</string>
    <string name="barcode_ime_subtype">Bắn mã vạch tự động</string>
</resources>
`;

  const viewQrScannerXml = `<?xml version="1.0" encoding="utf-8"?>
<merge xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto">

    <com.journeyapps.barcodescanner.BarcodeView
        android:id="@+id/zxing_barcode_surface"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        app:zxing_framing_rect_width="256dp"
        app:zxing_framing_rect_height="256dp" />

    <com.journeyapps.barcodescanner.ViewfinderView
        android:id="@+id/zxing_viewfinder_view"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        app:zxing_possible_result_points="#60A5FA"
        app:zxing_result_view="#B0000000"
        app:zxing_viewfinder_laser="#2563EB"
        app:zxing_viewfinder_laser_visibility="true"
        app:zxing_viewfinder_mask="#B3000000" />

    <TextView
        android:id="@+id/zxing_status_view"
        android:layout_width="wrap_content"
        android:layout_height="wrap_content"
        android:visibility="gone" />
</merge>
`;

  const activityQrScanXml = `<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    xmlns:app="http://schemas.android.com/apk/res-auto"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="#000000">

    <com.journeyapps.barcodescanner.DecoratedBarcodeView
        android:id="@+id/zxing_barcode_scanner"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        app:zxing_framing_rect_width="256dp"
        app:zxing_framing_rect_height="256dp"
        app:zxing_preview_scaling_strategy="centerCrop"
        app:zxing_use_texture_view="false"
        app:zxing_scanner_layout="@layout/view_qr_scanner" />

    <LinearLayout
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_gravity="top"
        android:orientation="horizontal"
        android:gravity="center_vertical"
        android:paddingTop="40dp"
        android:paddingBottom="14dp"
        android:paddingStart="16dp"
        android:paddingEnd="16dp"
        android:background="#99090D16">

        <TextView
            android:id="@+id/qr_scan_close_btn"
            android:layout_width="wrap_content"
            android:layout_height="40dp"
            android:gravity="center"
            android:paddingStart="10dp"
            android:paddingEnd="10dp"
            android:text="← Quay lại"
            android:textColor="#FFFFFF"
            android:textSize="14sp"
            android:textStyle="bold" />

        <TextView
            android:layout_width="0dp"
            android:layout_height="wrap_content"
            android:layout_weight="1"
            android:gravity="center"
            android:text="Quét mã QR"
            android:textColor="#FFFFFF"
            android:textSize="16sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/qr_scan_torch_btn"
            android:layout_width="wrap_content"
            android:layout_height="40dp"
            android:gravity="center"
            android:paddingStart="10dp"
            android:paddingEnd="10dp"
            android:text="Đèn flash"
            android:textColor="#93C5FD"
            android:textSize="13sp"
            android:textStyle="bold" />
    </LinearLayout>

    <TextView
        android:id="@+id/qr_scan_hint"
        android:layout_width="match_parent"
        android:layout_height="wrap_content"
        android:layout_gravity="bottom"
        android:gravity="center"
        android:paddingStart="24dp"
        android:paddingEnd="24dp"
        android:paddingTop="20dp"
        android:paddingBottom="34dp"
        android:text="Đưa mã QR vào giữa khung hình vuông"
        android:textColor="#F8FAFC"
        android:textSize="14sp"
        android:background="#99090D16" />
</FrameLayout>
`;

  const qrScanActivityKt = `package com.qrbatch.autoclick

import android.widget.TextView
import com.journeyapps.barcodescanner.CaptureActivity
import com.journeyapps.barcodescanner.DecoratedBarcodeView
import com.journeyapps.barcodescanner.Size

class QrScanActivity : CaptureActivity() {
    private var torchOn = false

    override fun initializeContent(): DecoratedBarcodeView {
        setContentView(R.layout.activity_qr_scan)
        val scanner = findViewById<DecoratedBarcodeView>(R.id.zxing_barcode_scanner)

        val metrics = resources.displayMetrics
        val sidePx = (minOf(metrics.widthPixels, metrics.heightPixels) * 0.68f)
            .toInt()
            .coerceIn(420, 840)
        scanner.barcodeView.framingRectSize = Size(sidePx, sidePx)

        findViewById<TextView>(R.id.qr_scan_close_btn)?.setOnClickListener {
            finish()
        }

        val torchBtn = findViewById<TextView>(R.id.qr_scan_torch_btn)
        torchBtn?.setOnClickListener {
            torchOn = !torchOn
            try {
                if (torchOn) {
                    scanner.setTorchOn()
                    torchBtn.text = "Tắt đèn"
                } else {
                    scanner.setTorchOff()
                    torchBtn.text = "Đèn flash"
                }
            } catch (_: Exception) {
                torchOn = false
                torchBtn.text = "Đèn flash"
            }
        }
        return scanner
    }
}
`;

  const themesXml = `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.QRBatchAutoClick" parent="Theme.MaterialComponents.DayNight.NoActionBar">
        <item name="colorPrimary">#2563EB</item>
        <item name="colorPrimaryVariant">#004AC6</item>
        <item name="colorOnPrimary">#FFFFFF</item>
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
        android:fillColor="#2563EB"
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

  const icQrLogoXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M3,11h8V3H3V11zM5,5h4v4H5V5zM3,21h8v-8H3V21zM5,15h4v4H5V15zM13,3v8h8V3H13zM19,9h-4V5h4V9zM19,19h2v2h-2V19zM13,13h2v2h-2V13zM15,15h2v2h-2V15zM13,17h2v2h-2V17zM15,19h2v2h-2V19zM17,17h2v2h-2V17zM17,13h2v2h-2V13zM19,15h2v2h-2V15z" />
</vector>
`;

  const icBoltXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M11,21h-1l1,-7H7.5c-0.88,0 -0.33,-0.75 -0.31,-0.78C8.48,10.94 10.42,7.54 13.01,3h1l-1,7h3.51c0.4,0 0.62,0.19 0.4,0.66C12.97,17.55 11,21 11,21z" />
</vector>
`;

  const icDashboardXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M4,13h6c0.55,0 1,-0.45 1,-1V4c0,-0.55 -0.45,-1 -1,-1H4C3.45,3 3,3.45 3,4v8C3,12.55 3.45,13 4,13zM4,21h6c0.55,0 1,-0.45 1,-1v-4c0,-0.55 -0.45,-1 -1,-1H4c-0.55,0 -1,0.45 -1,1v4C3,20.55 3.45,21 4,21zM14,21h6c0.55,0 1,-0.45 1,-1v-8c0,-0.55 -0.45,-1 -1,-1h-6c-0.55,0 -1,0.45 -1,1v8C13,20.55 13.45,21 14,21zM13,4v4c0,0.55 0.45,1 1,1h6c0.55,0 1,-0.45 1,-1V4c0,-0.55 -0.45,-1 -1,-1h-6C13.45,3 13,3.45 13,4z" />
</vector>
`;

  const icSessionsXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M19,3h-4.18C14.4,1.84 13.3,1 12,1c-1.3,0 -2.4,0.84 -2.82,2H5C3.9,3 3,3.9 3,5v14c0,1.1 0.9,2 2,2h14c1.1,0 2,-0.9 2,-2V5C21,3.9 20.1,3 19,3zM12,3c0.55,0 1,0.45 1,1s-0.45,1 -1,1 -1,-0.45 -1,-1 0.45,-1 1,-1zM7,7h10v2H7V7zM7,11h10v2H7v-2zM7,15h7v2H7v-2z" />
</vector>
`;

  const icQrScannerXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M4,7V5c0,-0.55 0.45,-1 1,-1h2V2H5C3.34,2 2,3.34 2,5v2H4zM20,7V5c0,-1.66 -1.34,-3 -3,-3h-2v2h2c0.55,0 1,0.45 1,1v2H20zM4,17v2c0,0.55 0.45,1 1,1h2v2H5c-1.66,0 -3,-1.34 -3,-3v-2H4zM20,17v2c0,1.66 -1.34,3 -3,3h-2v-2h2c0.55,0 1,-0.45 1,-1v-2H20zM7,7h4v4H7V7zM13,7h4v4h-4V7zM7,13h4v4H7V13zM13,13h2v2h-2V13zM15,15h2v2h-2V15z" />
</vector>
`;

  const icSyncXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M12,4V1L8,5l4,4V6c3.31,0 6,2.69 6,6c0,1.01 -0.25,1.97 -0.7,2.8l1.46,1.46C19.54,15.03 20,13.57 20,12C20,7.58 16.42,4 12,4zM12,18c-3.31,0 -6,-2.69 -6,-6c0,-1.01 0.25,-1.97 0.7,-2.8L5.24,7.74C4.46,8.97 4,10.43 4,12c0,4.42 3.58,8 8,8v3l4,-4l-4,-4V18z" />
</vector>
`;

  const icAccessibilityXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M12,2c1.1,0 2,0.9 2,2s-0.9,2 -2,2s-2,-0.9 -2,-2S10.9,2 12,2zM21,9h-6v13h-2v-6h-2v6H9V9H3V7h18V9z" />
</vector>
`;

  const icLayersXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M11.99,18.54l-7.37,-5.73L3,14.07l9,7 9,-7 -1.63,-1.27 -7.38,5.74zM12,16l7.36,-5.73L21,9l-9,-7 -9,7 1.63,1.27L12,16z" />
</vector>
`;

  const icEyeXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M12,4.5C7,4.5 2.73,7.61 1,12c1.73,4.39 6,7.5 11,7.5s9.27,-3.11 11,-7.5C21.27,7.61 17,4.5 12,4.5zM12,17c-2.76,0 -5,-2.24 -5,-5s2.24,-5 5,-5s5,2.24 5,5S14.76,17 12,17zM12,9c-1.66,0 -3,1.34 -3,3s1.34,3 3,3s3,-1.34 3,-3S13.66,9 12,9z" />
</vector>
`;

  const icEyeOffXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M12,7c2.76,0 5,2.24 5,5c0,0.65 -0.13,1.26 -0.36,1.83l2.92,2.92c1.51,-1.26 2.7,-2.89 3.43,-4.75c-1.73,-4.39 -6,-7.5 -11,-7.5c-1.4,0 -2.74,0.25 -3.98,0.7l2.16,2.16C10.74,7.13 11.35,7 12,7zM2,4.27l2.28,2.28l0.46,0.46C3.08,8.3 1.78,10.02 1,12c1.73,4.39 6,7.5 11,7.5c1.55,0 3.03,-0.3 4.38,-0.84l0.42,0.42L19.73,22L21,20.73L3.27,3L2,4.27zM7.53,9.8l1.55,1.55c-0.05,0.21 -0.08,0.43 -0.08,0.65c0,1.66 1.34,3 3,3c0.22,0 0.44,-0.03 0.65,-0.08l1.55,1.55c-0.67,0.33 -1.41,0.53 -2.2,0.53c-2.76,0 -5,-2.24 -5,-5C7,11.21 7.2,10.47 7.53,9.8z" />
</vector>
`;

  const icFlashXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M7,2v11h3v9l7,-12h-4l4,-8H7z" />
</vector>
`;

  const icCopyXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M16,1H4C2.9,1 2,1.9 2,3v14h2V3h12V1zM19,5H8C6.9,5 6,5.9 6,7v14c0,1.1 0.9,2 2,2h11c1.1,0 2,-0.9 2,-2V7C21,5.9 20.1,5 19,5zM19,21H8V7h11V21z" />
</vector>
`;

  const icUpdateXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M17,1.01L7,1C5.9,1 5,1.9 5,3v18c0,1.1 0.9,2 2,2h10c1.1,0 2,-0.9 2,-2V3C19,1.9 18.1,1.01 17,1.01zM17,19H7V5h10V19zM16,13h-3V8h-2v5H8l4,4L16,13z" />
</vector>
`;

  const icLogoutXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M17,7l-1.41,1.41L18.17,11H8v2h10.17l-2.58,2.58L17,17l5,-5L17,7zM4,5h8V3H4C2.9,3 2,3.9 2,5v14c0,1.1 0.9,2 2,2h8v-2H4V5z" />
</vector>
`;

  const icGoogleGXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#4285F4"
        android:pathData="M23.745,12.27c0,-0.79 -0.07,-1.54 -0.19,-2.27h-11.3v4.51h6.47c-0.29,1.48 -1.14,2.73 -2.4,3.58v3h3.86c2.26,-2.09 3.56,-5.17 3.56,-8.82z" />
    <path
        android:fillColor="#34A853"
        android:pathData="M12.255,24c3.24,0 5.95,-1.08 7.93,-2.91l-3.86,-3c-1.08,0.72 -2.45,1.16 -4.07,1.16 -3.13,0 -5.78,-2.11 -6.73,-4.96h-3.98v3.09C3.515,21.3 7.565,24 12.255,24z" />
    <path
        android:fillColor="#FBBC05"
        android:pathData="M5.525,14.29c-0.25,-0.72 -0.38,-1.49 -0.38,-2.29s0.14,-1.57 0.38,-2.29V6.62h-3.98a11.86,11.86 0 0,0 0,10.76l3.98,-3.09z" />
    <path
        android:fillColor="#EA4335"
        android:pathData="M12.255,4.75c1.77,0 3.35,0.61 4.6,1.8l3.42,-3.42C18.205,1.19 15.495,0 12.255,0c-4.69,0 -8.74,2.7 -10.71,6.62l3.98,3.09c0.95,-2.85 3.6,-4.96 6.73,-4.96z" />
</vector>
`;

  const icSunXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M12,7c-2.76,0 -5,2.24 -5,5s2.24,5 5,5s5,-2.24 5,-5S14.76,7 12,7zM2,13h2c0.55,0 1,-0.45 1,-1s-0.45,-1 -1,-1H2c-0.55,0 -1,0.45 -1,1S1.45,13 2,13zM20,13h2c0.55,0 1,-0.45 1,-1s-0.45,-1 -1,-1h-2c-0.55,0 -1,0.45 -1,1S19.45,13 20,13zM11,2v2c0,0.55 0.45,1 1,1s1,-0.45 1,-1V2c0,-0.55 -0.45,-1 -1,-1S11,1.45 11,2zM11,20v2c0,0.55 0.45,1 1,1s1,-0.45 1,-1v-2c0,-0.55 -0.45,-1 -1,-1S11,19.45 11,20zM5.99,4.58c-0.39,-0.39 -1.03,-0.39 -1.41,0c-0.39,0.39 -0.39,1.03 0,1.41l1.06,1.06c0.39,0.39 1.03,0.39 1.41,0s0.39,-1.03 0,-1.41L5.99,4.58zM18.36,16.95c-0.39,-0.39 -1.03,-0.39 -1.41,0c-0.39,0.39 -0.39,1.03 0,1.41l1.06,1.06c0.39,0.39 1.03,0.39 1.41,0c0.39,-0.39 0.39,-1.03 0,-1.41L18.36,16.95zM19.42,5.99c0.39,-0.39 0.39,-1.03 0,-1.41c-0.39,-0.39 -1.03,-0.39 -1.41,0l-1.06,1.06c-0.39,0.39 -0.39,1.03 0,1.41s1.03,0.39 1.41,0L19.42,5.99zM7.05,18.36c0.39,-0.39 0.39,-1.03 0,-1.41c-0.39,-0.39 -1.03,-0.39 -1.41,0l-1.06,1.06c-0.39,0.39 -0.39,1.03 0,1.41s1.03,0.39 1.41,0L7.05,18.36z" />
</vector>
`;

  const icMoonXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M12.3,4.9c0.4,-0.2 0.6,-0.7 0.5,-1.1s-0.6,-0.8 -1.1,-0.8C6.8,3.1 3,7.1 3,12c0,5 4,9 9,9c3.8,0 7.1,-2.4 8.4,-5.9c0.2,-0.4 0,-0.9 -0.4,-1.2c-0.4,-0.3 -0.9,-0.2 -1.2,0.1c-1,0.9 -2.3,1.4 -3.7,1.4c-3.1,0 -5.7,-2.5 -5.7,-5.7C9.4,7.6 10.6,5.8 12.3,4.9z" />
</vector>
`;

  const icKbRestartXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M12,5V2L8,6l4,4V7c3.31,0 6,2.69 6,6c0,2.97 -2.17,5.43 -5,5.91v2.02c3.95,-0.49 7,-3.85 7,-7.93C20,8.58 16.42,5 12,5zM6,13c0,-1.65 0.67,-3.15 1.76,-4.24L6.34,7.34C4.9,8.79 4,10.79 4,13c0,4.08 3.05,7.44 7,7.93v-2.02C8.17,18.43 6,15.97 6,13z" />
</vector>
`;

  const icKbContrastXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M12,2C6.48,2 2,6.48 2,12s4.48,10 10,10s10,-4.48 10,-10S17.52,2 12,2zM13,19.93V4.07c3.95,0.49 7,3.85 7,7.93S16.95,19.44 13,19.93z" />
</vector>
`;

  const icKbChevronLeftXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M15.41,7.41L14,6l-6,6l6,6l1.41,-1.41L10.83,12z" />
</vector>
`;

  const icKbChevronRightXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M10,6L8.59,7.41L13.17,12l-4.58,4.59L10,18l6,-6z" />
</vector>
`;

  const icKbPlayXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M8,5.14v13.72c0,0.79 0.87,1.27 1.54,0.84l10.67,-6.86c0.61,-0.39 0.61,-1.29 0,-1.68L9.54,4.3C8.87,3.87 8,4.35 8,5.14z" />
</vector>
`;

  const icKbPauseXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M6,5h4v14H6V5zM14,5h4v14h-4V5z" />
</vector>
`;

  const icKbReturnXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M19,7v4H5.83l3.58,-3.59L8,6l-6,6l6,6l1.41,-1.41L5.83,13H21V7H19z" />
</vector>
`;

  const icKbScheduleXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M11.99,2C6.47,2 2,6.48 2,12s4.47,10 9.99,10C17.52,22 22,17.52 22,12S17.52,2 11.99,2zM12,20c-4.42,0 -8,-3.58 -8,-8s3.58,-8 8,-8s8,3.58 8,8S16.42,20 12,20zM12.5,7H11v6l5.25,3.15l0.75,-1.23l-4.5,-2.67V7z" />
</vector>
`;

  const icKbExpandMoreXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M16.59,8.59L12,13.17L7.41,8.59L6,10l6,6l6,-6z" />
</vector>
`;

  const icKbBackspaceXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M22,3H7c-0.69,0 -1.23,0.35 -1.59,0.88L0,12l5.41,8.11c0.36,0.53 0.9,0.89 1.59,0.89h15c1.1,0 2,-0.9 2,-2V5C24,3.9 23.1,3 22,3zM22,19H7.07L2.4,12l4.66,-7H22V19zM10.41,17L14,13.41L17.59,17L19,15.59L15.41,12L19,8.41L17.59,7L14,10.59L10.41,7L9,8.41L12.59,12L9,15.59L10.41,17z" />
</vector>
`;

  const icKbNewlineXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M11,9l1.42,1.42L8.83,14H18V4h2v12H8.83l3.59,3.58L11,21l-6,-6L11,9z" />
</vector>
`;

  const icKbGlobeXml = `<?xml version="1.0" encoding="utf-8"?>
<vector xmlns:android="http://schemas.android.com/apk/res/android"
    android:width="24dp"
    android:height="24dp"
    android:viewportWidth="24"
    android:viewportHeight="24">
    <path
        android:fillColor="#FFFFFF"
        android:pathData="M11.99,2C6.47,2 2,6.48 2,12s4.47,10 9.99,10C17.52,22 22,17.52 22,12S17.52,2 11.99,2zM18.92,8h-2.95c-0.32,-1.25 -0.78,-2.45 -1.38,-3.56C16.43,5.07 17.96,6.35 18.92,8zM12,4.04c0.83,1.2 1.48,2.53 1.91,3.96h-3.82C10.52,6.57 11.17,5.24 12,4.04zM4.26,14C4.1,13.36 4,12.69 4,12s0.1,-1.36 0.26,-2h3.38c-0.08,0.66 -0.14,1.32 -0.14,2s0.06,1.34 0.14,2H4.26zM5.08,16h2.95c0.32,1.25 0.78,2.45 1.38,3.56C7.57,18.93 6.04,17.66 5.08,16zM8.03,8H5.08c0.96,-1.66 2.49,-2.93 4.33,-3.56C8.81,5.55 8.35,6.75 8.03,8zM12,19.96c-0.83,-1.2 -1.48,-2.53 -1.91,-3.96h3.82C13.48,17.43 12.83,18.76 12,19.96zM14.34,14H9.66c-0.09,-0.66 -0.16,-1.32 -0.16,-2s0.07,-1.35 0.16,-2h4.68c0.09,0.65 0.16,1.32 0.16,2S14.43,13.34 14.34,14zM14.59,19.56c0.6,-1.11 1.06,-2.31 1.38,-3.56h2.95C17.96,17.65 16.43,18.93 14.59,19.56zM16.36,14c0.08,-0.66 0.14,-1.32 0.14,-2s-0.06,-1.34 -0.14,-2h3.38c0.16,0.64 0.26,1.31 0.26,2s-0.1,1.36 -0.26,2H16.36z" />
</vector>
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

  const barcodeQueueStoreKt = `package com.qrbatch.autoclick

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.ceil

data class ProductBarcodeItem(
    val code: String,
    val quantity: Int = 1,
    val name: String = ""
)

data class ScanStepEntry(
    val code: String,
    val rawCode: String,
    val name: String,
    val seq: Int,
    val totalForProduct: Int
)

object BarcodeQueueStore {
    private const val PREFS_NAME = "qrbatch_barcode_queue"
    private const val KEY_ITEMS_JSON = "items_json"
    private const val KEY_ROW_STEP = "row_step"
    private const val KEY_QTY_STEP = "qty_step"
    private const val KEY_REPEAT_BY_QTY = "repeat_by_qty"
    private const val KEY_FORMAT_MODE = "format_mode"
    private const val KEY_DELIMITER = "delimiter"
    private const val KEY_SIGNATURE = "queue_signature"
    private const val KEY_CURSOR = "cursor_index"
    private const val KEY_FIRE_INTERVAL_MS = "fire_interval_ms"
    private const val KEY_SUBMIT_MODE = "submit_mode"
    private const val KEY_THEME_MODE = "kb_theme_mode"

    const val SUBMIT_ENTER = "enter"
    const val SUBMIT_ACTION = "action"
    const val SUBMIT_NEWLINE = "newline"
    const val SUBMIT_NONE = "none"

    const val THEME_SYSTEM = "system"
    const val THEME_LIGHT = "light"
    const val THEME_DARK = "dark"

    fun saveSyncedItems(
        context: Context,
        items: List<ProductBarcodeItem>,
        rowStep: Int = 1,
        qtyStep: Int = 1,
        repeatByQuantity: Boolean = true,
        formatMode: String = "code_only",
        delimiter: String = "|"
    ) {
        val arr = JSONArray()
        items.forEach { item ->
            val cleanCode = item.code.trim()
            if (cleanCode.isNotEmpty()) {
                arr.put(
                    JSONObject().apply {
                        put("c", cleanCode)
                        put("q", item.quantity.coerceAtLeast(1))
                        if (item.name.isNotBlank()) {
                            put("n", item.name.trim())
                        }
                    }
                )
            }
        }
        val safeRowStep = rowStep.coerceAtLeast(1)
        val safeQtyStep = qtyStep.coerceAtLeast(1)
        val safeFormat = formatMode.ifBlank { "code_only" }
        val safeDelimiter = delimiter.ifEmpty { "|" }
        val jsonStr = arr.toString()
        val newSig = "\$safeRowStep|\$safeQtyStep|\$repeatByQuantity|\$safeFormat|\$safeDelimiter|\$jsonStr".hashCode().toString()

        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val prevSig = prefs.getString(KEY_SIGNATURE, "").orEmpty()
        val editor = prefs.edit()
            .putString(KEY_ITEMS_JSON, jsonStr)
            .putInt(KEY_ROW_STEP, safeRowStep)
            .putInt(KEY_QTY_STEP, safeQtyStep)
            .putBoolean(KEY_REPEAT_BY_QTY, repeatByQuantity)
            .putString(KEY_FORMAT_MODE, safeFormat)
            .putString(KEY_DELIMITER, safeDelimiter)
            .putString(KEY_SIGNATURE, newSig)

        if (prevSig != newSig) {
            editor.putInt(KEY_CURSOR, 0)
        }
        editor.apply()
    }

    fun clearQueue(context: Context) {
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .remove(KEY_ITEMS_JSON)
            .remove(KEY_SIGNATURE)
            .putInt(KEY_CURSOR, 0)
            .apply()
    }

    fun hasSavedQueue(context: Context): Boolean {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_ITEMS_JSON, "").orEmpty()
        return raw.startsWith("[") && raw.length > 2
    }

    fun getProductCount(context: Context): Int {
        return loadRawItems(context).size
    }

    fun loadRawItems(context: Context): List<ProductBarcodeItem> {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_ITEMS_JSON, "").orEmpty()
        if (raw.isBlank()) return emptyList()
        return try {
            val arr = JSONArray(raw)
            val list = mutableListOf<ProductBarcodeItem>()
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                val code = obj.optString("c", "").trim()
                if (code.isEmpty()) continue
                val qty = obj.optInt("q", 1).coerceAtLeast(1)
                val name = obj.optString("n", "").trim()
                list.add(ProductBarcodeItem(code = code, quantity = qty, name = name))
            }
            list
        } catch (_: Exception) {
            emptyList()
        }
    }

    fun loadExpandedQueue(context: Context): List<ScanStepEntry> {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val items = loadRawItems(context)
        if (items.isEmpty()) return emptyList()

        val rowStep = prefs.getInt(KEY_ROW_STEP, 1).coerceAtLeast(1)
        val qtyStep = prefs.getInt(KEY_QTY_STEP, 1).coerceAtLeast(1)
        val repeatByQty = prefs.getBoolean(KEY_REPEAT_BY_QTY, true)
        val formatMode = prefs.getString(KEY_FORMAT_MODE, "code_only").orEmpty().ifBlank { "code_only" }
        val delimiter = prefs.getString(KEY_DELIMITER, "|").orEmpty().ifEmpty { "|" }

        val out = mutableListOf<ScanStepEntry>()
        var idx = 0
        while (idx < items.size) {
            val item = items[idx]
            val ticks = if (repeatByQty) {
                ceil(item.quantity.toDouble() / qtyStep.toDouble()).toInt().coerceAtLeast(1)
            } else {
                1
            }
            for (t in 0 until ticks) {
                val seq = t + 1
                val formatted = when (formatMode) {
                    "code_qty" -> "\${item.code}\$delimiter\${item.quantity}"
                    "code_seq" -> "\${item.code}\$delimiter\$seq/\$ticks"
                    else -> item.code
                }
                out.add(
                    ScanStepEntry(
                        code = formatted,
                        rawCode = item.code,
                        name = item.name,
                        seq = seq,
                        totalForProduct = ticks
                    )
                )
            }
            idx += rowStep
        }
        return out
    }

    fun getCursor(context: Context): Int {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getInt(KEY_CURSOR, 0).coerceAtLeast(0)
    }

    fun setCursor(context: Context, index: Int) {
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putInt(KEY_CURSOR, index.coerceAtLeast(0))
            .apply()
    }

    fun getFireIntervalMs(context: Context): Long {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getLong(KEY_FIRE_INTERVAL_MS, 1000L).coerceIn(150L, 10000L)
    }

    fun setFireIntervalMs(context: Context, ms: Long) {
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putLong(KEY_FIRE_INTERVAL_MS, ms.coerceIn(150L, 10000L))
            .apply()
    }

    fun getSubmitMode(context: Context): String {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return when (prefs.getString(KEY_SUBMIT_MODE, SUBMIT_ENTER)) {
            SUBMIT_ACTION -> SUBMIT_ACTION
            SUBMIT_NEWLINE -> SUBMIT_NEWLINE
            SUBMIT_NONE -> SUBMIT_NONE
            else -> SUBMIT_ENTER
        }
    }

    fun setSubmitMode(context: Context, mode: String) {
        val safe = when (mode) {
            SUBMIT_ACTION -> SUBMIT_ACTION
            SUBMIT_NEWLINE -> SUBMIT_NEWLINE
            SUBMIT_NONE -> SUBMIT_NONE
            else -> SUBMIT_ENTER
        }
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_SUBMIT_MODE, safe)
            .apply()
    }

    fun toggleEnterEnabled(context: Context): String {
        val next = if (getSubmitMode(context) == SUBMIT_NONE) SUBMIT_ENTER else SUBMIT_NONE
        setSubmitMode(context, next)
        return next
    }

    fun cycleSubmitMode(context: Context): String {
        val next = when (getSubmitMode(context)) {
            SUBMIT_ENTER -> SUBMIT_ACTION
            SUBMIT_ACTION -> SUBMIT_NEWLINE
            SUBMIT_NEWLINE -> SUBMIT_NONE
            else -> SUBMIT_ENTER
        }
        setSubmitMode(context, next)
        return next
    }

    fun getThemeMode(context: Context): String {
        val prefs = context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return when (prefs.getString(KEY_THEME_MODE, THEME_SYSTEM)) {
            THEME_LIGHT -> THEME_LIGHT
            THEME_DARK -> THEME_DARK
            else -> THEME_SYSTEM
        }
    }

    fun setThemeMode(context: Context, mode: String) {
        val safe = when (mode) {
            THEME_LIGHT -> THEME_LIGHT
            THEME_DARK -> THEME_DARK
            else -> THEME_SYSTEM
        }
        context.applicationContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_THEME_MODE, safe)
            .apply()
    }

    fun cycleThemeMode(context: Context): String {
        val next = when (getThemeMode(context)) {
            THEME_SYSTEM -> THEME_LIGHT
            THEME_LIGHT -> THEME_DARK
            else -> THEME_SYSTEM
        }
        setThemeMode(context, next)
        return next
    }
}
`;

  const barcodeImeServiceKt = `package com.qrbatch.autoclick

import android.content.Context
import android.content.res.Configuration
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.inputmethodservice.InputMethodService
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.text.TextUtils
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.inputmethod.EditorInfo
import android.view.inputmethod.InputConnection
import android.view.inputmethod.InputMethodManager
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import java.util.Locale

class BarcodeImeService : InputMethodService() {

    private data class DelayOption(val ms: Long, val shortLabel: String, val fullLabel: String)

    private data class KbPalette(
        val bg: Int,
        val cardBg: Int,
        val pillBg: Int,
        val border: Int,
        val primaryInk: Int,
        val mutedInk: Int,
        val primaryAccent: Int,
        val skuInk: Int,
        val enterActiveBg: Int,
        val enterActiveBorder: Int,
        val enterActiveInk: Int,
        val idleDot: Int,
        val cobalt: Int,
        val syncGreen: Int,
        val syncGreenInk: Int,
        val pinAmber: Int,
        val deleteRed: Int,
        val overlayScrim: Int
    )

    private val delayOptions = listOf(
        DelayOption(150L, "0.15s", "0.15s / mã"),
        DelayOption(250L, "0.25s", "0.25s / mã"),
        DelayOption(400L, "0.4s", "0.4s / mã"),
        DelayOption(600L, "0.6s", "0.6s / mã"),
        DelayOption(1000L, "1.0s", "1.0s / mã"),
        DelayOption(1500L, "1.5s", "1.5s / mã"),
        DelayOption(2000L, "2.0s", "2.0s / mã"),
        DelayOption(3000L, "3.0s", "3.0s / mã"),
        DelayOption(5000L, "5.0s", "5.0s / mã")
    )

    private val handler = Handler(Looper.getMainLooper())
    private var queue: List<ScanStepEntry> = emptyList()
    private var cursorIndex: Int = 0
    private var isAutoFiring: Boolean = false
    private var resumePendingAfterRefocus: Boolean = false
    private var resumePendingSinceMs: Long = 0L
    private var waitingFocusRetries: Int = 0
    private var isSyncing: Boolean = false
    private var statusMessage: String = ""

    // Root & themeable views
    private var deckContainer: LinearLayout? = null
    private var topDivider: View? = null
    private var statusDot: View? = null
    private var progressLabel: TextView? = null
    private var switchKeyBtn: FrameLayout? = null
    private var switchKeyIcon: ImageView? = null

    private var syncPill: LinearLayout? = null
    private var syncPillIcon: ImageView? = null
    private var syncPillText: TextView? = null

    private var resetPill: LinearLayout? = null
    private var resetPillIcon: ImageView? = null
    private var resetPillText: TextView? = null

    private var themePill: LinearLayout? = null
    private var themePillIcon: ImageView? = null
    private var themePillText: TextView? = null

    private var skuCard: LinearLayout? = null
    private var skuCodeText: TextView? = null
    private var skuSeqText: TextView? = null
    private var statusSubText: TextView? = null

    private var prevBtn: FrameLayout? = null
    private var prevIcon: ImageView? = null
    private var playBtn: LinearLayout? = null
    private var playIcon: ImageView? = null
    private var playLabel: TextView? = null
    private var stepOneBtn: LinearLayout? = null
    private var stepOneLabel: TextView? = null
    private var stepOneIcon: ImageView? = null
    private var nextBtn: FrameLayout? = null
    private var nextIcon: ImageView? = null

    private var delayTrigger: LinearLayout? = null
    private var delayClockIcon: ImageView? = null
    private var delayValueText: TextView? = null
    private var delayChevronIcon: ImageView? = null

    private var enterToggleBtn: LinearLayout? = null
    private var enterToggleIcon: ImageView? = null
    private var enterToggleLabel: TextView? = null

    private var backspaceBtn: FrameLayout? = null
    private var backspaceIcon: ImageView? = null

    private var newlineBtn: FrameLayout? = null
    private var newlineIcon: ImageView? = null

    // In-IME Delay Picker Overlay (never uses AlertDialog/Spinner so it never crashes on MIUI/Android IME)
    private var delayOverlay: FrameLayout? = null
    private var delaySheet: LinearLayout? = null
    private var delaySheetTitle: TextView? = null
    private var delaySheetCloseBtn: TextView? = null
    private val delayOptionChips = mutableListOf<Pair<DelayOption, TextView>>()

    private val autoFireRunnable = object : Runnable {
        override fun run() {
            if (!isAutoFiring) return
            fireNextEntry(fromAutoLoop = true)
        }
    }

    override fun onEvaluateFullscreenMode(): Boolean = false

    override fun onConfigurationChanged(newConfig: Configuration) {
        super.onConfigurationChanged(newConfig)
        refreshUi()
    }

    override fun onCreateInputView(): View {
        delayOptionChips.clear()

        val rootFrame = FrameLayout(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT
            )
        }

        val outerCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT
            )
        }

        val divider = View(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(1f).coerceAtLeast(1)
            )
        }
        topDivider = divider
        outerCol.addView(divider)

        val deck = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16f), dp(14f), dp(16f), dp(16f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }
        deckContainer = deck

        // ── Row 1: Top Status & Utility Bar ─────────────────────────────────
        val topRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(12f) }
        }

        val leftStatus = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }

        val dot = View(this).apply {
            layoutParams = LinearLayout.LayoutParams(dp(8f), dp(8f)).apply {
                rightMargin = dp(8f)
            }
        }
        statusDot = dot

        val prog = TextView(this).apply {
            text = "0/0"
            textSize = 15f
            typeface = Typeface.create("sans-serif-medium", Typeface.BOLD)
            maxLines = 1
        }
        progressLabel = prog

        val kbSwitchIcon = ImageView(this).apply {
            setImageResource(R.drawable.ic_kb_globe)
            scaleType = ImageView.ScaleType.FIT_CENTER
            layoutParams = FrameLayout.LayoutParams(dp(14f), dp(14f), Gravity.CENTER)
        }
        switchKeyIcon = kbSwitchIcon
        val kbSwitch = FrameLayout(this).apply {
            contentDescription = "Đổi bàn phím"
            layoutParams = LinearLayout.LayoutParams(dp(28f), dp(28f)).apply {
                leftMargin = dp(8f)
            }
            addView(kbSwitchIcon)
            setOnClickListener { switchToPreviousOrPicker() }
        }
        switchKeyBtn = kbSwitch

        leftStatus.addView(dot)
        leftStatus.addView(prog)
        leftStatus.addView(kbSwitch)

        val pillsRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        val syncTriple = buildTopPill(R.drawable.ic_sync, "Đồng bộ", marginLeftDp = 0f) {
            triggerKeyboardSync()
        }
        syncPill = syncTriple.first
        syncPillIcon = syncTriple.second
        syncPillText = syncTriple.third

        val resetTriple = buildTopPill(R.drawable.ic_kb_restart, "0", marginLeftDp = 4f) {
            stopAutoFire()
            cursorIndex = 0
            BarcodeQueueStore.setCursor(this, 0)
            pushProgressToCloud("idle")
            statusMessage = if (queue.isNotEmpty()) {
                "Đã đặt lại về lượt 1/\${queue.size}"
            } else {
                "Đã đặt lại về mã đầu tiên"
            }
            refreshUi()
        }
        resetPill = resetTriple.first
        resetPillIcon = resetTriple.second
        resetPillText = resetTriple.third

        val themeTriple = buildTopPill(R.drawable.ic_kb_contrast, "Hệ thống", marginLeftDp = 4f) {
            val nextMode = BarcodeQueueStore.cycleThemeMode(this)
            val modeLabel = when (nextMode) {
                BarcodeQueueStore.THEME_LIGHT -> "Chế độ Sáng"
                BarcodeQueueStore.THEME_DARK -> "Chế độ Tối"
                else -> "Tự động theo hệ thống"
            }
            statusMessage = "Giao diện: \$modeLabel"
            refreshUi()
        }
        themePill = themeTriple.first
        themePillIcon = themeTriple.second
        themePillText = themeTriple.third

        pillsRow.addView(syncTriple.first)
        pillsRow.addView(resetTriple.first)
        pillsRow.addView(themeTriple.first)

        topRow.addView(leftStatus)
        topRow.addView(pillsRow)
        deck.addView(topRow)

        // ── Row 2: Active SKU Display Box ───────────────────────────────────
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12f), dp(12f), dp(12f), dp(12f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(12f) }
        }
        skuCard = card

        val skuTopLine = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }

        val codeTv = TextView(this).apply {
            text = "Chưa có mã sản phẩm"
            textSize = 12.5f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.MIDDLE
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                rightMargin = dp(8f)
            }
        }
        skuCodeText = codeTv

        val seqTv = TextView(this).apply {
            text = ""
            textSize = 11f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            maxLines = 1
            visibility = View.GONE
        }
        skuSeqText = seqTv

        skuTopLine.addView(codeTv)
        skuTopLine.addView(seqTv)

        val subTv = TextView(this).apply {
            text = "Bấm Đồng bộ để tải danh sách từ QRBatch Web"
            textSize = 12f
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            setPadding(0, dp(4f), 0, 0)
        }
        statusSubText = subTv

        card.addView(skuTopLine)
        card.addView(subTv)
        deck.addView(card)

        // ── Row 3: Primary Transport & Action Row (44dp | 1fr | 1fr | 44dp) ─
        val actionRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(44f)
            ).apply { bottomMargin = dp(12f) }
        }

        val pIcon = ImageView(this).apply {
            setImageResource(R.drawable.ic_kb_chevron_left)
            scaleType = ImageView.ScaleType.FIT_CENTER
            layoutParams = FrameLayout.LayoutParams(dp(20f), dp(20f), Gravity.CENTER)
        }
        prevIcon = pIcon
        val pBtn = FrameLayout(this).apply {
            contentDescription = "Mã trước"
            layoutParams = LinearLayout.LayoutParams(dp(44f), dp(44f))
            addView(pIcon)
            setOnClickListener {
                stopAutoFire()
                if (queue.isNotEmpty()) {
                    cursorIndex = (cursorIndex - 1).coerceAtLeast(0)
                    BarcodeQueueStore.setCursor(this@BarcodeImeService, cursorIndex)
                    pushProgressToCloud("paused")
                    statusMessage = "Đã lùi về lượt \${(cursorIndex + 1).coerceAtMost(queue.size)}/\${queue.size}"
                    refreshUi()
                }
            }
        }
        prevBtn = pBtn

        val plIcon = ImageView(this).apply {
            setImageResource(R.drawable.ic_kb_play)
            scaleType = ImageView.ScaleType.FIT_CENTER
            layoutParams = LinearLayout.LayoutParams(dp(18f), dp(18f)).apply {
                rightMargin = dp(4f)
            }
        }
        playIcon = plIcon
        val plLabel = TextView(this).apply {
            text = "Tự bắn"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.WHITE)
            maxLines = 1
        }
        playLabel = plLabel
        val plBtn = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(0, dp(44f), 1f).apply {
                leftMargin = dp(8f)
            }
            addView(plIcon)
            addView(plLabel)
            setOnClickListener {
                if (isAutoFiring) {
                    stopAutoFire()
                    pushProgressToCloud("paused")
                    statusMessage = "Đã tạm dừng ở lượt \$cursorIndex/\${queue.size} (đã đồng bộ)"
                    refreshUi()
                } else {
                    startAutoFire()
                }
            }
        }
        playBtn = plBtn

        val sLabel = TextView(this).apply {
            text = "+1 Mã"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            maxLines = 1
        }
        stepOneLabel = sLabel
        val sIcon = ImageView(this).apply {
            setImageResource(R.drawable.ic_kb_return)
            scaleType = ImageView.ScaleType.FIT_CENTER
            layoutParams = LinearLayout.LayoutParams(dp(16f), dp(16f)).apply {
                leftMargin = dp(4f)
            }
        }
        stepOneIcon = sIcon
        val sBtn = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(0, dp(44f), 1f).apply {
                leftMargin = dp(8f)
            }
            addView(sLabel)
            addView(sIcon)
            setOnClickListener {
                stopAutoFire()
                if (queue.isEmpty()) {
                    reloadQueueFromStore()
                }
                if (queue.isEmpty()) {
                    statusMessage = "Chưa có danh sách mã — bấm Đồng bộ"
                    refreshUi()
                    return@setOnClickListener
                }
                if (cursorIndex >= queue.size) {
                    cursorIndex = 0
                }
                fireNextEntry(fromAutoLoop = false)
            }
        }
        stepOneBtn = sBtn

        val nIcon = ImageView(this).apply {
            setImageResource(R.drawable.ic_kb_chevron_right)
            scaleType = ImageView.ScaleType.FIT_CENTER
            layoutParams = FrameLayout.LayoutParams(dp(20f), dp(20f), Gravity.CENTER)
        }
        nextIcon = nIcon
        val nBtn = FrameLayout(this).apply {
            contentDescription = "Mã tiếp theo"
            layoutParams = LinearLayout.LayoutParams(dp(44f), dp(44f)).apply {
                leftMargin = dp(8f)
            }
            addView(nIcon)
            setOnClickListener {
                stopAutoFire()
                if (queue.isNotEmpty()) {
                    cursorIndex = (cursorIndex + 1).coerceAtMost(queue.size)
                    BarcodeQueueStore.setCursor(this@BarcodeImeService, cursorIndex)
                    pushProgressToCloud(if (cursorIndex >= queue.size) "completed" else "paused")
                    statusMessage = if (cursorIndex >= queue.size) {
                        "Đã đến cuối danh sách (\${queue.size}/\${queue.size})"
                    } else {
                        "Đã chuyển đến lượt \${cursorIndex + 1}/\${queue.size}"
                    }
                    refreshUi()
                }
            }
        }
        nextBtn = nBtn

        actionRow.addView(pBtn)
        actionRow.addView(plBtn)
        actionRow.addView(sBtn)
        actionRow.addView(nBtn)
        deck.addView(actionRow)

        // ── Row 4: Bottom Controls (Delay Select + Enter + Backspace + Newline) ─
        val bottomRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(36f)
            )
        }

        val clockIv = ImageView(this).apply {
            setImageResource(R.drawable.ic_kb_schedule)
            scaleType = ImageView.ScaleType.FIT_CENTER
            layoutParams = LinearLayout.LayoutParams(dp(16f), dp(16f)).apply {
                rightMargin = dp(6f)
            }
        }
        delayClockIcon = clockIv

        val delayTv = TextView(this).apply {
            text = "1.0s / mã"
            textSize = 12f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        delayValueText = delayTv

        val chevronIv = ImageView(this).apply {
            setImageResource(R.drawable.ic_kb_expand_more)
            scaleType = ImageView.ScaleType.FIT_CENTER
            layoutParams = LinearLayout.LayoutParams(dp(16f), dp(16f)).apply {
                leftMargin = dp(4f)
            }
        }
        delayChevronIcon = chevronIv

        val delayBox = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(10f), 0, dp(8f), 0)
            layoutParams = LinearLayout.LayoutParams(0, dp(36f), 1f)
            addView(clockIv)
            addView(delayTv)
            addView(chevronIv)
            setOnClickListener { showDelayOverlay() }
        }
        delayTrigger = delayBox

        val eIcon = ImageView(this).apply {
            setImageResource(R.drawable.ic_kb_return)
            scaleType = ImageView.ScaleType.FIT_CENTER
            layoutParams = LinearLayout.LayoutParams(dp(14f), dp(14f)).apply {
                rightMargin = dp(4f)
            }
        }
        enterToggleIcon = eIcon
        val eLabel = TextView(this).apply {
            text = "Enter"
            textSize = 11.5f
            typeface = Typeface.DEFAULT_BOLD
            maxLines = 1
        }
        enterToggleLabel = eLabel
        val eBtn = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            setPadding(dp(9f), 0, dp(9f), 0)
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, dp(36f)).apply {
                leftMargin = dp(8f)
            }
            addView(eIcon)
            addView(eLabel)
            setOnClickListener {
                val nextMode = BarcodeQueueStore.toggleEnterEnabled(this@BarcodeImeService)
                statusMessage = if (nextMode == BarcodeQueueStore.SUBMIT_NONE) {
                    "Đã tắt tự nhấn Enter sau khi nhập mã"
                } else {
                    "Đã bật tự nhấn Enter sau khi nhập mã"
                }
                refreshUi()
            }
            setOnLongClickListener {
                val nextMode = BarcodeQueueStore.cycleSubmitMode(this@BarcodeImeService)
                statusMessage = when (nextMode) {
                    BarcodeQueueStore.SUBMIT_ACTION -> "Chế độ gửi: Phím Action của bàn phím"
                    BarcodeQueueStore.SUBMIT_NEWLINE -> "Chế độ gửi: Ký tự xuống dòng"
                    BarcodeQueueStore.SUBMIT_NONE -> "Chế độ gửi: Chỉ nhập mã (không Enter)"
                    else -> "Chế độ gửi: Phím Enter (máy bắn mã vạch)"
                }
                refreshUi()
                true
            }
        }
        enterToggleBtn = eBtn

        val bsIcon = ImageView(this).apply {
            setImageResource(R.drawable.ic_kb_backspace)
            scaleType = ImageView.ScaleType.FIT_CENTER
            layoutParams = FrameLayout.LayoutParams(dp(16f), dp(16f), Gravity.CENTER)
        }
        backspaceIcon = bsIcon
        val bsBtn = FrameLayout(this).apply {
            contentDescription = "Xóa ký tự"
            layoutParams = LinearLayout.LayoutParams(dp(36f), dp(36f)).apply {
                leftMargin = dp(4f)
            }
            addView(bsIcon)
            setOnClickListener {
                sendSingleBackspace()
                statusMessage = "Đã gửi phím Backspace"
                refreshUi()
            }
            setOnLongClickListener {
                clearCurrentInputText()
                statusMessage = "Đã xóa toàn bộ ô nhập"
                refreshUi()
                true
            }
        }
        backspaceBtn = bsBtn

        val nlIcon = ImageView(this).apply {
            setImageResource(R.drawable.ic_kb_newline)
            scaleType = ImageView.ScaleType.FIT_CENTER
            layoutParams = FrameLayout.LayoutParams(dp(16f), dp(16f), Gravity.CENTER)
        }
        newlineIcon = nlIcon
        val nlBtn = FrameLayout(this).apply {
            contentDescription = "Xuống dòng"
            layoutParams = LinearLayout.LayoutParams(dp(36f), dp(36f)).apply {
                leftMargin = dp(4f)
            }
            addView(nlIcon)
            setOnClickListener {
                val ic = currentInputConnection
                if (ic != null) {
                    val mode = BarcodeQueueStore.getSubmitMode(this@BarcodeImeService)
                    val targetMode = if (mode == BarcodeQueueStore.SUBMIT_NONE) {
                        BarcodeQueueStore.SUBMIT_ENTER
                    } else {
                        mode
                    }
                    dispatchSubmit(ic, currentInputEditorInfo, targetMode)
                    statusMessage = "Đã gửi phím Xuống dòng"
                    refreshUi()
                }
            }
        }
        newlineBtn = nlBtn

        bottomRow.addView(delayBox)
        bottomRow.addView(eBtn)
        bottomRow.addView(bsBtn)
        bottomRow.addView(nlBtn)
        deck.addView(bottomRow)

        outerCol.addView(deck)
        rootFrame.addView(outerCol)

        // ── In-IME Delay Picker Overlay (3x3 Apple-style Grid) ──────────────
        val overlay = FrameLayout(this).apply {
            visibility = View.GONE
            isClickable = true
            isFocusable = true
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            setOnClickListener { hideDelayOverlay() }
        }
        delayOverlay = overlay

        val sheet = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            isClickable = true
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.CENTER
            )
        }
        delaySheet = sheet

        val sheetHeader = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(8f) }
        }

        val sheetTitle = TextView(this).apply {
            text = "Chọn độ trễ (giây / mã)"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        delaySheetTitle = sheetTitle

        val closeBtn = TextView(this).apply {
            text = "Đóng"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setPadding(dp(10f), dp(4f), dp(10f), dp(4f))
            setOnClickListener { hideDelayOverlay() }
        }
        delaySheetCloseBtn = closeBtn

        sheetHeader.addView(sheetTitle)
        sheetHeader.addView(closeBtn)
        sheet.addView(sheetHeader)

        for (rowIdx in 0 until 3) {
            val gridRow = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply {
                    if (rowIdx > 0) topMargin = dp(6f)
                }
            }
            for (colIdx in 0 until 3) {
                val opt = delayOptions[rowIdx * 3 + colIdx]
                val chip = TextView(this).apply {
                    text = opt.fullLabel
                    textSize = 11.5f
                    typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
                    gravity = Gravity.CENTER
                    maxLines = 1
                    layoutParams = LinearLayout.LayoutParams(0, dp(34f), 1f).apply {
                        if (colIdx > 0) leftMargin = dp(6f)
                    }
                    setOnClickListener {
                        BarcodeQueueStore.setFireIntervalMs(this@BarcodeImeService, opt.ms)
                        statusMessage = "Độ trễ nhập: \${opt.fullLabel}"
                        hideDelayOverlay()
                        refreshUi()
                    }
                }
                delayOptionChips.add(opt to chip)
                gridRow.addView(chip)
            }
            sheet.addView(gridRow)
        }

        overlay.addView(sheet)
        rootFrame.addView(overlay)

        reloadQueueFromStore()
        refreshUi()
        return rootFrame
    }

    override fun onStartInputView(info: EditorInfo?, restarting: Boolean) {
        super.onStartInputView(info, restarting)
        hideDelayOverlay()
        reloadQueueFromStore()
        val now = SystemClock.uptimeMillis()
        if (isAutoFiring && cursorIndex < queue.size) {
            waitingFocusRetries = 0
            refreshUi()
        } else if (
            resumePendingAfterRefocus &&
            (now - resumePendingSinceMs) <= 20_000L &&
            queue.isNotEmpty() &&
            cursorIndex < queue.size
        ) {
            resumePendingAfterRefocus = false
            waitingFocusRetries = 0
            isAutoFiring = true
            statusMessage = "Đang tự động nhập tiếp lượt \${cursorIndex + 1}/\${queue.size}..."
            refreshUi()
            val delayMs = BarcodeQueueStore.getFireIntervalMs(this).coerceAtLeast(250L)
            handler.removeCallbacks(autoFireRunnable)
            handler.postDelayed(autoFireRunnable, delayMs)
        } else {
            refreshUi()
            if (queue.isNotEmpty() && !isSyncing && FirebaseSyncClient.getChannelId(this).isNotBlank()) {
                pullRemoteProgress(silent = true)
            }
        }
        if (queue.isEmpty() && !isSyncing && FirebaseSyncClient.getChannelId(this).isNotBlank()) {
            triggerKeyboardSync(silent = true)
        }
    }

    override fun onFinishInputView(finishingInput: Boolean) {
        if (isAutoFiring && cursorIndex < queue.size) {
            resumePendingAfterRefocus = true
            resumePendingSinceMs = SystemClock.uptimeMillis()
            stopAutoFire(clearResume = false)
            pushProgressToCloud("paused")
        } else {
            stopAutoFire(clearResume = true)
        }
        hideDelayOverlay()
        super.onFinishInputView(finishingInput)
    }

    override fun onDestroy() {
        stopAutoFire(clearResume = true)
        super.onDestroy()
    }

    private fun showDelayOverlay() {
        refreshDelayOptionStyles(resolvePalette())
        delayOverlay?.visibility = View.VISIBLE
    }

    private fun hideDelayOverlay() {
        delayOverlay?.visibility = View.GONE
    }

    private fun isDarkActive(): Boolean {
        return when (BarcodeQueueStore.getThemeMode(this)) {
            BarcodeQueueStore.THEME_DARK -> true
            BarcodeQueueStore.THEME_LIGHT -> false
            else -> {
                val mask = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK
                mask == Configuration.UI_MODE_NIGHT_YES
            }
        }
    }

    private fun resolvePalette(): KbPalette {
        val dark = isDarkActive()
        return if (dark) {
            KbPalette(
                bg = Color.parseColor("#0F1117"),
                cardBg = Color.parseColor("#181B24"),
                pillBg = Color.parseColor("#181B24"),
                border = Color.parseColor("#2D3240"),
                primaryInk = Color.parseColor("#F9FAFB"),
                mutedInk = Color.parseColor("#9CA3AF"),
                primaryAccent = Color.parseColor("#60A5FA"),
                skuInk = Color.parseColor("#10B981"),
                enterActiveBg = Color.parseColor("#1E3A8A"),
                enterActiveBorder = Color.parseColor("#60A5FA"),
                enterActiveInk = Color.parseColor("#DBEAFE"),
                idleDot = Color.parseColor("#6B7280"),
                cobalt = Color.parseColor("#1D4ED8"),
                syncGreen = Color.parseColor("#10B981"),
                syncGreenInk = Color.parseColor("#0F172A"),
                pinAmber = Color.parseColor("#B45309"),
                deleteRed = Color.parseColor("#DC2626"),
                overlayScrim = Color.parseColor("#D90F1117")
            )
        } else {
            KbPalette(
                bg = Color.parseColor("#FFFFFF"),
                cardBg = Color.parseColor("#F8F9FB"),
                pillBg = Color.parseColor("#F3F4F6"),
                border = Color.parseColor("#E5E7EB"),
                primaryInk = Color.parseColor("#111827"),
                mutedInk = Color.parseColor("#6A707E"),
                primaryAccent = Color.parseColor("#1D4ED8"),
                skuInk = Color.parseColor("#1D4ED8"),
                enterActiveBg = Color.parseColor("#EFF6FF"),
                enterActiveBorder = Color.parseColor("#1D4ED8"),
                enterActiveInk = Color.parseColor("#1E40AF"),
                idleDot = Color.parseColor("#9CA3AF"),
                cobalt = Color.parseColor("#1D4ED8"),
                syncGreen = Color.parseColor("#10B981"),
                syncGreenInk = Color.parseColor("#0F172A"),
                pinAmber = Color.parseColor("#B45309"),
                deleteRed = Color.parseColor("#DC2626"),
                overlayScrim = Color.parseColor("#CC111827")
            )
        }
    }

    private fun applySystemBarTint(dark: Boolean, bgColor: Int) {
        try {
            val win = window?.window ?: return
            win.navigationBarColor = bgColor
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                @Suppress("DEPRECATION")
                val flags = win.decorView.systemUiVisibility
                @Suppress("DEPRECATION")
                win.decorView.systemUiVisibility = if (dark) {
                    flags and View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR.inv()
                } else {
                    flags or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
                }
            }
        } catch (_: Exception) {
            // ignore OEM window restrictions
        }
    }

    private fun reloadQueueFromStore() {
        queue = BarcodeQueueStore.loadExpandedQueue(this)
        cursorIndex = BarcodeQueueStore.getCursor(this).coerceIn(0, queue.size)
    }

    private fun startAutoFire() {
        reloadQueueFromStore()
        if (queue.isEmpty()) {
            statusMessage = "Chưa có mã sản phẩm — bấm Đồng bộ trước"
            refreshUi()
            return
        }
        if (currentInputConnection == null) {
            statusMessage = "Chạm vào ô nhập mã trước rồi bấm Tự bắn"
            refreshUi()
            return
        }
        if (cursorIndex >= queue.size) {
            cursorIndex = 0
            BarcodeQueueStore.setCursor(this, 0)
        }
        resumePendingAfterRefocus = false
        waitingFocusRetries = 0
        isAutoFiring = true
        statusMessage = "Đang tự động nhập ở lượt \${(cursorIndex + 1).coerceAtMost(queue.size)}/\${queue.size}..."
        refreshUi()
        handler.removeCallbacks(autoFireRunnable)
        handler.post(autoFireRunnable)
    }

    private fun stopAutoFire(clearResume: Boolean = true) {
        isAutoFiring = false
        waitingFocusRetries = 0
        handler.removeCallbacks(autoFireRunnable)
        if (clearResume) {
            resumePendingAfterRefocus = false
        }
    }

    private fun fireNextEntry(fromAutoLoop: Boolean) {
        if (queue.isEmpty()) {
            stopAutoFire(clearResume = true)
            refreshUi()
            return
        }
        if (cursorIndex >= queue.size) {
            stopAutoFire(clearResume = true)
            statusMessage = "✓ Đã nhập xong toàn bộ \${queue.size}/\${queue.size} mã"
            refreshUi()
            return
        }
        val ic = currentInputConnection
        if (ic == null) {
            if (fromAutoLoop && isAutoFiring && waitingFocusRetries < 15) {
                waitingFocusRetries += 1
                statusMessage = "Đang chờ ô nhập sẵn sàng (\$cursorIndex/\${queue.size})..."
                refreshUi()
                handler.removeCallbacks(autoFireRunnable)
                handler.postDelayed(autoFireRunnable, 200L)
                return
            }
            resumePendingAfterRefocus = true
            resumePendingSinceMs = SystemClock.uptimeMillis()
            stopAutoFire(clearResume = false)
            statusMessage = "Chờ chạm lại ô nhập để kiểm tiếp (\$cursorIndex/\${queue.size})"
            refreshUi()
            return
        }

        waitingFocusRetries = 0
        val entry = queue[cursorIndex]
        ic.beginBatchEdit()
        ic.commitText(entry.code, 1)
        ic.endBatchEdit()

        val mode = BarcodeQueueStore.getSubmitMode(this)
        val editorInfo = currentInputEditorInfo
        val submitDelayMs = if (mode != BarcodeQueueStore.SUBMIT_NONE) 35L else 0L
        if (mode != BarcodeQueueStore.SUBMIT_NONE) {
            handler.postDelayed({
                val activeIc = currentInputConnection ?: return@postDelayed
                dispatchSubmit(activeIc, editorInfo, mode)
            }, submitDelayMs)
        }

        cursorIndex += 1
        BarcodeQueueStore.setCursor(this, cursorIndex)

        if (cursorIndex >= queue.size) {
            stopAutoFire(clearResume = true)
            pushProgressToCloud("completed", entry.code)
            statusMessage = "✓ Đã nhập xong toàn bộ \${queue.size}/\${queue.size} mã!"
            refreshUi()
            return
        }

        if (!fromAutoLoop) {
            pushProgressToCloud("paused", entry.code)
        } else if (cursorIndex % 5 == 0) {
            pushProgressToCloud("running", entry.code)
        }

        statusMessage = if (fromAutoLoop) {
            "Đang tự động nhập ở lượt \$cursorIndex/\${queue.size}..."
        } else {
            "Đã nhập +1 mã (\$cursorIndex/\${queue.size})"
        }
        refreshUi()

        if (fromAutoLoop && isAutoFiring) {
            val delayMs = BarcodeQueueStore.getFireIntervalMs(this)
            handler.removeCallbacks(autoFireRunnable)
            handler.postDelayed(autoFireRunnable, submitDelayMs + delayMs)
        }
    }

    private fun pushProgressToCloud(status: String, lastCode: String = "") {
        val codeToSend = lastCode.ifBlank {
            if (queue.isNotEmpty() && cursorIndex < queue.size) queue[cursorIndex].code else ""
        }
        FirebaseSyncClient.pushCheckProgress(
            context = this,
            cursorIndex = cursorIndex,
            totalSteps = queue.size,
            status = status,
            lastCode = codeToSend
        )
    }

    private fun pullRemoteProgress(silent: Boolean) {
        FirebaseSyncClient.fetchCheckProgress(this) { remote ->
            if (remote == null || isAutoFiring || queue.isEmpty()) return@fetchCheckProgress
            if (remote.totalSteps > 0 && remote.totalSteps != queue.size && remote.cursorIndex > queue.size) {
                return@fetchCheckProgress
            }
            val clamped = remote.cursorIndex.coerceIn(0, queue.size)
            if (clamped != cursorIndex) {
                cursorIndex = clamped
                BarcodeQueueStore.setCursor(this, cursorIndex)
                statusMessage = if (cursorIndex >= queue.size) {
                    "Đã hoàn tất \${queue.size}/\${queue.size} (\${remote.updatedByLabel})"
                } else {
                    "Tiếp từ lượt \${cursorIndex + 1}/\${queue.size} (\${remote.updatedByLabel})"
                }
                refreshUi()
            } else if (!silent && remote.status == "paused" && cursorIndex > 0) {
                statusMessage = "Đang tạm dừng lượt \$cursorIndex/\${queue.size} (\${remote.updatedByLabel})"
                refreshUi()
            }
        }
    }

    private fun dispatchSubmit(ic: InputConnection, editorInfo: EditorInfo?, mode: String) {
        when (mode) {
            BarcodeQueueStore.SUBMIT_NONE -> Unit
            BarcodeQueueStore.SUBMIT_ACTION -> {
                val rawAction = (editorInfo?.imeOptions ?: 0) and EditorInfo.IME_MASK_ACTION
                val targetAction = when (rawAction) {
                    EditorInfo.IME_ACTION_SEARCH,
                    EditorInfo.IME_ACTION_GO,
                    EditorInfo.IME_ACTION_SEND,
                    EditorInfo.IME_ACTION_NEXT,
                    EditorInfo.IME_ACTION_DONE -> rawAction
                    else -> EditorInfo.IME_ACTION_DONE
                }
                ic.performEditorAction(targetAction)
            }
            BarcodeQueueStore.SUBMIT_NEWLINE -> {
                ic.commitText("\\n", 1)
            }
            else -> {
                val now = SystemClock.uptimeMillis()
                ic.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_ENTER, 0))
                ic.sendKeyEvent(KeyEvent(now, now + 15L, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_ENTER, 0))
            }
        }
    }

    private fun sendSingleBackspace() {
        val ic = currentInputConnection ?: return
        val selected = ic.getSelectedText(0)
        if (!selected.isNullOrEmpty()) {
            ic.commitText("", 1)
            return
        }
        val deleted = ic.deleteSurroundingText(1, 0)
        if (!deleted) {
            val now = SystemClock.uptimeMillis()
            ic.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_DEL, 0))
            ic.sendKeyEvent(KeyEvent(now, now + 15L, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_DEL, 0))
        }
    }

    private fun clearCurrentInputText() {
        val ic = currentInputConnection ?: return
        val before = ic.getTextBeforeCursor(200, 0)?.length ?: 0
        val after = ic.getTextAfterCursor(200, 0)?.length ?: 0
        if (before > 0 || after > 0) {
            ic.deleteSurroundingText(before, after)
        } else {
            val now = SystemClock.uptimeMillis()
            ic.sendKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, KeyEvent.KEYCODE_DEL, 0))
            ic.sendKeyEvent(KeyEvent(now, now + 15L, KeyEvent.ACTION_UP, KeyEvent.KEYCODE_DEL, 0))
        }
    }

    private fun triggerKeyboardSync(silent: Boolean = false) {
        if (isSyncing) return
        stopAutoFire()
        isSyncing = true
        statusMessage = "Đang đồng bộ danh sách mã mới nhất..."
        refreshUi()
        FirebaseSyncClient.fetchLatest(this, forceApply = true) { res ->
            isSyncing = false
            reloadQueueFromStore()
            statusMessage = if (res.success) {
                "Đã đồng bộ \${queue.size} mã (\${BarcodeQueueStore.getProductCount(this)} SP)"
            } else {
                res.message
            }
            refreshUi()
            if (res.success) {
                pullRemoteProgress(silent = silent)
            }
            if (!silent && res.success) {
                Toast.makeText(
                    this,
                    "Đã đồng bộ \${queue.size} mã từ QRBatch Web!",
                    Toast.LENGTH_SHORT
                ).show()
            }
        }
    }

    private fun switchToPreviousOrPicker() {
        stopAutoFire()
        val switched = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            try {
                switchToPreviousInputMethod()
            } catch (_: Exception) {
                false
            }
        } else {
            false
        }
        if (!switched) {
            try {
                val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as? InputMethodManager
                imm?.showInputMethodPicker()
            } catch (_: Exception) {
                // ignore
            }
        }
    }

    private fun refreshUi() {
        val dark = isDarkActive()
        val p = resolvePalette()
        applySystemBarTint(dark, p.bg)

        // Root & divider
        deckContainer?.setBackgroundColor(p.bg)
        topDivider?.setBackgroundColor(p.border)

        val total = queue.size
        val clamped = cursorIndex.coerceIn(0, total)
        val isPausedMid = !isAutoFiring && clamped in 1 until total

        // Row 1: Status dot + counter + switcher + 3 pills
        statusDot?.background = makeCircleBg(
            when {
                isAutoFiring -> p.syncGreen
                isPausedMid -> p.pinAmber
                else -> p.idleDot
            }
        )
        progressLabel?.apply {
            text = "\$clamped/\$total"
            setTextColor(p.primaryInk)
        }
        switchKeyBtn?.background = makeRoundedBg(p.pillBg, 999f, p.border)
        switchKeyIcon?.setColorFilter(p.mutedInk)

        syncPill?.background = makeRoundedBg(p.pillBg, 999f, p.border)
        syncPillIcon?.setColorFilter(p.mutedInk)
        syncPillText?.apply {
            text = if (isSyncing) "Đang tải..." else "Đồng bộ"
            setTextColor(p.primaryInk)
        }

        resetPill?.background = makeRoundedBg(p.pillBg, 999f, p.border)
        resetPillIcon?.setColorFilter(p.mutedInk)
        resetPillText?.setTextColor(p.primaryInk)

        val themeMode = BarcodeQueueStore.getThemeMode(this)
        themePill?.background = makeRoundedBg(p.pillBg, 999f, p.border)
        themePillIcon?.apply {
            setImageResource(
                when (themeMode) {
                    BarcodeQueueStore.THEME_LIGHT -> R.drawable.ic_sun
                    BarcodeQueueStore.THEME_DARK -> R.drawable.ic_moon
                    else -> R.drawable.ic_kb_contrast
                }
            )
            setColorFilter(p.primaryAccent)
        }
        themePillText?.apply {
            text = when (themeMode) {
                BarcodeQueueStore.THEME_LIGHT -> "Sáng"
                BarcodeQueueStore.THEME_DARK -> "Tối"
                else -> "Hệ thống"
            }
            setTextColor(p.primaryInk)
        }

        // Row 2: Active SKU Display Box
        skuCard?.background = makeRoundedBg(p.cardBg, 14f, p.border)
        if (total == 0) {
            skuCodeText?.apply {
                text = "Chưa có danh sách mã sản phẩm"
                setTextColor(p.mutedInk)
            }
            skuSeqText?.visibility = View.GONE
            statusSubText?.apply {
                text = statusMessage.ifBlank { "Mở QRBatch Web đồng bộ rồi bấm Đồng bộ" }
                setTextColor(p.mutedInk)
            }
        } else if (clamped >= total) {
            skuCodeText?.apply {
                text = "✓ Hoàn tất \$total/\$total mã"
                setTextColor(p.skuInk)
            }
            skuSeqText?.visibility = View.GONE
            statusSubText?.apply {
                text = statusMessage.ifBlank { "Bấm Tự bắn để chạy lại từ đầu hoặc đặt lại về 0" }
                setTextColor(p.mutedInk)
            }
        } else {
            val nextEntry = queue[clamped]
            skuCodeText?.apply {
                text = nextEntry.code
                setTextColor(p.skuInk)
            }
            if (nextEntry.totalForProduct > 1) {
                skuSeqText?.apply {
                    visibility = View.VISIBLE
                    text = "(\${nextEntry.seq}/\${nextEntry.totalForProduct})"
                    setTextColor(p.skuInk)
                }
            } else {
                skuSeqText?.visibility = View.GONE
            }
            val defaultSub = when {
                isPausedMid -> "Đã tạm dừng ở lượt \$clamped/\$total"
                nextEntry.name.isNotBlank() -> nextEntry.name
                else -> "Sẵn sàng nhập mã lượt \${clamped + 1}/\$total"
            }
            statusSubText?.apply {
                text = statusMessage.ifBlank { defaultSub }
                setTextColor(p.mutedInk)
            }
        }

        // Row 3: Primary Transport & Action Row
        prevBtn?.background = makeRoundedBg(p.pillBg, 12f, p.border)
        prevIcon?.setColorFilter(p.primaryInk)
        nextBtn?.background = makeRoundedBg(p.pillBg, 12f, p.border)
        nextIcon?.setColorFilter(p.primaryInk)

        playBtn?.background = makeRoundedBg(p.cobalt, 12f)
        playIcon?.apply {
            setImageResource(if (isAutoFiring) R.drawable.ic_kb_pause else R.drawable.ic_kb_play)
            setColorFilter(Color.WHITE)
        }
        playLabel?.text = when {
            isAutoFiring -> "Tạm dừng"
            isPausedMid -> "Tiếp"
            else -> "Tự bắn"
        }

        stepOneBtn?.background = makeRoundedBg(p.syncGreen, 12f)
        stepOneLabel?.setTextColor(p.syncGreenInk)
        stepOneIcon?.setColorFilter(p.syncGreenInk)

        // Row 4: Bottom Controls
        delayTrigger?.background = makeRoundedBg(p.pillBg, 12f, p.border)
        delayClockIcon?.setColorFilter(p.primaryAccent)
        delayChevronIcon?.setColorFilter(p.mutedInk)
        val currentMs = BarcodeQueueStore.getFireIntervalMs(this)
        delayValueText?.apply {
            text = formatDelayLabel(currentMs)
            setTextColor(p.primaryInk)
        }

        val submitMode = BarcodeQueueStore.getSubmitMode(this)
        val enterActive = submitMode != BarcodeQueueStore.SUBMIT_NONE
        enterToggleBtn?.background = if (enterActive) {
            makeRoundedBg(p.enterActiveBg, 8f, p.enterActiveBorder)
        } else {
            makeRoundedBg(p.pillBg, 8f, p.border)
        }
        val enterInk = if (enterActive) p.enterActiveInk else p.mutedInk
        enterToggleIcon?.setColorFilter(enterInk)
        enterToggleLabel?.apply {
            text = when (submitMode) {
                BarcodeQueueStore.SUBMIT_ACTION -> "Action"
                BarcodeQueueStore.SUBMIT_NEWLINE -> "Dòng"
                else -> "Enter"
            }
            setTextColor(enterInk)
        }

        backspaceBtn?.background = makeRoundedBg(p.pillBg, 8f, p.border)
        backspaceIcon?.setColorFilter(p.deleteRed)

        newlineBtn?.background = makeRoundedBg(p.pillBg, 8f, p.border)
        newlineIcon?.setColorFilter(p.mutedInk)

        if (delayOverlay?.visibility == View.VISIBLE) {
            refreshDelayOptionStyles(p)
        }
    }

    private fun refreshDelayOptionStyles(p: KbPalette) {
        delayOverlay?.setBackgroundColor(p.overlayScrim)
        delaySheet?.background = makeRoundedBg(p.bg, 16f, p.border)
        delaySheetTitle?.setTextColor(p.primaryInk)
        delaySheetCloseBtn?.apply {
            background = makeRoundedBg(p.pillBg, 999f, p.border)
            setTextColor(p.primaryInk)
        }
        val currentMs = BarcodeQueueStore.getFireIntervalMs(this)
        delayOptionChips.forEach { (opt, view) ->
            val selected = opt.ms == currentMs
            view.background = if (selected) {
                makeRoundedBg(p.enterActiveBg, 10f, p.enterActiveBorder)
            } else {
                makeRoundedBg(p.pillBg, 10f, p.border)
            }
            view.setTextColor(if (selected) p.enterActiveInk else p.primaryInk)
        }
    }

    private fun formatDelayLabel(ms: Long): String {
        val preset = delayOptions.firstOrNull { it.ms == ms }
        if (preset != null) return preset.fullLabel
        val sec = ms / 1000.0
        val clean = if (ms % 100L == 0L) String.format(Locale.US, "%.1fs", sec) else String.format(Locale.US, "%.2fs", sec)
        return "\$clean / mã"
    }

    private fun buildTopPill(
        iconRes: Int,
        label: String,
        marginLeftDp: Float,
        onClick: () -> Unit
    ): Triple<LinearLayout, ImageView, TextView> {
        val icon = ImageView(this).apply {
            setImageResource(iconRes)
            scaleType = ImageView.ScaleType.FIT_CENTER
            layoutParams = LinearLayout.LayoutParams(dp(14f), dp(14f)).apply {
                rightMargin = dp(4f)
            }
        }
        val tv = TextView(this).apply {
            text = label
            textSize = 11f
            typeface = Typeface.create("sans-serif-medium", Typeface.NORMAL)
            maxLines = 1
        }
        val pill = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            setPadding(dp(8f), 0, dp(8f), 0)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                dp(28f)
            ).apply {
                if (marginLeftDp > 0f) leftMargin = dp(marginLeftDp)
            }
            addView(icon)
            addView(tv)
            setOnClickListener { onClick() }
        }
        return Triple(pill, icon, tv)
    }

    private fun dp(value: Float): Int = (value * resources.displayMetrics.density).toInt()

    private fun makeRoundedBg(colorInt: Int, radiusDp: Float, strokeInt: Int? = null): GradientDrawable {
        return GradientDrawable().apply {
            setColor(colorInt)
            cornerRadius = radiusDp * resources.displayMetrics.density
            if (strokeInt != null) {
                setStroke(dp(1f).coerceAtLeast(1), strokeInt)
            }
        }
    }

    private fun makeCircleBg(colorInt: Int): GradientDrawable {
        return GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(colorInt)
        }
    }
}
`;

  const appUpdaterKt = `package com.qrbatch.autoclick

import android.app.Activity
import android.content.ClipData
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.widget.Toast
import androidx.core.content.FileProvider
import org.json.JSONObject
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.Executors

object AppUpdater {

    const val CURRENT_VERSION_NAME = "${APK_TEMPLATE_VERSION_NAME}"
    const val CURRENT_VERSION_CODE = ${APK_TEMPLATE_VERSION_CODE}
    const val DEFAULT_GITHUB_REPO = "${safeGithubRepo}"

    private const val PREFS_NAME = "qrbatch_updater_prefs"
    private const val KEY_GITHUB_REPO = "github_repo"

    private val executor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

    data class UpdateInfo(
        val hasUpdate: Boolean,
        val latestVersion: String = CURRENT_VERSION_NAME,
        val downloadUrl: String = "",
        val releaseNotes: String = "",
        val statusMessage: String = "",
        val assetSizeBytes: Long = 0L
    )

    fun getGithubRepo(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val saved = prefs.getString(KEY_GITHUB_REPO, DEFAULT_GITHUB_REPO).orEmpty().trim()
        return if (saved.contains("/")) saved else DEFAULT_GITHUB_REPO
    }

    fun saveGithubRepo(context: Context, repo: String) {
        val cleaned = repo.trim()
        if (cleaned.contains("/")) {
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putString(KEY_GITHUB_REPO, cleaned)
                .apply()
        }
    }

    fun compareVersions(remote: String, current: String): Int {
        val a = remote.trim().removePrefix("v").removePrefix("V").split(".")
            .map { it.replace(Regex("[^0-9]"), "").toIntOrNull() ?: 0 }
        val b = current.trim().removePrefix("v").removePrefix("V").split(".")
            .map { it.replace(Regex("[^0-9]"), "").toIntOrNull() ?: 0 }
        val maxLen = maxOf(a.size, b.size, 3)
        for (i in 0 until maxLen) {
            val va = a.getOrElse(i) { 0 }
            val vb = b.getOrElse(i) { 0 }
            if (va != vb) return va.compareTo(vb)
        }
        return 0
    }

    fun checkForUpdate(
        context: Context,
        fbVersionName: String = "",
        fbVersionCode: Int = 0,
        fbDownloadUrl: String = "",
        onResult: (UpdateInfo) -> Unit
    ) {
        val appCtx = context.applicationContext
        val repo = getGithubRepo(appCtx)

        executor.execute {
            var bestInfo: UpdateInfo? = null

            // 1. Check Firebase-synced release info first if provided
            if (fbDownloadUrl.startsWith("https://")) {
                val fbNewer = if (fbVersionName.isNotBlank()) {
                    compareVersions(fbVersionName, CURRENT_VERSION_NAME) > 0
                } else {
                    fbVersionCode > CURRENT_VERSION_CODE
                }
                if (fbNewer) {
                    bestInfo = UpdateInfo(
                        hasUpdate = true,
                        latestVersion = fbVersionName.ifBlank { "v\$fbVersionCode" },
                        downloadUrl = fbDownloadUrl,
                        releaseNotes = "Phiên bản mới đã được phát hành cho QRBatch Auto Click.",
                        statusMessage = "Có phiên bản mới \${fbVersionName.ifBlank { "v\$fbVersionCode" }}"
                    )
                }
            }

            // 2. Check GitHub Releases latest API
            val ghInfo = fetchGithubLatest(repo)
            if (ghInfo != null && ghInfo.hasUpdate) {
                if (bestInfo == null || compareVersions(ghInfo.latestVersion, bestInfo.latestVersion) >= 0) {
                    bestInfo = ghInfo
                }
            } else if (bestInfo == null && ghInfo != null) {
                bestInfo = ghInfo
            }

            val finalInfo = bestInfo ?: UpdateInfo(
                hasUpdate = false,
                latestVersion = CURRENT_VERSION_NAME,
                statusMessage = "Bạn đang dùng bản mới nhất (v\$CURRENT_VERSION_NAME)."
            )
            mainHandler.post { onResult(finalInfo) }
        }
    }

    private fun fetchGithubLatest(repo: String): UpdateInfo? {
        if (!repo.contains("/")) return null
        var conn: HttpURLConnection? = null
        val apiResult = try {
            val url = URL("https://api.github.com/repos/\$repo/releases/latest")
            conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 6000
                readTimeout = 6000
                setRequestProperty("Accept", "application/vnd.github+json")
                setRequestProperty("User-Agent", "QRBatchAutoClick/\$CURRENT_VERSION_NAME")
            }
            if (conn.responseCode != 200) {
                null
            } else {
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                val json = JSONObject(body)
                val tag = json.optString("tag_name", "").trim()
                val cleanVer = tag.removePrefix("v").removePrefix("V")
                val notes = json.optString("body", "").trim()
                val assets = json.optJSONArray("assets")

                var apkUrl = ""
                var apkSizeBytes = 0L
                if (assets != null) {
                    for (i in 0 until assets.length()) {
                        val asset = assets.optJSONObject(i) ?: continue
                        val name = asset.optString("name", "")
                        val dl = asset.optString("browser_download_url", "")
                        if (name.endsWith(".apk", ignoreCase = true) && dl.startsWith("https://")) {
                            apkUrl = dl
                            apkSizeBytes = asset.optLong("size", 0L)
                            break
                        }
                    }
                }

                if (apkUrl.isEmpty()) {
                    null
                } else {
                    val isNewer = compareVersions(cleanVer, CURRENT_VERSION_NAME) > 0
                    UpdateInfo(
                        hasUpdate = isNewer,
                        latestVersion = cleanVer.ifBlank { CURRENT_VERSION_NAME },
                        downloadUrl = apkUrl,
                        releaseNotes = notes,
                        statusMessage = if (isNewer) {
                            "Có phiên bản mới v\$cleanVer (hiện tại v\$CURRENT_VERSION_NAME)"
                        } else {
                            "Bạn đang dùng bản mới nhất (v\$CURRENT_VERSION_NAME)."
                        },
                        assetSizeBytes = apkSizeBytes
                    )
                }
            }
        } catch (_: Exception) {
            null
        } finally {
            conn?.disconnect()
        }
        return apiResult ?: fetchGithubLatestViaRedirect(repo)
    }

    private fun fetchGithubLatestViaRedirect(repo: String): UpdateInfo? {
        var conn: HttpURLConnection? = null
        return try {
            val url = URL("https://github.com/\$repo/releases/latest")
            conn = (url.openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                instanceFollowRedirects = false
                connectTimeout = 6000
                readTimeout = 6000
                setRequestProperty("User-Agent", "QRBatchAutoClick/\$CURRENT_VERSION_NAME")
            }
            val code = conn.responseCode
            val location = conn.getHeaderField("Location").orEmpty()
            if (code !in 301..308 || !location.contains("/releases/tag/")) {
                return null
            }
            val tag = location.substringAfter("/releases/tag/").substringBefore("?").substringBefore("#").trim()
            if (tag.isEmpty()) return null
            val cleanVer = tag.removePrefix("v").removePrefix("V")
            val apkUrl = "https://github.com/\$repo/releases/download/\$tag/QRBatch-AutoClick.apk"
            val isNewer = compareVersions(cleanVer, CURRENT_VERSION_NAME) > 0
            UpdateInfo(
                hasUpdate = isNewer,
                latestVersion = cleanVer.ifBlank { CURRENT_VERSION_NAME },
                downloadUrl = apkUrl,
                releaseNotes = "Phiên bản v\$cleanVer đã phát hành trên GitHub Releases.",
                statusMessage = if (isNewer) {
                    "Có phiên bản mới v\$cleanVer (hiện tại v\$CURRENT_VERSION_NAME)"
                } else {
                    "Bạn đang dùng bản mới nhất (v\$CURRENT_VERSION_NAME)."
                }
            )
        } catch (_: Exception) {
            null
        } finally {
            conn?.disconnect()
        }
    }

    fun formatMb(bytes: Long): String {
        if (bytes <= 0L) return ""
        val mb = bytes.toDouble() / (1024.0 * 1024.0)
        return String.format(java.util.Locale.US, "%.1f MB", mb)
    }

    fun launchApkInstaller(activity: Activity, outFile: File): Pair<Boolean, String> {
        if (!outFile.exists()) {
            return Pair(false, "Không tìm thấy tệp APK đã tải. Vui lòng tải lại.")
        }
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !activity.packageManager.canRequestPackageInstalls()
        ) {
            Toast.makeText(
                activity,
                "Hãy bật “Cho phép từ nguồn này” rồi quay lại bấm Cài đặt ngay.",
                Toast.LENGTH_LONG
            ).show()
            val intent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:\${activity.packageName}")
            )
            activity.startActivity(intent)
            return Pair(false, "Vui lòng bật quyền cài đặt từ nguồn này rồi bấm Cài đặt ngay.")
        }

        return try {
            val apkUri = FileProvider.getUriForFile(
                activity,
                "\${activity.packageName}.fileprovider",
                outFile
            )
            val installIntent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(apkUri, "application/vnd.android.package-archive")
                clipData = ClipData.newRawUri("apk", apkUri)
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            try {
                @Suppress("DEPRECATION")
                val resList = activity.packageManager.queryIntentActivities(
                    installIntent,
                    PackageManager.MATCH_DEFAULT_ONLY
                )
                for (ri in resList) {
                    activity.grantUriPermission(
                        ri.activityInfo.packageName,
                        apkUri,
                        Intent.FLAG_GRANT_READ_URI_PERMISSION
                    )
                }
            } catch (_: Exception) {
            }
            try {
                activity.startActivity(installIntent)
            } catch (_: Exception) {
                @Suppress("DEPRECATION")
                val fallbackIntent = Intent(Intent.ACTION_INSTALL_PACKAGE).apply {
                    data = apkUri
                    clipData = ClipData.newRawUri("apk", apkUri)
                    addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                    addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                }
                activity.startActivity(fallbackIntent)
            }
            Pair(true, "Đã mở trình cài đặt hệ thống!")
        } catch (installErr: Exception) {
            val errMsg = installErr.message ?: "Không mở được trình cài đặt."
            Pair(false, "Lỗi mở trình cài đặt: \$errMsg")
        }
    }

    fun downloadAndInstallApk(
        activity: Activity,
        apkUrl: String,
        onProgress: (Int, Long, Long) -> Unit,
        onFinished: (Boolean, File?, String) -> Unit
    ) {
        if (!apkUrl.startsWith("https://")) {
            onFinished(false, null, "Liên kết APK không hợp lệ.")
            return
        }

        executor.execute {
            try {
                val extDownloads = activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
                val updatesDir = if (extDownloads != null) {
                    extDownloads.apply { mkdirs() }
                } else {
                    File(activity.cacheDir, "updates").apply { mkdirs() }
                }
                val outFile = File(updatesDir, "QRBatch-AutoClick-update.apk")
                if (outFile.exists()) outFile.delete()

                var currentUrl = apkUrl.trim()
                var conn: HttpURLConnection? = null
                var redirects = 0

                while (redirects < 10) {
                    conn = (URL(currentUrl).openConnection() as HttpURLConnection).apply {
                        requestMethod = "GET"
                        instanceFollowRedirects = false
                        connectTimeout = 15000
                        readTimeout = 60000
                        setRequestProperty("Accept", "application/octet-stream, */*")
                        setRequestProperty("User-Agent", "QRBatchAutoClick/\$CURRENT_VERSION_NAME")
                    }
                    val code = conn.responseCode
                    if (code in 301..303 || code == 307 || code == 308) {
                        val nextLoc = conn.getHeaderField("Location") ?: break
                        conn.disconnect()
                        currentUrl = URL(URL(currentUrl), nextLoc).toString()
                        redirects++
                    } else {
                        break
                    }
                }

                val activeConn = conn ?: throw Exception("Không mở được kết nối tải APK.")
                if (activeConn.responseCode != 200) {
                    val errCode = activeConn.responseCode
                    activeConn.disconnect()
                    throw Exception("Máy chủ trả về lỗi HTTP \$errCode")
                }

                val totalBytes = activeConn.contentLengthLong
                var downloaded = 0L
                val buffer = ByteArray(16384)
                var lastPct = -1
                var lastEmitBytes = 0L

                activeConn.inputStream.use { input ->
                    FileOutputStream(outFile).use { output ->
                        while (true) {
                            val read = input.read(buffer)
                            if (read <= 0) break
                            output.write(buffer, 0, read)
                            downloaded += read
                            val pct = if (totalBytes > 0) {
                                ((downloaded * 100) / totalBytes).toInt().coerceIn(0, 100)
                            } else {
                                0
                            }
                            if (pct != lastPct || downloaded - lastEmitBytes >= 65536L) {
                                lastPct = pct
                                lastEmitBytes = downloaded
                                val snapDone = downloaded
                                val snapTotal = if (totalBytes > 0) totalBytes else snapDone
                                mainHandler.post { onProgress(pct, snapDone, snapTotal) }
                            }
                        }
                        output.flush()
                    }
                }
                activeConn.disconnect()

                if (!outFile.exists() || outFile.length() < 200_000L) {
                    throw Exception("Tệp APK tải về chưa đầy đủ (\${outFile.length()} bytes). Hãy thử lại hoặc tải bằng trình duyệt.")
                }

                // Verify APK starts with ZIP magic bytes ('P','K')
                val header = ByteArray(2)
                FileInputStream(outFile).use { it.read(header) }
                if (header[0] != 0x50.toByte() || header[1] != 0x4B.toByte()) {
                    throw Exception("Tệp tải về không phải định dạng .apk hợp lệ.")
                }

                val pkgInfo = try {
                    @Suppress("DEPRECATION")
                    activity.packageManager.getPackageArchiveInfo(outFile.absolutePath, 0)
                } catch (_: Exception) {
                    null
                }
                if (pkgInfo == null) {
                    throw Exception("Không đọc được gói cài đặt APK. Hãy thử tải trực tiếp bằng trình duyệt.")
                }

                val finalSize = outFile.length()
                mainHandler.post {
                    onProgress(100, finalSize, finalSize)
                    onFinished(true, outFile, "Đã tải xong bản cập nhật!")
                }
            } catch (e: Exception) {
                val errMsg = e.message ?: "Không tải được tệp APK."
                mainHandler.post {
                    onFinished(false, null, "Tải cập nhật thất bại: \$errMsg")
                }
            }
        }
    }
}
`;

  const firebaseSyncClientKt = `package com.qrbatch.autoclick

import android.content.Context
import android.os.Handler
import android.os.Looper
import org.json.JSONArray
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.MessageDigest
import java.security.SecureRandom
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
    private val liveSignalExecutor = Executors.newSingleThreadExecutor()
    private val mainHandler = Handler(Looper.getMainLooper())

    data class SyncResult(
        val success: Boolean,
        val changed: Boolean,
        val productCount: Int = 0,
        val syncedAtLabel: String = "",
        val message: String = "",
        val apkRepo: String = "",
        val apkVersionName: String = "",
        val apkVersionCode: Int = 0,
        val apkDownloadUrl: String = ""
    )

    data class EmailAuthResult(
        val success: Boolean,
        val channelId: String = "",
        val apkRepo: String = "",
        val email: String = "",
        val ownerSecret: String = "",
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
                    message = "Chưa tìm thấy kênh này trên Firebase. Hãy mở web QRBatch và bấm Đồng bộ ngay."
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
            val apkRepo = readString(fields, "apkRepo", "")
            val apkVersionName = readString(fields, "apkVersionName", "")
            val apkVersionCode = readInt(fields, "apkVersionCode", 0)
            val apkDownloadUrl = readString(fields, "apkDownloadUrl", "")
            if (apkRepo.contains("/")) {
                AppUpdater.saveGithubRepo(context, apkRepo)
            }

            val timeLabel = SimpleDateFormat("HH:mm:ss", Locale.getDefault()).format(Date())

            if (!forceApply && updateTime.isNotEmpty() && updateTime == lastSeen && BarcodeQueueStore.hasSavedQueue(context)) {
                return SyncResult(
                    success = true,
                    changed = false,
                    productCount = productCount,
                    syncedAtLabel = timeLabel,
                    message = "Đã khớp bản mới nhất trên Firebase",
                    apkRepo = apkRepo,
                    apkVersionName = apkVersionName,
                    apkVersionCode = apkVersionCode,
                    apkDownloadUrl = apkDownloadUrl
                )
            }

            val parsedItems = mutableListOf<ProductBarcodeItem>()
            val itemsArrayObj = fields
                .optJSONObject("items")
                ?.optJSONObject("arrayValue")
            val itemValues = itemsArrayObj?.optJSONArray("values")
            if (itemValues != null) {
                for (i in 0 until itemValues.length()) {
                    val itemFields = itemValues
                        .optJSONObject(i)
                        ?.optJSONObject("mapValue")
                        ?.optJSONObject("fields") ?: continue
                    val itemCode = readString(itemFields, "code", "").trim()
                    if (itemCode.isEmpty()) continue
                    val itemQty = readInt(itemFields, "quantity", 1).coerceAtLeast(1)
                    val itemName = readString(itemFields, "name", "").trim()
                    parsedItems.add(
                        ProductBarcodeItem(
                            code = itemCode,
                            quantity = itemQty,
                            name = itemName
                        )
                    )
                }
            }
            val rowStep = readInt(fields, "rowStep", 1).coerceAtLeast(1)
            val qtyStep = readInt(fields, "qtyStep", 1).coerceAtLeast(1)
            val repeatByQty = readBoolean(fields, "repeatByQuantity", true)
            val runnerCfgFields = fields
                .optJSONObject("runnerConfig")
                ?.optJSONObject("mapValue")
                ?.optJSONObject("fields")
            val formatMode = if (runnerCfgFields != null) {
                readString(runnerCfgFields, "formatMode", "code_only")
            } else {
                "code_only"
            }
            val delimiter = if (runnerCfgFields != null) {
                readString(runnerCfgFields, "delimiter", "|")
            } else {
                "|"
            }
            if (parsedItems.isNotEmpty() || itemsArrayObj != null) {
                BarcodeQueueStore.saveSyncedItems(
                    context = context,
                    items = parsedItems,
                    rowStep = rowStep,
                    qtyStep = qtyStep,
                    repeatByQuantity = repeatByQty,
                    formatMode = formatMode,
                    delimiter = delimiter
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
                message = "Đã cập nhật từ Firebase lúc \$timeLabel",
                apkRepo = apkRepo,
                apkVersionName = apkVersionName,
                apkVersionCode = apkVersionCode,
                apkDownloadUrl = apkDownloadUrl
            )
        } catch (e: Exception) {
            val errMsg = e.message ?: "Không xác định"
            SyncResult(
                success = false,
                changed = false,
                message = "Lỗi kết nối mạng: \$errMsg"
            )
        } finally {
            conn?.disconnect()
        }
    }

    fun approveWebQrLogin(
        context: Context,
        sessionId: String,
        accountLabel: String,
        apkRepo: String,
        onResult: (Boolean, String) -> Unit
    ) {
        val appCtx = context.applicationContext
        val channelId = QrAuthHelper.getPersonalChannelId(appCtx)
        if (!QrAuthHelper.isValidChannelId(channelId)) {
            mainHandler.post {
                onResult(
                    false,
                    "Bạn đang ở chế độ khách tham gia phiên kiểm hoặc chưa đăng nhập tài khoản cá nhân."
                )
            }
            return
        }
        val ownerSecret = QrAuthHelper.getOrCreateOwnerSecret(appCtx)

        executor.execute {
            val res = performApproveWebQrLogin(
                sessionId = sessionId.trim(),
                channelId = channelId,
                accountLabel = accountLabel.trim().ifBlank { "QRBatch Mobile" }.take(80),
                apkRepo = apkRepo.trim().take(120),
                ownerSecret = ownerSecret
            )
            mainHandler.post { onResult(res.first, res.second) }
        }
    }

    private fun performApproveWebQrLogin(
        sessionId: String,
        channelId: String,
        accountLabel: String,
        apkRepo: String,
        ownerSecret: String
    ): Pair<Boolean, String> {
        var conn: HttpURLConnection? = null
        return try {
            val encodedDb = URLEncoder.encode(DATABASE_ID, "UTF-8")
            val encodedKey = URLEncoder.encode(API_KEY, "UTF-8")
            val urlStr =
                "https://firestore.googleapis.com/v1/projects/\$PROJECT_ID/databases/\$encodedDb/documents:commit?key=\$encodedKey"

            val fieldsObj = JSONObject().apply {
                put("channelId", JSONObject().put("stringValue", channelId))
                put("accountLabel", JSONObject().put("stringValue", accountLabel))
                put("apkRepo", JSONObject().put("stringValue", apkRepo))
                if (QrAuthHelper.isValidOwnerSecret(ownerSecret)) {
                    put("ownerSecret", JSONObject().put("stringValue", ownerSecret.trim()))
                }
                put("status", JSONObject().put("stringValue", "approved"))
            }

            val updateObj = JSONObject().apply {
                put(
                    "name",
                    "projects/\$PROJECT_ID/databases/\$DATABASE_ID/documents/qrLoginSessions/\$sessionId"
                )
                put("fields", fieldsObj)
            }

            val transformObj = JSONObject().apply {
                put("fieldPath", "createdAt")
                put("setToServerValue", "REQUEST_TIME")
            }

            val writeObj = JSONObject().apply {
                put("update", updateObj)
                put("updateTransforms", JSONArray().put(transformObj))
                put("currentDocument", JSONObject().put("exists", false))
            }

            val bodyStr = JSONObject()
                .put("writes", JSONArray().put(writeObj))
                .toString()
            val bodyBytes = bodyStr.toByteArray(Charsets.UTF_8)

            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 8000
                readTimeout = 8000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
            conn.outputStream.use { it.write(bodyBytes) }

            val code = conn.responseCode
            if (code in 200..299) {
                Pair(true, "Đã xác nhận đăng nhập trên Web QRBatch thành công!")
            } else if (code == 400 || code == 409) {
                Pair(false, "Mã QR trên Web đã được sử dụng hoặc hết hạn. Hãy làm mới mã QR trên Web.")
            } else if (code == 403) {
                Pair(false, "Kênh đồng bộ chưa tồn tại trên Firebase. Hãy đảm bảo tài khoản gốc đã đồng bộ dữ liệu.")
            } else {
                Pair(false, "Không thể xác nhận đăng nhập Web (HTTP \$code).")
            }
        } catch (e: Exception) {
            val errMsg = e.message ?: "Không xác định"
            Pair(false, "Lỗi kết nối mạng: \$errMsg")
        } finally {
            conn?.disconnect()
        }
    }

    fun publishLiveRunSignal(
        context: Context,
        runId: String,
        action: String,
        stepIndex: Int,
        intervalMs: Long,
        startDelayMs: Long,
        offsetAfterQrMs: Long,
        totalCycles: Int,
        onDone: ((Boolean, Long) -> Unit)? = null
    ) {
        val appCtx = context.applicationContext
        val channelId = getChannelId(appCtx).trim()
        if (!QrAuthHelper.isValidChannelId(channelId)) {
            if (onDone != null) {
                mainHandler.post { onDone(false, 0L) }
            }
            return
        }

        val cleanRunId = runId.replace(Regex("[^a-zA-Z0-9_-]"), "").take(48).ifBlank {
            "run_\${System.currentTimeMillis()}"
        }
        val safeAction = when (action) {
            "start", "step", "stop" -> action
            else -> "stop"
        }
        val safeStep = stepIndex.coerceIn(0, 100000)
        val safeInterval = intervalMs.coerceIn(200L, 60000L)
        val safeDelay = startDelayMs.coerceIn(0L, 60000L)
        val safeOffset = offsetAfterQrMs.coerceIn(0L, 10000L)
        val safeTotal = totalCycles.coerceIn(1, 100000)

        liveSignalExecutor.execute {
            val startedAt = System.currentTimeMillis()
            val ok = sendLiveRunSignalCommit(
                channelId = channelId,
                runId = cleanRunId,
                action = safeAction,
                stepIndex = safeStep,
                intervalMs = safeInterval,
                startDelayMs = safeDelay,
                offsetAfterQrMs = safeOffset,
                totalCycles = safeTotal
            )
            val elapsed = (System.currentTimeMillis() - startedAt).coerceAtLeast(0L)
            if (onDone != null) {
                mainHandler.post { onDone(ok, elapsed) }
            }
        }
    }

    private fun sendLiveRunSignalCommit(
        channelId: String,
        runId: String,
        action: String,
        stepIndex: Int,
        intervalMs: Long,
        startDelayMs: Long,
        offsetAfterQrMs: Long,
        totalCycles: Int
    ): Boolean {
        var conn: HttpURLConnection? = null
        return try {
            val encodedDb = URLEncoder.encode(DATABASE_ID, "UTF-8")
            val encodedKey = URLEncoder.encode(API_KEY, "UTF-8")
            val urlStr =
                "https://firestore.googleapis.com/v1/projects/\$PROJECT_ID/databases/\$encodedDb/documents:commit?key=\$encodedKey"

            val fieldsObj = JSONObject().apply {
                put("runId", JSONObject().put("stringValue", runId))
                put("action", JSONObject().put("stringValue", action))
                put("stepIndex", JSONObject().put("integerValue", stepIndex.toString()))
                put("intervalMs", JSONObject().put("integerValue", intervalMs.toString()))
                put("startDelayMs", JSONObject().put("integerValue", startDelayMs.toString()))
                put("offsetAfterQrMs", JSONObject().put("integerValue", offsetAfterQrMs.toString()))
                put("totalCycles", JSONObject().put("integerValue", totalCycles.toString()))
                put("source", JSONObject().put("stringValue", "android"))
            }

            val updateObj = JSONObject().apply {
                put(
                    "name",
                    "projects/\$PROJECT_ID/databases/\$DATABASE_ID/documents/syncChannels/\$channelId/live/run"
                )
                put("fields", fieldsObj)
            }

            val transformObj = JSONObject().apply {
                put("fieldPath", "updatedAt")
                put("setToServerValue", "REQUEST_TIME")
            }

            val writeObj = JSONObject().apply {
                put("update", updateObj)
                put("updateTransforms", JSONArray().put(transformObj))
            }

            val bodyBytes = JSONObject()
                .put("writes", JSONArray().put(writeObj))
                .toString()
                .toByteArray(Charsets.UTF_8)

            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 2500
                readTimeout = 2500
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
            conn.outputStream.use { it.write(bodyBytes) }
            conn.responseCode in 200..299
        } catch (_: Exception) {
            false
        } finally {
            conn?.disconnect()
        }
    }

    data class RemoteCheckProgress(
        val cursorIndex: Int,
        val totalSteps: Int,
        val status: String,
        val lastCode: String,
        val updatedByLabel: String,
        val updatedBySource: String
    )

    fun pushCheckProgress(
        context: Context,
        cursorIndex: Int,
        totalSteps: Int,
        status: String,
        lastCode: String = ""
    ) {
        val appCtx = context.applicationContext
        val channelId = getChannelId(appCtx).trim()
        if (channelId.length < 16) return
        val label = QrAuthHelper.getAccountLabel(appCtx).trim().ifBlank { "Android" }.take(80)
        val safeStatus = when (status) {
            "idle", "running", "paused", "completed" -> status
            else -> "paused"
        }
        val safeCursor = cursorIndex.coerceIn(0, 100000)
        val safeTotal = totalSteps.coerceIn(0, 100000)
        val safeCode = lastCode.trim().take(200)
        executor.execute {
            sendCheckProgressCommit(
                channelId = channelId,
                cursorIndex = safeCursor,
                totalSteps = safeTotal,
                status = safeStatus,
                lastCode = safeCode,
                updatedByLabel = label
            )
        }
    }

    private fun sendCheckProgressCommit(
        channelId: String,
        cursorIndex: Int,
        totalSteps: Int,
        status: String,
        lastCode: String,
        updatedByLabel: String
    ): Boolean {
        var conn: HttpURLConnection? = null
        return try {
            val encodedDb = URLEncoder.encode(DATABASE_ID, "UTF-8")
            val encodedKey = URLEncoder.encode(API_KEY, "UTF-8")
            val urlStr =
                "https://firestore.googleapis.com/v1/projects/\$PROJECT_ID/databases/\$encodedDb/documents:commit?key=\$encodedKey"

            val fieldsObj = JSONObject().apply {
                put("cursorIndex", JSONObject().put("integerValue", cursorIndex.toString()))
                put("totalSteps", JSONObject().put("integerValue", totalSteps.toString()))
                put("status", JSONObject().put("stringValue", status))
                put("lastCode", JSONObject().put("stringValue", lastCode))
                put("updatedByLabel", JSONObject().put("stringValue", updatedByLabel))
                put("updatedBySource", JSONObject().put("stringValue", "android"))
            }

            val updateObj = JSONObject().apply {
                put(
                    "name",
                    "projects/\$PROJECT_ID/databases/\$DATABASE_ID/documents/syncChannels/\$channelId/live/progress"
                )
                put("fields", fieldsObj)
            }

            val transformObj = JSONObject().apply {
                put("fieldPath", "updatedAt")
                put("setToServerValue", "REQUEST_TIME")
            }

            val writeObj = JSONObject().apply {
                put("update", updateObj)
                put("updateTransforms", JSONArray().put(transformObj))
            }

            val bodyBytes = JSONObject()
                .put("writes", JSONArray().put(writeObj))
                .toString()
                .toByteArray(Charsets.UTF_8)

            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 3000
                readTimeout = 3000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
            conn.outputStream.use { it.write(bodyBytes) }
            conn.responseCode in 200..299
        } catch (_: Exception) {
            false
        } finally {
            conn?.disconnect()
        }
    }

    fun fetchCheckProgress(
        context: Context,
        onResult: (RemoteCheckProgress?) -> Unit
    ) {
        val appCtx = context.applicationContext
        val channelId = getChannelId(appCtx).trim()
        if (channelId.length < 16) {
            mainHandler.post { onResult(null) }
            return
        }
        executor.execute {
            val result = fetchCheckProgressBlocking(channelId)
            mainHandler.post { onResult(result) }
        }
    }

    private fun fetchCheckProgressBlocking(channelId: String): RemoteCheckProgress? {
        var conn: HttpURLConnection? = null
        return try {
            val encodedDb = URLEncoder.encode(DATABASE_ID, "UTF-8")
            val encodedCh = URLEncoder.encode(channelId, "UTF-8")
            val encodedKey = URLEncoder.encode(API_KEY, "UTF-8")
            val urlStr =
                "https://firestore.googleapis.com/v1/projects/\$PROJECT_ID/databases/\$encodedDb/documents/syncChannels/\$encodedCh/live/progress?key=\$encodedKey"
            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 3500
                readTimeout = 3500
                setRequestProperty("Accept", "application/json")
            }
            if (conn.responseCode !in 200..299) return null
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            val fields = JSONObject(body).optJSONObject("fields") ?: return null
            RemoteCheckProgress(
                cursorIndex = readInt(fields, "cursorIndex", 0).coerceAtLeast(0),
                totalSteps = readInt(fields, "totalSteps", 0).coerceAtLeast(0),
                status = readString(fields, "status", "paused"),
                lastCode = readString(fields, "lastCode", ""),
                updatedByLabel = readString(fields, "updatedByLabel", "Thiết bị khác"),
                updatedBySource = readString(fields, "updatedBySource", "web")
            )
        } catch (_: Exception) {
            null
        } finally {
            conn?.disconnect()
        }
    }

    data class CheckSessionItem(
        val id: String,
        val channelId: String,
        val name: String,
        val description: String,
        val status: String,
        val createdByLabel: String,
        val createdBySource: String,
        val totalSteps: Int,
        val completedSteps: Int,
        val members: List<String>,
        val createdAtIso: String,
        val updatedAtIso: String,
        val endedAtIso: String
    )

    private fun randomSessionSuffix(len: Int): String {
        val alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
        val rng = SecureRandom()
        val sb = StringBuilder(len)
        for (i in 0 until len) {
            sb.append(alphabet[rng.nextInt(alphabet.length)])
        }
        return sb.toString()
    }

    private fun readStringList(fields: JSONObject, key: String): List<String> {
        val out = mutableListOf<String>()
        val arr = fields.optJSONObject(key)
            ?.optJSONObject("arrayValue")
            ?.optJSONArray("values") ?: return out
        for (i in 0 until arr.length()) {
            val s = arr.optJSONObject(i)?.optString("stringValue", "").orEmpty().trim()
            if (s.isNotEmpty()) out.add(s)
        }
        return out
    }

    private fun readTimestampIso(fields: JSONObject, key: String): String {
        return fields.optJSONObject(key)?.optString("timestampValue", "").orEmpty()
    }

    private fun sha256Hex(input: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(input.toByteArray(Charsets.UTF_8))
        val sb = StringBuilder(64)
        for (b in digest) {
            sb.append(String.format(Locale.US, "%02x", b.toInt() and 0xff))
        }
        return sb.toString()
    }

    private fun computeEndProof(ownerSecret: String, sessionId: String): String {
        return sha256Hex("\$ownerSecret:\$sessionId")
    }

    private fun computeEndKeyHash(ownerSecret: String, sessionId: String): String {
        return sha256Hex(computeEndProof(ownerSecret, sessionId))
    }

    private fun parseCheckSessionDocument(
        docObj: JSONObject,
        fallbackChannelId: String
    ): CheckSessionItem? {
        val fullName = docObj.optString("name", "")
        val docId = fullName.substringAfterLast("/", "")
        val fields = docObj.optJSONObject("fields") ?: return null
        val sessionName = readString(fields, "name", "").trim()
        if (docId.isEmpty() || sessionName.isEmpty()) return null
        val creator = readString(fields, "createdByLabel", "Chủ phiên").ifBlank { "Chủ phiên" }
        val rawMembers = readStringList(fields, "members")
        return CheckSessionItem(
            id = docId,
            channelId = readString(fields, "channelId", fallbackChannelId),
            name = sessionName,
            description = readString(fields, "description", ""),
            status = if (readString(fields, "status", "active") == "completed") "completed" else "active",
            createdByLabel = creator,
            createdBySource = readString(fields, "createdBySource", "web"),
            totalSteps = readInt(fields, "totalSteps", 0).coerceAtLeast(0),
            completedSteps = readInt(fields, "completedSteps", 0).coerceAtLeast(0),
            members = if (rawMembers.isNotEmpty()) rawMembers else listOf(creator),
            createdAtIso = readTimestampIso(fields, "createdAt"),
            updatedAtIso = readTimestampIso(fields, "updatedAt"),
            endedAtIso = readTimestampIso(fields, "endedAt")
        )
    }

    fun fetchCheckSessions(
        context: Context,
        onResult: (List<CheckSessionItem>, String?) -> Unit
    ) {
        val appCtx = context.applicationContext
        val channelId = getChannelId(appCtx).trim()
        if (!QrAuthHelper.isValidChannelId(channelId)) {
            mainHandler.post { onResult(emptyList(), "Chưa có kênh phiên kiểm.") }
            return
        }
        val isJoined = QrAuthHelper.isInJoinedSession(appCtx)
        val joinedSessionId = QrAuthHelper.getJoinedSessionId(appCtx)
        val ownerSecret = QrAuthHelper.getOwnerSecret(appCtx)

        executor.execute {
            val (list, err) = if (isJoined) {
                if (QrAuthHelper.isValidCheckSessionId(joinedSessionId)) {
                    val (single, singleErr) = fetchSingleCheckSessionBlocking(channelId, joinedSessionId)
                    Pair(if (single != null) listOf(single) else emptyList(), singleErr)
                } else {
                    Pair(emptyList(), null)
                }
            } else {
                if (QrAuthHelper.isValidOwnerSecret(ownerSecret)) {
                    fetchOpenerCheckSessionsBlocking(channelId, ownerSecret)
                } else {
                    Pair(emptyList(), null)
                }
            }
            mainHandler.post { onResult(list, err) }
        }
    }

    private fun fetchSingleCheckSessionBlocking(
        channelId: String,
        sessionId: String
    ): Pair<CheckSessionItem?, String?> {
        var conn: HttpURLConnection? = null
        return try {
            val encodedDb = URLEncoder.encode(DATABASE_ID, "UTF-8")
            val encodedCh = URLEncoder.encode(channelId, "UTF-8")
            val encodedSid = URLEncoder.encode(sessionId, "UTF-8")
            val encodedKey = URLEncoder.encode(API_KEY, "UTF-8")
            val urlStr =
                "https://firestore.googleapis.com/v1/projects/\$PROJECT_ID/databases/\$encodedDb/documents/syncChannels/\$encodedCh/sessions/\$encodedSid?key=\$encodedKey"
            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 5000
                readTimeout = 5000
                setRequestProperty("Accept", "application/json")
            }
            val code = conn.responseCode
            if (code == 404) {
                return Pair(null, null)
            }
            val respText = (if (code in 200..299) conn.inputStream else conn.errorStream)
                ?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                return Pair(null, "Không thể tải phiên kiểm này (HTTP \$code).")
            }
            val docObj = JSONObject(respText)
            Pair(parseCheckSessionDocument(docObj, channelId), null)
        } catch (e: Exception) {
            Pair(null, "Không thể tải phiên kiểm: \${e.message ?: "lỗi mạng"}")
        } finally {
            conn?.disconnect()
        }
    }

    private fun fetchSessionRegistryIdsBlocking(ownerSecret: String): Pair<List<String>, String?> {
        var conn: HttpURLConnection? = null
        return try {
            val encodedDb = URLEncoder.encode(DATABASE_ID, "UTF-8")
            val encodedSecret = URLEncoder.encode(ownerSecret, "UTF-8")
            val encodedKey = URLEncoder.encode(API_KEY, "UTF-8")
            val urlStr =
                "https://firestore.googleapis.com/v1/projects/\$PROJECT_ID/databases/\$encodedDb/documents/sessionRegistries/\$encodedSecret?key=\$encodedKey"
            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 5000
                readTimeout = 5000
                setRequestProperty("Accept", "application/json")
            }
            val code = conn.responseCode
            if (code == 404) {
                return Pair(emptyList(), null)
            }
            val respText = (if (code in 200..299) conn.inputStream else conn.errorStream)
                ?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                return Pair(emptyList(), "Lỗi tải danh sách phiên của bạn (HTTP \$code).")
            }
            val fields = JSONObject(respText).optJSONObject("fields") ?: return Pair(emptyList(), null)
            val ids = readStringList(fields, "sessionIds").filter { QrAuthHelper.isValidCheckSessionId(it) }
            Pair(ids, null)
        } catch (e: Exception) {
            Pair(emptyList(), "Không thể tải danh sách phiên kiểm: \${e.message ?: "lỗi mạng"}")
        } finally {
            conn?.disconnect()
        }
    }

    private fun syncSessionRegistryBlocking(
        ownerSecret: String,
        channelId: String,
        newSessionId: String
    ) {
        if (!QrAuthHelper.isValidOwnerSecret(ownerSecret) || !QrAuthHelper.isValidCheckSessionId(newSessionId)) return
        var conn: HttpURLConnection? = null
        try {
            val (existingIds, _) = fetchSessionRegistryIdsBlocking(ownerSecret)
            val merged = mutableListOf(newSessionId)
            for (id in existingIds) {
                if (id != newSessionId && merged.size < 50) {
                    merged.add(id)
                }
            }
            val encodedDb = URLEncoder.encode(DATABASE_ID, "UTF-8")
            val encodedKey = URLEncoder.encode(API_KEY, "UTF-8")
            val urlStr =
                "https://firestore.googleapis.com/v1/projects/\$PROJECT_ID/databases/\$encodedDb/documents:commit?key=\$encodedKey"
            val idValues = JSONArray()
            for (id in merged) {
                idValues.put(JSONObject().put("stringValue", id))
            }
            val fieldsObj = JSONObject().apply {
                put("channelId", JSONObject().put("stringValue", channelId))
                put("sessionIds", JSONObject().put("arrayValue", JSONObject().put("values", idValues)))
            }
            val updateObj = JSONObject().apply {
                put("name", "projects/\$PROJECT_ID/databases/\$DATABASE_ID/documents/sessionRegistries/\$ownerSecret")
                put("fields", fieldsObj)
            }
            val writeObj = JSONObject().apply {
                put("update", updateObj)
                put(
                    "updateTransforms",
                    JSONArray().put(
                        JSONObject().put("fieldPath", "updatedAt").put("setToServerValue", "REQUEST_TIME")
                    )
                )
            }
            val bodyBytes = JSONObject()
                .put("writes", JSONArray().put(writeObj))
                .toString()
                .toByteArray(Charsets.UTF_8)
            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 5000
                readTimeout = 5000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
            conn.outputStream.use { it.write(bodyBytes) }
            conn.responseCode
        } catch (_: Exception) {
            // Non-blocking registry update
        } finally {
            conn?.disconnect()
        }
    }

    private fun fetchOpenerCheckSessionsBlocking(
        channelId: String,
        ownerSecret: String
    ): Pair<List<CheckSessionItem>, String?> {
        val (sessionIds, regErr) = fetchSessionRegistryIdsBlocking(ownerSecret)
        if (regErr != null) {
            return Pair(emptyList(), regErr)
        }
        if (sessionIds.isEmpty()) {
            return Pair(emptyList(), null)
        }
        var conn: HttpURLConnection? = null
        return try {
            val encodedDb = URLEncoder.encode(DATABASE_ID, "UTF-8")
            val encodedKey = URLEncoder.encode(API_KEY, "UTF-8")
            val urlStr =
                "https://firestore.googleapis.com/v1/projects/\$PROJECT_ID/databases/\$encodedDb/documents:batchGet?key=\$encodedKey"
            val docPaths = JSONArray()
            for (sid in sessionIds.take(50)) {
                docPaths.put("projects/\$PROJECT_ID/databases/\$DATABASE_ID/documents/syncChannels/\$channelId/sessions/\$sid")
            }
            val bodyBytes = JSONObject()
                .put("documents", docPaths)
                .toString()
                .toByteArray(Charsets.UTF_8)
            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 5000
                readTimeout = 5000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
            conn.outputStream.use { it.write(bodyBytes) }
            val code = conn.responseCode
            val respText = (if (code in 200..299) conn.inputStream else conn.errorStream)
                ?.bufferedReader()?.use { it.readText() }.orEmpty()
            if (code !in 200..299) {
                val fallback = mutableListOf<CheckSessionItem>()
                for (sid in sessionIds.take(50)) {
                    val (single, _) = fetchSingleCheckSessionBlocking(channelId, sid)
                    if (single != null) fallback.add(single)
                }
                fallback.sortWith(
                    compareBy<CheckSessionItem> { if (it.status == "active") 0 else 1 }
                        .thenByDescending { it.updatedAtIso.ifBlank { it.createdAtIso } }
                )
                return Pair(fallback, null)
            }
            val rows = JSONArray(respText)
            val parsed = mutableListOf<CheckSessionItem>()
            for (i in 0 until rows.length()) {
                val docObj = rows.optJSONObject(i)?.optJSONObject("found") ?: continue
                val item = parseCheckSessionDocument(docObj, channelId)
                if (item != null) parsed.add(item)
            }
            parsed.sortWith(
                compareBy<CheckSessionItem> { if (it.status == "active") 0 else 1 }
                    .thenByDescending { it.updatedAtIso.ifBlank { it.createdAtIso } }
            )
            Pair(parsed, null)
        } catch (e: Exception) {
            Pair(emptyList(), "Không thể tải danh sách phiên kiểm: \${e.message ?: "lỗi mạng"}")
        } finally {
            conn?.disconnect()
        }
    }

    fun createCheckSession(
        context: Context,
        name: String,
        description: String,
        totalSteps: Int,
        allowedEmailsRaw: String = "",
        onResult: (Boolean, String) -> Unit
    ) {
        val appCtx = context.applicationContext
        if (QrAuthHelper.isInJoinedSession(appCtx)) {
            mainHandler.post { onResult(false, "Hãy rời phiên chung để tạo phiên mới trên tài khoản của bạn.") }
            return
        }
        val channelId = getChannelId(appCtx).trim()
        val cleanName = name.trim().take(80)
        val cleanDesc = description.trim().take(300)
        if (!QrAuthHelper.isValidChannelId(channelId)) {
            mainHandler.post { onResult(false, "Chưa đăng nhập hoặc chưa có kênh đồng bộ.") }
            return
        }
        if (cleanName.isEmpty()) {
            mainHandler.post { onResult(false, "Vui lòng nhập tên phiên kiểm.") }
            return
        }
        val creator = QrAuthHelper.getAccountLabel(appCtx).trim().ifBlank { "Android" }.take(80)
        val ownerSecret = QrAuthHelper.getOrCreateOwnerSecret(appCtx)
        val safeTotal = totalSteps.coerceIn(0, 100000)
        val sessionId = "chk_\${System.currentTimeMillis().toString(36)}_\${randomSessionSuffix(16)}"
        val allowedEmails = allowedEmailsRaw
            .split(",", ";", " ", "\\n")
            .map { it.trim().lowercase(Locale.US).take(120) }
            .filter { it.length >= 3 && it.contains("@") }
            .distinct()
            .take(30)

        executor.execute {
            val (ok, msg) = createCheckSessionBlocking(
                channelId = channelId,
                sessionId = sessionId,
                ownerSecret = ownerSecret,
                name = cleanName,
                description = cleanDesc,
                creator = creator,
                totalSteps = safeTotal,
                allowedEmails = allowedEmails
            )
            if (ok) {
                syncSessionRegistryBlocking(ownerSecret, channelId, sessionId)
            }
            mainHandler.post { onResult(ok, msg) }
        }
    }

    private fun createCheckSessionBlocking(
        channelId: String,
        sessionId: String,
        ownerSecret: String,
        name: String,
        description: String,
        creator: String,
        totalSteps: Int,
        allowedEmails: List<String>
    ): Pair<Boolean, String> {
        var conn: HttpURLConnection? = null
        return try {
            val encodedDb = URLEncoder.encode(DATABASE_ID, "UTF-8")
            val encodedKey = URLEncoder.encode(API_KEY, "UTF-8")
            val urlStr =
                "https://firestore.googleapis.com/v1/projects/\$PROJECT_ID/databases/\$encodedDb/documents:commit?key=\$encodedKey"

            val memberValues = JSONArray().put(JSONObject().put("stringValue", creator))
            for (em in allowedEmails) {
                val shortLabel = em.substringBefore("@").ifBlank { em }.take(80)
                if (!shortLabel.equals(creator, ignoreCase = true) && memberValues.length() < 30) {
                    memberValues.put(JSONObject().put("stringValue", shortLabel))
                }
            }
            val emailValues = JSONArray()
            for (em in allowedEmails) {
                emailValues.put(JSONObject().put("stringValue", em))
            }
            val endKeyHash = computeEndKeyHash(ownerSecret, sessionId)

            val fieldsObj = JSONObject().apply {
                put("channelId", JSONObject().put("stringValue", channelId))
                put("name", JSONObject().put("stringValue", name))
                put("description", JSONObject().put("stringValue", description))
                put("status", JSONObject().put("stringValue", "active"))
                put("createdByLabel", JSONObject().put("stringValue", creator))
                put("createdBySource", JSONObject().put("stringValue", "android"))
                put("totalSteps", JSONObject().put("integerValue", totalSteps.toString()))
                put("completedSteps", JSONObject().put("integerValue", "0"))
                put("members", JSONObject().put("arrayValue", JSONObject().put("values", memberValues)))
                put(
                    "allowedEmails",
                    JSONObject().put(
                        "arrayValue",
                        if (emailValues.length() > 0) JSONObject().put("values", emailValues) else JSONObject()
                    )
                )
                put("endKeyHash", JSONObject().put("stringValue", endKeyHash))
            }

            val updateObj = JSONObject().apply {
                put(
                    "name",
                    "projects/\$PROJECT_ID/databases/\$DATABASE_ID/documents/syncChannels/\$channelId/sessions/\$sessionId"
                )
                put("fields", fieldsObj)
            }

            val transforms = JSONArray().apply {
                put(JSONObject().put("fieldPath", "createdAt").put("setToServerValue", "REQUEST_TIME"))
                put(JSONObject().put("fieldPath", "updatedAt").put("setToServerValue", "REQUEST_TIME"))
            }

            val writeObj = JSONObject().apply {
                put("update", updateObj)
                put("updateTransforms", transforms)
            }

            val bodyBytes = JSONObject()
                .put("writes", JSONArray().put(writeObj))
                .toString()
                .toByteArray(Charsets.UTF_8)

            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 5000
                readTimeout = 5000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
            conn.outputStream.use { it.write(bodyBytes) }
            val code = conn.responseCode
            if (code in 200..299) {
                Pair(true, "Đã tạo phiên kiểm: \$name")
            } else {
                Pair(false, "Không thể tạo phiên kiểm (HTTP \$code). Hãy chắc chắn tài khoản đã đồng bộ ít nhất 1 lần.")
            }
        } catch (e: Exception) {
            Pair(false, "Lỗi tạo phiên kiểm: \${e.message ?: "lỗi mạng"}")
        } finally {
            conn?.disconnect()
        }
    }

    fun endCheckSession(
        context: Context,
        sessionId: String,
        completedSteps: Int,
        totalSteps: Int,
        onResult: (Boolean, String) -> Unit
    ) {
        val appCtx = context.applicationContext
        if (QrAuthHelper.isInJoinedSession(appCtx)) {
            mainHandler.post { onResult(false, "Chỉ người mở phiên mới có quyền kết thúc phiên kiểm này.") }
            return
        }
        val channelId = getChannelId(appCtx).trim()
        val ownerSecret = QrAuthHelper.getOwnerSecret(appCtx)
        if (!QrAuthHelper.isValidChannelId(channelId) || sessionId.isBlank()) {
            mainHandler.post { onResult(false, "Thiếu thông tin phiên kiểm.") }
            return
        }
        if (!QrAuthHelper.isValidOwnerSecret(ownerSecret)) {
            mainHandler.post { onResult(false, "Chỉ thiết bị người mở phiên mới có thể kết thúc phiên này.") }
            return
        }
        val safeDone = completedSteps.coerceIn(0, 100000)
        val safeTotal = totalSteps.coerceIn(0, 100000)
        val endProof = computeEndProof(ownerSecret, sessionId)
        executor.execute {
            val (ok, msg) = endCheckSessionBlocking(channelId, sessionId, safeDone, safeTotal, endProof)
            mainHandler.post { onResult(ok, msg) }
        }
    }

    private fun endCheckSessionBlocking(
        channelId: String,
        sessionId: String,
        completedSteps: Int,
        totalSteps: Int,
        endProof: String
    ): Pair<Boolean, String> {
        var conn: HttpURLConnection? = null
        return try {
            val encodedDb = URLEncoder.encode(DATABASE_ID, "UTF-8")
            val encodedKey = URLEncoder.encode(API_KEY, "UTF-8")
            val urlStr =
                "https://firestore.googleapis.com/v1/projects/\$PROJECT_ID/databases/\$encodedDb/documents:commit?key=\$encodedKey"

            val fieldsObj = JSONObject().apply {
                put("status", JSONObject().put("stringValue", "completed"))
                put("completedSteps", JSONObject().put("integerValue", completedSteps.toString()))
                put("totalSteps", JSONObject().put("integerValue", totalSteps.toString()))
                put("endProof", JSONObject().put("stringValue", endProof))
            }

            val updateObj = JSONObject().apply {
                put(
                    "name",
                    "projects/\$PROJECT_ID/databases/\$DATABASE_ID/documents/syncChannels/\$channelId/sessions/\$sessionId"
                )
                put("fields", fieldsObj)
            }

            val maskPaths = JSONArray().apply {
                put("status")
                put("completedSteps")
                put("totalSteps")
                put("endProof")
            }

            val transforms = JSONArray().apply {
                put(JSONObject().put("fieldPath", "endedAt").put("setToServerValue", "REQUEST_TIME"))
                put(JSONObject().put("fieldPath", "updatedAt").put("setToServerValue", "REQUEST_TIME"))
            }

            val writeObj = JSONObject().apply {
                put("update", updateObj)
                put("updateMask", JSONObject().put("fieldPaths", maskPaths))
                put("updateTransforms", transforms)
            }

            val bodyBytes = JSONObject()
                .put("writes", JSONArray().put(writeObj))
                .toString()
                .toByteArray(Charsets.UTF_8)

            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 5000
                readTimeout = 5000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
            conn.outputStream.use { it.write(bodyBytes) }
            val code = conn.responseCode
            if (code in 200..299) {
                Pair(true, "Đã kết thúc phiên kiểm.")
            } else {
                Pair(false, "Chỉ người mở phiên mới có quyền kết thúc phiên này (HTTP \$code).")
            }
        } catch (e: Exception) {
            Pair(false, "Lỗi kết thúc phiên: \${e.message ?: "lỗi mạng"}")
        } finally {
            conn?.disconnect()
        }
    }

    fun appendMemberToSpecificSession(context: Context, sessionId: String, rawLabel: String) {
        val appCtx = context.applicationContext
        val channelId = getChannelId(appCtx).trim()
        val cleanLabel = rawLabel.trim().take(80)
        if (
            !QrAuthHelper.isValidChannelId(channelId) ||
            !QrAuthHelper.isValidCheckSessionId(sessionId) ||
            cleanLabel.isEmpty()
        ) {
            return
        }
        executor.execute {
            val (sess, _) = fetchSingleCheckSessionBlocking(channelId, sessionId)
            if (sess == null || sess.status != "active") return@execute
            val alreadyIn = sess.members.any { it.equals(cleanLabel, ignoreCase = true) }
            if (alreadyIn || sess.members.size >= 30) return@execute
            val nextMembers = (sess.members + cleanLabel).take(30)
            updateSessionMembersBlocking(channelId, sess.id, nextMembers)
        }
    }

    private fun updateSessionMembersBlocking(
        channelId: String,
        sessionId: String,
        members: List<String>
    ): Boolean {
        var conn: HttpURLConnection? = null
        return try {
            val encodedDb = URLEncoder.encode(DATABASE_ID, "UTF-8")
            val encodedKey = URLEncoder.encode(API_KEY, "UTF-8")
            val urlStr =
                "https://firestore.googleapis.com/v1/projects/\$PROJECT_ID/databases/\$encodedDb/documents:commit?key=\$encodedKey"

            val memberValues = JSONArray()
            for (m in members) {
                val clean = m.trim().take(80)
                if (clean.isNotEmpty()) {
                    memberValues.put(JSONObject().put("stringValue", clean))
                }
            }
            val fieldsObj = JSONObject().put(
                "members",
                JSONObject().put("arrayValue", JSONObject().put("values", memberValues))
            )
            val updateObj = JSONObject().apply {
                put(
                    "name",
                    "projects/\$PROJECT_ID/databases/\$DATABASE_ID/documents/syncChannels/\$channelId/sessions/\$sessionId"
                )
                put("fields", fieldsObj)
            }
            val writeObj = JSONObject().apply {
                put("update", updateObj)
                put("updateMask", JSONObject().put("fieldPaths", JSONArray().put("members")))
                put(
                    "updateTransforms",
                    JSONArray().put(
                        JSONObject().put("fieldPath", "updatedAt").put("setToServerValue", "REQUEST_TIME")
                    )
                )
            }
            val bodyBytes = JSONObject()
                .put("writes", JSONArray().put(writeObj))
                .toString()
                .toByteArray(Charsets.UTF_8)

            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 4000
                readTimeout = 4000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
            conn.outputStream.use { it.write(bodyBytes) }
            conn.responseCode in 200..299
        } catch (_: Exception) {
            false
        } finally {
            conn?.disconnect()
        }
    }

    fun authenticateWithEmailPassword(
        context: Context,
        email: String,
        password: String,
        isSignUp: Boolean,
        onResult: (EmailAuthResult) -> Unit
    ) {
        val appCtx = context.applicationContext
        val cleanEmail = email.trim()
        val defaultRepo = AppUpdater.getGithubRepo(appCtx).trim()
        executor.execute {
            val res = performEmailPasswordAuth(cleanEmail, password, isSignUp, defaultRepo)
            mainHandler.post { onResult(res) }
        }
    }

    private fun performEmailPasswordAuth(
        email: String,
        password: String,
        isSignUp: Boolean,
        defaultRepo: String
    ): EmailAuthResult {
        var conn: HttpURLConnection? = null
        return try {
            val encodedKey = URLEncoder.encode(API_KEY, "UTF-8")
            val endpoint = if (isSignUp) "signUp" else "signInWithPassword"
            val urlStr =
                "https://identitytoolkit.googleapis.com/v1/accounts:\$endpoint?key=\$encodedKey"

            val payload = JSONObject().apply {
                put("email", email)
                put("password", password)
                put("returnSecureToken", true)
            }.toString().toByteArray(Charsets.UTF_8)

            conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 9000
                readTimeout = 9000
                doOutput = true
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
            conn.outputStream.use { it.write(payload) }

            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val body = stream?.bufferedReader()?.use { it.readText() }.orEmpty()
            conn.disconnect()
            conn = null

            if (code !in 200..299) {
                val rawErr = try {
                    JSONObject(body).optJSONObject("error")?.optString("message", "").orEmpty()
                } catch (_: Exception) {
                    ""
                }
                return EmailAuthResult(
                    success = false,
                    message = mapFirebaseAuthError(rawErr, isSignUp)
                )
            }

            val root = JSONObject(body)
            val idToken = root.optString("idToken", "").trim()
            val uid = root.optString("localId", "").trim()
            val signedEmail = root.optString("email", email).trim().ifBlank { email }

            if (idToken.isEmpty() || uid.isEmpty()) {
                return EmailAuthResult(
                    success = false,
                    message = "Không nhận được mã phiên xác thực từ Firebase."
                )
            }

            fetchOrCreateUserSyncChannel(uid, idToken, signedEmail, defaultRepo)
        } catch (e: Exception) {
            val errMsg = e.message ?: "Không xác định"
            EmailAuthResult(
                success = false,
                message = "Lỗi kết nối mạng: \$errMsg"
            )
        } finally {
            conn?.disconnect()
        }
    }

    private fun mapFirebaseAuthError(rawCode: String, isSignUp: Boolean): String {
        val code = rawCode.uppercase(Locale.US)
        return when {
            code.contains("INVALID_LOGIN_CREDENTIALS") ||
                code.contains("EMAIL_NOT_FOUND") ||
                code.contains("INVALID_PASSWORD") ->
                "Email hoặc mật khẩu không chính xác."
            code.contains("EMAIL_EXISTS") ->
                "Email này đã được đăng ký. Hãy chuyển sang tab Đăng nhập."
            code.contains("WEAK_PASSWORD") ->
                "Mật khẩu quá yếu. Vui lòng nhập tối thiểu 6 ký tự."
            code.contains("INVALID_EMAIL") ->
                "Địa chỉ email không hợp lệ."
            code.contains("OPERATION_NOT_ALLOWED") ->
                "Chưa bật phương thức Email/Mật khẩu trong Firebase Console."
            code.contains("TOO_MANY_ATTEMPTS") ->
                "Thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại."
            code.contains("USER_DISABLED") ->
                "Tài khoản này đã bị vô hiệu hóa."
            rawCode.isNotBlank() ->
                (if (isSignUp) "Đăng ký thất bại: " else "Đăng nhập thất bại: ") + rawCode
            else ->
                if (isSignUp) "Không thể tạo tài khoản. Vui lòng thử lại." else "Không thể đăng nhập. Vui lòng thử lại."
        }
    }

    private fun fetchOrCreateUserSyncChannel(
        uid: String,
        idToken: String,
        email: String,
        defaultRepo: String
    ): EmailAuthResult {
        var conn: HttpURLConnection? = null
        try {
            val encodedDb = URLEncoder.encode(DATABASE_ID, "UTF-8")
            val encodedUid = URLEncoder.encode(uid, "UTF-8")
            val encodedKey = URLEncoder.encode(API_KEY, "UTF-8")
            val getUrl =
                "https://firestore.googleapis.com/v1/projects/\$PROJECT_ID/databases/\$encodedDb/documents/workspaces/\$encodedUid?key=\$encodedKey"

            conn = (URL(getUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 8000
                readTimeout = 8000
                setRequestProperty("Authorization", "Bearer \$idToken")
                setRequestProperty("Accept", "application/json")
            }

            val code = conn.responseCode
            if (code == 200) {
                val body = conn.inputStream.bufferedReader().use { it.readText() }
                conn.disconnect()
                conn = null
                val fields = JSONObject(body).optJSONObject("fields")
                if (fields != null) {
                    val existingChannel = readString(fields, "syncChannelId", "")
                    val existingRepo = readString(fields, "apkRepo", defaultRepo)
                    val existingOwnerSecret = readString(fields, "ownerSecret", "")
                    if (QrAuthHelper.isValidChannelId(existingChannel)) {
                        ensureSyncChannelMirrorsWorkspace(
                            uid = uid,
                            idToken = idToken,
                            channelId = existingChannel,
                            workspaceFields = fields,
                            fallbackRepo = existingRepo
                        )
                        return EmailAuthResult(
                            success = true,
                            channelId = existingChannel,
                            apkRepo = existingRepo,
                            email = email,
                            ownerSecret = existingOwnerSecret,
                            message = "Đăng nhập thành công!"
                        )
                    }
                }
            } else if (code != 404) {
                conn.disconnect()
                conn = null
                return EmailAuthResult(
                    success = false,
                    message = "Không thể tải không gian đồng bộ trên Firebase (HTTP \$code)."
                )
            } else {
                conn.disconnect()
                conn = null
            }

            // Brand-new account: create both /workspaces/{uid} and /syncChannels/{channelId} atomically
            val newChannelId = generateRandomChannelId()
            val newOwnerSecret = QrAuthHelper.generateOwnerSecret()
            val safeRepo = defaultRepo.replace(Regex("[^a-zA-Z0-9_./-]"), "").take(120)
            val commitUrl =
                "https://firestore.googleapis.com/v1/projects/\$PROJECT_ID/databases/\$encodedDb/documents:commit?key=\$encodedKey"

            val defaultTapPoint = JSONObject().put(
                "mapValue",
                JSONObject().put(
                    "fields",
                    JSONObject().apply {
                        put("id", JSONObject().put("stringValue", "tap-default-1"))
                        put("label", JSONObject().put("stringValue", "Nút Xác nhận"))
                        put("xPercent", JSONObject().put("doubleValue", 50.0))
                        put("yPercent", JSONObject().put("doubleValue", 86.0))
                        put("holdMs", JSONObject().put("integerValue", "60"))
                        put("afterDelayMs", JSONObject().put("integerValue", "0"))
                    }
                )
            )
            val pointsArray = JSONObject().put(
                "arrayValue",
                JSONObject().put("values", JSONArray().put(defaultTapPoint))
            )

            val runnerConfigMap = JSONObject().put(
                "mapValue",
                JSONObject().put(
                    "fields",
                    JSONObject().apply {
                        put("intervalMs", JSONObject().put("integerValue", "1200"))
                        put("rowStep", JSONObject().put("integerValue", "1"))
                        put("repeatByQuantity", JSONObject().put("booleanValue", true))
                        put("qtyStep", JSONObject().put("integerValue", "1"))
                        put("blankFlashMs", JSONObject().put("integerValue", "150"))
                        put("formatMode", JSONObject().put("stringValue", "code_only"))
                        put("delimiter", JSONObject().put("stringValue", "|"))
                        put("loop", JSONObject().put("booleanValue", false))
                        put("beepEnabled", JSONObject().put("booleanValue", true))
                        put("qrSize", JSONObject().put("integerValue", "250"))
                        put("errorCorrection", JSONObject().put("stringValue", "M"))
                    }
                )
            )

            val autoClickProfileMap = JSONObject().put(
                "mapValue",
                JSONObject().put(
                    "fields",
                    JSONObject().apply {
                        put("screenWidth", JSONObject().put("integerValue", "1080"))
                        put("screenHeight", JSONObject().put("integerValue", "2400"))
                        put("syncWithQr", JSONObject().put("booleanValue", true))
                        put("customIntervalMs", JSONObject().put("integerValue", "1200"))
                        put("customTotalClicks", JSONObject().put("integerValue", "15"))
                        put("startDelayMs", JSONObject().put("integerValue", "3000"))
                        put("offsetAfterQrMs", JSONObject().put("integerValue", "250"))
                        put("randomJitterPx", JSONObject().put("integerValue", "3"))
                        put("points", pointsArray)
                    }
                )
            )

            val wsFields = JSONObject().apply {
                put("ownerId", JSONObject().put("stringValue", uid))
                put("syncChannelId", JSONObject().put("stringValue", newChannelId))
                put("apkRepo", JSONObject().put("stringValue", safeRepo))
                put("ownerSecret", JSONObject().put("stringValue", newOwnerSecret))
                put("items", JSONObject().put("arrayValue", JSONObject()))
                put("runnerConfig", runnerConfigMap)
                put("autoClickProfile", autoClickProfileMap)
            }

            val chFields = JSONObject().apply {
                put("ownerId", JSONObject().put("stringValue", uid))
                put("intervalMs", JSONObject().put("integerValue", "1200"))
                put("totalClicks", JSONObject().put("integerValue", "15"))
                put("startDelayMs", JSONObject().put("integerValue", "3000"))
                put("offsetAfterQrMs", JSONObject().put("integerValue", "250"))
                put("randomJitterPx", JSONObject().put("integerValue", "3"))
                put("screenWidth", JSONObject().put("integerValue", "1080"))
                put("screenHeight", JSONObject().put("integerValue", "2400"))
                put("productCount", JSONObject().put("integerValue", "0"))
                put("rowStep", JSONObject().put("integerValue", "1"))
                put("qtyStep", JSONObject().put("integerValue", "1"))
                put("repeatByQuantity", JSONObject().put("booleanValue", true))
                put("points", pointsArray)
                put("apkRepo", JSONObject().put("stringValue", safeRepo))
                put("items", JSONObject().put("arrayValue", JSONObject()))
                put("runnerConfig", runnerConfigMap)
                put("autoClickProfile", autoClickProfileMap)
            }

            val timestamps = JSONArray()
                .put(JSONObject().put("fieldPath", "createdAt").put("setToServerValue", "REQUEST_TIME"))
                .put(JSONObject().put("fieldPath", "updatedAt").put("setToServerValue", "REQUEST_TIME"))

            val wsWrite = JSONObject().apply {
                put(
                    "update",
                    JSONObject()
                        .put("name", "projects/\$PROJECT_ID/databases/\$DATABASE_ID/documents/workspaces/\$uid")
                        .put("fields", wsFields)
                )
                put("updateTransforms", timestamps)
            }

            val chWrite = JSONObject().apply {
                put(
                    "update",
                    JSONObject()
                        .put("name", "projects/\$PROJECT_ID/databases/\$DATABASE_ID/documents/syncChannels/\$newChannelId")
                        .put("fields", chFields)
                )
                put("updateTransforms", timestamps)
            }

            val commitBytes = JSONObject()
                .put("writes", JSONArray().put(wsWrite).put(chWrite))
                .toString()
                .toByteArray(Charsets.UTF_8)

            conn = (URL(commitUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 9000
                readTimeout = 9000
                doOutput = true
                setRequestProperty("Authorization", "Bearer \$idToken")
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
            conn.outputStream.use { it.write(commitBytes) }

            val commitCode = conn.responseCode
            return if (commitCode in 200..299) {
                EmailAuthResult(
                    success = true,
                    channelId = newChannelId,
                    apkRepo = safeRepo,
                    email = email,
                    ownerSecret = newOwnerSecret,
                    message = "Khởi tạo tài khoản & đăng nhập thành công!"
                )
            } else {
                EmailAuthResult(
                    success = false,
                    message = "Không thể khởi tạo kênh đồng bộ trên Firebase (HTTP \$commitCode)."
                )
            }
        } catch (e: Exception) {
            val errMsg = e.message ?: "Không xác định"
            return EmailAuthResult(
                success = false,
                message = "Lỗi khởi tạo kênh đồng bộ: \$errMsg"
            )
        } finally {
            conn?.disconnect()
        }
    }

    private fun ensureSyncChannelMirrorsWorkspace(
        uid: String,
        idToken: String,
        channelId: String,
        workspaceFields: JSONObject,
        fallbackRepo: String
    ) {
        var checkConn: HttpURLConnection? = null
        var commitConn: HttpURLConnection? = null
        try {
            val encodedDb = URLEncoder.encode(DATABASE_ID, "UTF-8")
            val encodedCh = URLEncoder.encode(channelId, "UTF-8")
            val encodedKey = URLEncoder.encode(API_KEY, "UTF-8")
            val chGetUrl =
                "https://firestore.googleapis.com/v1/projects/\$PROJECT_ID/databases/\$encodedDb/documents/syncChannels/\$encodedCh?key=\$encodedKey"

            checkConn = (URL(chGetUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 7000
                readTimeout = 7000
                setRequestProperty("Authorization", "Bearer \$idToken")
                setRequestProperty("Accept", "application/json")
            }
            val code = checkConn.responseCode
            val existingFields = if (code == 200) {
                val body = checkConn.inputStream.bufferedReader().use { it.readText() }
                JSONObject(body).optJSONObject("fields")
            } else {
                null
            }
            checkConn.disconnect()
            checkConn = null

            val alreadyHasItems = existingFields != null && existingFields.has("items")
            if (code == 200 && alreadyHasItems) {
                return
            }

            // Mirror authoritative workspace items/config into syncChannels so Web QR Login always loads identical data
            val itemsVal = workspaceFields.optJSONObject("items")
                ?: JSONObject().put("arrayValue", JSONObject())
            val itemsArr = itemsVal.optJSONObject("arrayValue")?.optJSONArray("values")
            val itemCount = itemsArr?.length() ?: 0

            val runnerMap = workspaceFields.optJSONObject("runnerConfig")
            val runnerFields = runnerMap?.optJSONObject("mapValue")?.optJSONObject("fields")
            val profileMap = workspaceFields.optJSONObject("autoClickProfile")
            val profileFields = profileMap?.optJSONObject("mapValue")?.optJSONObject("fields")

            val intervalMs = if (runnerFields != null) readLong(runnerFields, "intervalMs", 1200L) else 1200L
            val rowStep = if (runnerFields != null) readInt(runnerFields, "rowStep", 1) else 1
            val qtyStep = if (runnerFields != null) readInt(runnerFields, "qtyStep", 1) else 1
            val repeatByQty = runnerFields?.optJSONObject("repeatByQuantity")?.optBoolean("booleanValue", true) ?: true

            val startDelayMs = if (profileFields != null) readLong(profileFields, "startDelayMs", 3000L) else 3000L
            val offsetAfterQrMs = if (profileFields != null) readLong(profileFields, "offsetAfterQrMs", 250L) else 250L
            val randomJitterPx = if (profileFields != null) readInt(profileFields, "randomJitterPx", 3) else 3
            val screenWidth = if (profileFields != null) readInt(profileFields, "screenWidth", 1080) else 1080
            val screenHeight = if (profileFields != null) readInt(profileFields, "screenHeight", 2400) else 2400
            val customTotal = if (profileFields != null) readInt(profileFields, "customTotalClicks", 15) else 15
            val pointsVal = profileFields?.optJSONObject("points")
                ?: existingFields?.optJSONObject("points")
                ?: JSONObject().put(
                    "arrayValue",
                    JSONObject().put(
                        "values",
                        JSONArray().put(
                            JSONObject().put(
                                "mapValue",
                                JSONObject().put(
                                    "fields",
                                    JSONObject().apply {
                                        put("id", JSONObject().put("stringValue", "tap-default-1"))
                                        put("label", JSONObject().put("stringValue", "Nút Xác nhận"))
                                        put("xPercent", JSONObject().put("doubleValue", 50.0))
                                        put("yPercent", JSONObject().put("doubleValue", 86.0))
                                        put("holdMs", JSONObject().put("integerValue", "60"))
                                        put("afterDelayMs", JSONObject().put("integerValue", "0"))
                                    }
                                )
                            )
                        )
                    )
                )

            val safeRepo = readString(workspaceFields, "apkRepo", fallbackRepo)
                .replace(Regex("[^a-zA-Z0-9_./-]"), "")
                .take(120)

            val docPath = "projects/\$PROJECT_ID/databases/\$DATABASE_ID/documents/syncChannels/\$channelId"
            val writeObj = if (code == 404) {
                val chFields = JSONObject().apply {
                    put("ownerId", JSONObject().put("stringValue", uid))
                    put("intervalMs", JSONObject().put("integerValue", intervalMs.coerceIn(200L, 60000L).toString()))
                    put("totalClicks", JSONObject().put("integerValue", customTotal.coerceIn(1, 100000).toString()))
                    put("startDelayMs", JSONObject().put("integerValue", startDelayMs.toString()))
                    put("offsetAfterQrMs", JSONObject().put("integerValue", offsetAfterQrMs.toString()))
                    put("randomJitterPx", JSONObject().put("integerValue", randomJitterPx.toString()))
                    put("screenWidth", JSONObject().put("integerValue", screenWidth.toString()))
                    put("screenHeight", JSONObject().put("integerValue", screenHeight.toString()))
                    put("productCount", JSONObject().put("integerValue", itemCount.toString()))
                    put("rowStep", JSONObject().put("integerValue", rowStep.toString()))
                    put("qtyStep", JSONObject().put("integerValue", qtyStep.toString()))
                    put("repeatByQuantity", JSONObject().put("booleanValue", repeatByQty))
                    put("points", pointsVal)
                    put("apkRepo", JSONObject().put("stringValue", safeRepo))
                    put("items", itemsVal)
                    if (runnerMap != null) put("runnerConfig", runnerMap)
                    if (profileMap != null) put("autoClickProfile", profileMap)
                }
                val ts = JSONArray()
                    .put(JSONObject().put("fieldPath", "createdAt").put("setToServerValue", "REQUEST_TIME"))
                    .put(JSONObject().put("fieldPath", "updatedAt").put("setToServerValue", "REQUEST_TIME"))
                JSONObject().apply {
                    put("update", JSONObject().put("name", docPath).put("fields", chFields))
                    put("updateTransforms", ts)
                    put("currentDocument", JSONObject().put("exists", false))
                }
            } else {
                val patchFields = JSONObject().apply {
                    put("productCount", JSONObject().put("integerValue", itemCount.toString()))
                    put("items", itemsVal)
                    if (runnerMap != null) put("runnerConfig", runnerMap)
                    if (profileMap != null) put("autoClickProfile", profileMap)
                }
                val maskPaths = JSONArray().put("productCount").put("items")
                if (runnerMap != null) maskPaths.put("runnerConfig")
                if (profileMap != null) maskPaths.put("autoClickProfile")
                val ts = JSONArray()
                    .put(JSONObject().put("fieldPath", "updatedAt").put("setToServerValue", "REQUEST_TIME"))
                JSONObject().apply {
                    put("update", JSONObject().put("name", docPath).put("fields", patchFields))
                    put("updateMask", JSONObject().put("fieldPaths", maskPaths))
                    put("updateTransforms", ts)
                    put("currentDocument", JSONObject().put("exists", true))
                }
            }

            val commitUrl =
                "https://firestore.googleapis.com/v1/projects/\$PROJECT_ID/databases/\$encodedDb/documents:commit?key=\$encodedKey"
            val payload = JSONObject().put("writes", JSONArray().put(writeObj))
                .toString()
                .toByteArray(Charsets.UTF_8)

            commitConn = (URL(commitUrl).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                connectTimeout = 8000
                readTimeout = 8000
                doOutput = true
                setRequestProperty("Authorization", "Bearer \$idToken")
                setRequestProperty("Content-Type", "application/json; charset=utf-8")
                setRequestProperty("Accept", "application/json")
            }
            commitConn.outputStream.use { it.write(payload) }
            commitConn.responseCode
        } catch (_: Exception) {
            // Best-effort mirror; do not block login
        } finally {
            checkConn?.disconnect()
            commitConn?.disconnect()
        }
    }

    private fun generateRandomChannelId(): String {
        val alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
        val random = SecureRandom()
        val sb = StringBuilder("qrb_")
        repeat(20) {
            sb.append(alphabet[random.nextInt(alphabet.length)])
        }
        return sb.toString()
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

    private fun readBoolean(fields: JSONObject, key: String, fallback: Boolean): Boolean {
        val obj = fields.optJSONObject(key) ?: return fallback
        return if (obj.has("booleanValue")) obj.optBoolean("booleanValue", fallback) else fallback
    }
}
`;

  const accessibilityServiceKt = `package com.qrbatch.autoclick

import android.accessibilityservice.AccessibilityService
import android.accessibilityservice.GestureDescription
import android.content.Context
import android.graphics.Path
import android.os.Handler
import android.os.Looper
import android.view.accessibility.AccessibilityEvent
import kotlin.random.Random

class AutoClickAccessibilityService : AccessibilityService() {

    private val handler = Handler(Looper.getMainLooper())
    private var isRunning = false
    private var completedCycles = 0
    private var currentRunId = ""
    private var onCycleCompletedCallback: ((String, Int, Int) -> Unit)? = null
    private var onStoppedCallback: ((String, Int) -> Unit)? = null

    interface StatusListener {
        fun onProgress(running: Boolean, completed: Int, total: Int)
    }

    companion object {
        private const val PREFS_NAME = "qrbatch_acc_prefs"
        private const val KEY_AUTO_DISABLE_BANKING = "auto_disable_for_banking"

        @Volatile
        var instance: AutoClickAccessibilityService? = null
            private set

        var statusListener: StatusListener? = null

        fun isAutoDisableForBankingEnabled(context: Context): Boolean {
            return context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getBoolean(KEY_AUTO_DISABLE_BANKING, true)
        }

        fun setAutoDisableForBankingEnabled(context: Context, enabled: Boolean) {
            context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_AUTO_DISABLE_BANKING, enabled)
                .apply()
        }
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

    fun getCompletedCycles(): Int = completedCycles

    fun getResumeCycleIndex(totalCycles: Int = AutoClickConfig.current.totalCycles): Int {
        return if (completedCycles in 1 until totalCycles) completedCycles else 0
    }

    fun resetProgress() {
        completedCycles = 0
        notifyListener()
    }

    fun disableServiceSafely(): Boolean {
        stopClicking(notifyStopCallback = true)
        return try {
            if (instance === this) instance = null
            disableSelf()
            true
        } catch (_: Exception) {
            false
        }
    }

    fun startClicking(
        runId: String = "run_\${System.currentTimeMillis()}",
        startFromCycle: Int = 0,
        initialDelayOverrideMs: Long? = null,
        onCycleCompleted: ((String, Int, Int) -> Unit)? = null,
        onStopped: ((String, Int) -> Unit)? = null
    ) {
        val cfg = AutoClickConfig.current
        if (cfg.points.isEmpty()) return

        stopClicking(notifyStopCallback = false)
        currentRunId = runId
        onCycleCompletedCallback = onCycleCompleted
        onStoppedCallback = onStopped
        isRunning = true
        completedCycles = if (startFromCycle in 0 until cfg.totalCycles) startFromCycle else 0
        notifyListener()

        val initialWait = (initialDelayOverrideMs ?: (cfg.startDelayMs + cfg.offsetAfterQrMs))
            .coerceAtLeast(0L)
        handler.postDelayed({ runCycle() }, initialWait)
    }

    fun stopClicking(notifyStopCallback: Boolean = true) {
        val wasRunning = isRunning
        val finishedRunId = currentRunId
        val finishedCycles = completedCycles
        val stopCb = onStoppedCallback

        isRunning = false
        handler.removeCallbacksAndMessages(null)
        onCycleCompletedCallback = null
        onStoppedCallback = null
        notifyListener()

        if (notifyStopCallback && wasRunning && finishedRunId.isNotBlank()) {
            handler.post {
                stopCb?.invoke(finishedRunId, finishedCycles)
            }
        }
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
            val nextStepIndex = completedCycles
            val activeRunId = currentRunId
            val totalCyclesNow = cfg.totalCycles
            onCycleCompletedCallback?.invoke(activeRunId, nextStepIndex, totalCyclesNow)

            val elapsed = System.currentTimeMillis() - cycleStartMs
            val waitRemaining = (cfg.intervalMs - elapsed).coerceAtLeast(120L)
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
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import android.widget.Toast
import kotlin.math.abs

class FloatingControlService : Service(), AutoClickAccessibilityService.StatusListener {

    companion object {
        @Volatile
        var isOverlayActive: Boolean = false
            private set
    }

    private lateinit var windowManager: WindowManager
    private var controlBar: LinearLayout? = null
    private var controlBarParams: WindowManager.LayoutParams? = null
    private var floatingBubble: FrameLayout? = null
    private var floatingBubbleParams: WindowManager.LayoutParams? = null
    private var statusText: TextView? = null
    private var statusDot: View? = null
    private var bubbleCounterBadge: TextView? = null
    private var playPauseBtn: TextView? = null
    private var isMinimized = false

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
        createFloatingBubble()
        AutoClickAccessibilityService.statusListener = this
        val currentSvc = AutoClickAccessibilityService.instance
        val total = AutoClickConfig.current.totalCycles.coerceAtLeast(1)
        val initialCompleted = (currentSvc?.getCompletedCycles() ?: 0).coerceIn(0, total)
        onProgress(currentSvc?.isClicking() == true, initialCompleted, total)
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        isOverlayActive = false
        AutoClickAccessibilityService.statusListener = null
        val svc = AutoClickAccessibilityService.instance
        svc?.stopClicking()
        svc?.resetProgress()
        controlBar?.let { runCatching { windowManager.removeView(it) } }
        floatingBubble?.let { runCatching { windowManager.removeView(it) } }
        clearMarkers()
        if (svc != null && AutoClickAccessibilityService.isAutoDisableForBankingEnabled(this)) {
            if (svc.disableServiceSafely()) {
                Toast.makeText(
                    applicationContext,
                    "Đã tự tắt Trợ năng — Ngân hàng & MoMo hoạt động bình thường!",
                    Toast.LENGTH_LONG
                ).show()
            }
        }
        super.onDestroy()
    }

    override fun onProgress(running: Boolean, completed: Int, total: Int) {
        val label = "\$completed/\$total"
        statusText?.text = label
        bubbleCounterBadge?.text = label
        val isPausedMidRun = !running && completed in 1 until total
        statusDot?.background = makeCircleBg(
            when {
                running -> "#10B981"
                isPausedMidRun -> "#F59E0B"
                else -> "#64748B"
            }
        )
        playPauseBtn?.apply {
            text = when {
                running -> "❚❚ Dừng"
                isPausedMidRun -> "▶ Tiếp"
                else -> "▶ Chạy"
            }
            background = makeRoundedBg(
                colorHex = if (running) "#D97706" else "#2563EB",
                radiusDp = 11f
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
            .setContentText("Kéo điểm chạm tới vị trí cần bấm rồi nhấn Chạy.")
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
        strokeHex: String? = null,
        strokeWidthDp: Float = 1f
    ): GradientDrawable {
        return GradientDrawable().apply {
            setColor(Color.parseColor(colorHex))
            cornerRadius = radiusDp * resources.displayMetrics.density
            if (strokeHex != null) {
                setStroke(dp(strokeWidthDp).coerceAtLeast(1), Color.parseColor(strokeHex))
            }
        }
    }

    private fun makeCircleBg(colorHex: String, strokeHex: String? = null, strokeWidthDp: Float = 1.5f): GradientDrawable {
        return GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(Color.parseColor(colorHex))
            if (strokeHex != null) {
                setStroke(dp(strokeWidthDp).coerceAtLeast(1), Color.parseColor(strokeHex))
            }
        }
    }

    private fun makeDockButton(
        label: String,
        bgHex: String,
        textHex: String = "#FFFFFF",
        minWidthDp: Float = 32f,
        horizontalPadDp: Float = 9f,
        onClick: () -> Unit
    ): TextView {
        return TextView(this).apply {
            text = label
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(textHex))
            gravity = Gravity.CENTER
            minWidth = dp(minWidthDp)
            minimumHeight = dp(32f)
            background = makeRoundedBg(bgHex, 11f)
            setPadding(dp(horizontalPadDp), dp(6f), dp(horizontalPadDp), dp(6f))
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
            setPadding(dp(9f), dp(7f), dp(8f), dp(7f))
            elevation = dp(10f).toFloat()
            background = makeRoundedBg("#F20F172A", 16f, "#334155")
        }

        val grip = TextView(this).apply {
            text = "⋮⋮"
            textSize = 14f
            setTextColor(Color.parseColor("#94A3B8"))
            setPadding(dp(2f), 0, dp(6f), 0)
        }

        val dot = View(this).apply {
            background = makeCircleBg("#10B981")
            layoutParams = LinearLayout.LayoutParams(dp(7f), dp(7f)).apply {
                rightMargin = dp(5f)
            }
        }
        statusDot = dot

        val status = TextView(this).apply {
            text = "0/\${AutoClickConfig.current.totalCycles}"
            textSize = 12f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(Color.parseColor("#F8FAFC"))
            setPadding(0, 0, dp(4f), 0)
        }
        statusText = status

        var isSyncStarting = false

        val toggleBtn = makeDockButton("▶ Chạy", "#2563EB", "#FFFFFF", minWidthDp = 64f, horizontalPadDp = 11f) {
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
                isSyncStarting = false
                svc.stopClicking()
                return@makeDockButton
            }
            if (isSyncStarting) return@makeDockButton

            syncMarkerCoordinates()
            val cfg = AutoClickConfig.current
            val resumeFrom = svc.getResumeCycleIndex(cfg.totalCycles)
            val isResuming = resumeFrom > 0
            val runId = "run_\${System.currentTimeMillis()}"
            val hasChannel = FirebaseSyncClient.getChannelId(this@FloatingControlService).isNotBlank()

            if (!hasChannel) {
                svc.startClicking(
                    runId = runId,
                    startFromCycle = resumeFrom
                )
                return@makeDockButton
            }

            isSyncStarting = true
            playPauseBtn?.text = "⏳ Đồng bộ..."
            playPauseBtn?.background = makeRoundedBg("#0284C7", 10f)

            FirebaseSyncClient.publishLiveRunSignal(
                context = this@FloatingControlService,
                runId = runId,
                action = "start",
                stepIndex = resumeFrom,
                intervalMs = cfg.intervalMs,
                startDelayMs = cfg.startDelayMs,
                offsetAfterQrMs = cfg.offsetAfterQrMs,
                totalCycles = cfg.totalCycles
            ) { syncedOk, rttMs ->
                isSyncStarting = false
                if (!isOverlayActive) return@publishLiveRunSignal
                val activeSvc = AutoClickAccessibilityService.instance
                if (activeSvc == null) {
                    playPauseBtn?.text = if (isResuming) "▶ Tiếp" else "▶ Chạy"
                    playPauseBtn?.background = makeRoundedBg("#2563EB", 10f)
                    return@publishLiveRunSignal
                }

                val rttComp = if (syncedOk) (rttMs / 2L).coerceIn(0L, 400L) else 0L
                val firstClickDelay = (cfg.startDelayMs - rttComp).coerceAtLeast(0L) + cfg.offsetAfterQrMs

                if (syncedOk) {
                    Toast.makeText(
                        this@FloatingControlService,
                        if (isResuming) {
                            "Tiếp tục chạy đồng bộ từ lượt \${resumeFrom + 1}/\${cfg.totalCycles}!"
                        } else {
                            "Đã đồng bộ chạy cùng Web QRBatch!"
                        },
                        Toast.LENGTH_SHORT
                    ).show()
                }

                activeSvc.startClicking(
                    runId = runId,
                    startFromCycle = resumeFrom,
                    initialDelayOverrideMs = firstClickDelay,
                    onCycleCompleted = { activeRunId, nextStep, total ->
                        val stepMod = if (cfg.intervalMs >= 450L) 1 else 2
                        if (nextStep % stepMod == 0) {
                            FirebaseSyncClient.publishLiveRunSignal(
                                context = this@FloatingControlService,
                                runId = activeRunId,
                                action = "step",
                                stepIndex = nextStep,
                                intervalMs = cfg.intervalMs,
                                startDelayMs = cfg.startDelayMs,
                                offsetAfterQrMs = cfg.offsetAfterQrMs,
                                totalCycles = total
                            )
                        }
                    },
                    onStopped = { finishedRunId, doneCycles ->
                        FirebaseSyncClient.publishLiveRunSignal(
                            context = this@FloatingControlService,
                            runId = finishedRunId,
                            action = "stop",
                            stepIndex = doneCycles,
                            intervalMs = cfg.intervalMs,
                            startDelayMs = cfg.startDelayMs,
                            offsetAfterQrMs = cfg.offsetAfterQrMs,
                            totalCycles = cfg.totalCycles
                        )
                    }
                )
            }
        }
        playPauseBtn = toggleBtn

        val syncBtn = makeDockButton("↻", "#1E293B", "#93C5FD", minWidthDp = 30f, horizontalPadDp = 7f) {
            val svc = AutoClickAccessibilityService.instance
            if (svc?.isClicking() == true) return@makeDockButton

            val hadProgress = (svc?.getCompletedCycles() ?: 0) > 0
            svc?.resetProgress()
            onProgress(false, 0, AutoClickConfig.current.totalCycles)

            val hasChannel = FirebaseSyncClient.getChannelId(this@FloatingControlService).isNotBlank()
            if (!hasChannel) {
                Toast.makeText(
                    this@FloatingControlService,
                    "Đã đặt lại bộ đếm về 0/\${AutoClickConfig.current.totalCycles}",
                    Toast.LENGTH_SHORT
                ).show()
                return@makeDockButton
            }

            FirebaseSyncClient.fetchLatest(this@FloatingControlService, forceApply = true) { res ->
                if (res.success) {
                    onProgress(false, 0, AutoClickConfig.current.totalCycles)
                    if (!FirebaseSyncClient.isKeepLocalPoints(this@FloatingControlService)) {
                        rebuildMarkers()
                    }
                    Toast.makeText(
                        this@FloatingControlService,
                        "Đã đặt lại & đồng bộ Firebase: \${AutoClickConfig.current.intervalMs}ms · \${AutoClickConfig.current.totalCycles} lượt",
                        Toast.LENGTH_SHORT
                    ).show()
                } else if (hadProgress) {
                    Toast.makeText(
                        this@FloatingControlService,
                        "Đã đặt lại bộ đếm về 0/\${AutoClickConfig.current.totalCycles}",
                        Toast.LENGTH_SHORT
                    ).show()
                } else {
                    Toast.makeText(this@FloatingControlService, res.message, Toast.LENGTH_SHORT).show()
                }
            }
        }

        val addBtn = makeDockButton("+", "#334155", "#E2E8F0", minWidthDp = 30f, horizontalPadDp = 7f) {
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

        val removeBtn = makeDockButton("−", "#334155", "#E2E8F0", minWidthDp = 30f, horizontalPadDp = 7f) {
            if (AutoClickAccessibilityService.instance?.isClicking() == true) return@makeDockButton
            if (AutoClickConfig.current.points.size > 1) {
                AutoClickConfig.current.points.removeAt(AutoClickConfig.current.points.lastIndex)
                rebuildMarkers()
            }
        }

        val hideBtn = makeDockButton("Ẩn", "#334155", "#CBD5E1", minWidthDp = 34f, horizontalPadDp = 8f) {
            setMinimizedState(true)
        }

        val closeBtn = makeDockButton("✕", "#1E293B", "#F87171", minWidthDp = 30f, horizontalPadDp = 7f) {
            stopSelf()
        }

        container.addView(grip)
        container.addView(dot)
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
            x = dp(10f)
            y = dp(96f)
        }

        attachDragListener(container, params)
        windowManager.addView(container, params)
        controlBar = container
        controlBarParams = params
    }

    private fun createFloatingBubble() {
        val wrapper = FrameLayout(this).apply {
            visibility = View.GONE
            setPadding(dp(4f), dp(4f), dp(4f), dp(4f))
        }

        val circleSize = dp(52f)
        val circleBg = GradientDrawable(
            GradientDrawable.Orientation.BL_TR,
            intArrayOf(Color.parseColor("#1D4ED8"), Color.parseColor("#6366F1"))
        ).apply {
            shape = GradientDrawable.OVAL
            setStroke(dp(2f), Color.parseColor("#80FFFFFF"))
        }

        val iconView = TextView(this).apply {
            text = "⚡"
            textSize = 20f
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            background = circleBg
            elevation = dp(8f).toFloat()
            layoutParams = FrameLayout.LayoutParams(circleSize, circleSize).apply {
                gravity = Gravity.CENTER
                topMargin = dp(4f)
                rightMargin = dp(4f)
            }
        }

        val badge = TextView(this).apply {
            text = "0/\${AutoClickConfig.current.totalCycles}"
            textSize = 9.5f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(Color.WHITE)
            background = makeRoundedBg("#10B981", 10f, "#0F172A", 1.5f)
            setPadding(dp(5f), dp(1.5f), dp(5f), dp(1.5f))
            elevation = dp(10f).toFloat()
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                gravity = Gravity.TOP or Gravity.END
            }
        }
        bubbleCounterBadge = badge

        wrapper.addView(iconView)
        wrapper.addView(badge)

        val metrics = resources.displayMetrics
        val params = WindowManager.LayoutParams(
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.WRAP_CONTENT,
            WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY,
            WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE,
            PixelFormat.TRANSLUCENT
        ).apply {
            gravity = Gravity.TOP or Gravity.START
            x = (metrics.widthPixels - dp(72f)).coerceAtLeast(dp(12f))
            y = dp(120f)
        }

        attachDragListener(
            view = wrapper,
            params = params,
            onClick = { setMinimizedState(false) }
        )
        windowManager.addView(wrapper, params)
        floatingBubble = wrapper
        floatingBubbleParams = params
    }

    private fun setMinimizedState(minimized: Boolean) {
        isMinimized = minimized
        controlBar?.visibility = if (minimized) View.GONE else View.VISIBLE
        floatingBubble?.visibility = if (minimized) View.VISIBLE else View.GONE
        if (minimized) {
            Toast.makeText(
                this,
                "Đã thu nhỏ HUD thành bong bóng nổi — chạm bong bóng để mở lại.",
                Toast.LENGTH_SHORT
            ).show()
        }
    }

    private fun clearMarkers() {
        markers.forEach { entry -> runCatching { windowManager.removeView(entry.view) } }
        markers.clear()
    }

    private fun rebuildMarkers() {
        clearMarkers()
        val sizePx = dp(48f)
        val isRunningNow = AutoClickAccessibilityService.instance?.isClicking() == true

        AutoClickConfig.current.points.forEachIndexed { idx, point ->
            val marker = TargetMarkerView(this, idx + 1).apply {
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

            attachDragListener(marker, params, onMoved = {
                val loc = IntArray(2)
                marker.getLocationOnScreen(loc)
                point.x = loc[0] + sizePx / 2f
                point.y = loc[1] + sizePx / 2f
            })

            windowManager.addView(marker, params)
            markers.add(MarkerEntry(marker, params, point))
        }
    }

    private fun syncMarkerCoordinates() {
        val sizePx = dp(48f)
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
        onMoved: (() -> Unit)? = null,
        onClick: (() -> Unit)? = null
    ) {
        var initialX = 0
        var initialY = 0
        var touchX = 0f
        var touchY = 0f
        var moved = false
        val slop = dp(6f)

        view.setOnTouchListener { _, event ->
            when (event.action) {
                MotionEvent.ACTION_DOWN -> {
                    initialX = params.x
                    initialY = params.y
                    touchX = event.rawX
                    touchY = event.rawY
                    moved = false
                    true
                }
                MotionEvent.ACTION_MOVE -> {
                    val dx = (event.rawX - touchX).toInt()
                    val dy = (event.rawY - touchY).toInt()
                    if (abs(dx) > slop || abs(dy) > slop) {
                        moved = true
                    }
                    params.x = initialX + dx
                    params.y = initialY + dy
                    windowManager.updateViewLayout(view, params)
                    onMoved?.invoke()
                    true
                }
                MotionEvent.ACTION_UP -> {
                    if (!moved && onClick != null) {
                        onClick()
                    }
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
        private val haloPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#382563EB")
            style = Paint.Style.FILL
        }
        private val outerRingPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#CCFFFFFF")
            style = Paint.Style.STROKE
            strokeWidth = 2.5f * resources.displayMetrics.density
        }
        private val corePaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.parseColor("#1D4ED8")
            style = Paint.Style.FILL
        }
        private val textPaint = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE
            textAlign = Paint.Align.CENTER
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            textSize = 12f * resources.displayMetrics.density
        }

        override fun onDraw(canvas: Canvas) {
            super.onDraw(canvas)
            val cx = width / 2f
            val cy = height / 2f
            val outerR = (minOf(width, height) / 2f) - (2f * resources.displayMetrics.density)
            val coreR = outerR * 0.68f

            canvas.drawCircle(cx, cy, outerR, haloPaint)
            canvas.drawCircle(cx, cy, coreR, corePaint)
            canvas.drawCircle(cx, cy, coreR, outerRingPaint)

            val textY = cy - ((textPaint.descent() + textPaint.ascent()) / 2f)
            canvas.drawText(indexNum.toString(), cx, textY, textPaint)
        }
    }
}
`;

  const qrAuthHelperKt = `package com.qrbatch.autoclick

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import com.google.zxing.BarcodeFormat
import com.google.zxing.qrcode.QRCodeWriter
import org.json.JSONObject
import java.net.URLEncoder

object QrAuthHelper {

    const val DEFAULT_WEB_APP_URL = "${safeWebAppUrl}"

    private const val PREFS_NAME = "qrbatch_qr_auth_prefs"
    private const val KEY_ACCOUNT_LABEL = "qr_account_label"
    private const val KEY_LOGGED_IN = "qr_logged_in"
    private const val KEY_AUTH_PROVIDER = "qr_auth_provider"
    private const val KEY_OWNER_SECRET = "qr_owner_secret"
    private const val KEY_PERSONAL_CHANNEL = "qr_personal_channel_id"
    private const val KEY_PERSONAL_REPO = "qr_personal_apk_repo"
    private const val KEY_JOINED_SESSION_ACTIVE = "qr_joined_session_active"
    private const val KEY_JOINED_SESSION_ID = "qr_joined_session_id"
    private const val KEY_JOINED_SESSION_NAME = "qr_joined_session_name"
    private const val KEY_JOINED_SESSION_OWNER = "qr_joined_session_owner"

    data class QrAccountData(
        val channelId: String,
        val apkRepo: String = "",
        val accountLabel: String = "",
        val provider: String = "qr",
        val ownerSecret: String = ""
    )

    data class JoinedSessionData(
        val channelId: String,
        val sessionId: String = "",
        val sessionName: String = "Phiên kiểm chung",
        val ownerName: String = "",
        val apkRepo: String = ""
    )

    private val channelRegex = Regex("^[a-zA-Z0-9_-]{16,64}\$")
    private val webSessionRegex = Regex("^qrs_[a-zA-Z0-9_-]{20,60}\$")
    private val ownerSecretRegex = Regex("^own_[a-zA-Z0-9_-]{24,60}\$")
    private val checkSessionIdRegex = Regex("^chk_[a-zA-Z0-9_-]{18,48}\$")

    fun buildGoogleAuthUrl(): String {
        val base = DEFAULT_WEB_APP_URL.trim().trimEnd('/')
        return "\$base/?mobile_auth=google"
    }

    fun isValidChannelId(id: String): Boolean = channelRegex.matches(id.trim())

    fun isValidWebSessionId(id: String): Boolean = webSessionRegex.matches(id.trim())

    fun isValidOwnerSecret(secret: String): Boolean = ownerSecretRegex.matches(secret.trim())

    fun isValidCheckSessionId(id: String): Boolean = checkSessionIdRegex.matches(id.trim())

    fun generateOwnerSecret(): String {
        val alphabet = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789"
        val rnd = java.security.SecureRandom()
        val sb = StringBuilder("own_")
        repeat(28) {
            sb.append(alphabet[rnd.nextInt(alphabet.length)])
        }
        return sb.toString()
    }

    fun getOwnerSecret(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_OWNER_SECRET, "").orEmpty().trim()
        return if (isValidOwnerSecret(raw)) raw else ""
    }

    fun getOrCreateOwnerSecret(context: Context): String {
        val existing = getOwnerSecret(context)
        if (existing.isNotEmpty()) return existing
        val created = generateOwnerSecret()
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putString(KEY_OWNER_SECRET, created)
            .apply()
        return created
    }

    fun parseSessionJoinPayload(raw: String): JoinedSessionData? {
        val text = raw.trim()
        if (text.isEmpty()) return null
        if (!text.startsWith("qrbatch://join", ignoreCase = true)) return null
        return try {
            val uri = Uri.parse(text)
            val channel = (uri.getQueryParameter("c") ?: uri.getQueryParameter("channel") ?: "").trim()
            if (!isValidChannelId(channel)) return null
            val rawSid = (uri.getQueryParameter("sid") ?: "").trim()
            val sid = if (isValidCheckSessionId(rawSid)) rawSid else ""
            val sessionName = (uri.getQueryParameter("s") ?: "").trim().take(60).ifBlank { "Phiên kiểm chung" }
            val ownerName = (uri.getQueryParameter("o") ?: "").trim().take(60)
            val repo = (uri.getQueryParameter("r") ?: "").trim()
            JoinedSessionData(
                channelId = channel,
                sessionId = sid,
                sessionName = sessionName,
                ownerName = ownerName,
                apkRepo = repo
            )
        } catch (_: Exception) {
            null
        }
    }

    fun parseWebLoginSessionId(raw: String): String? {
        val text = raw.trim()
        if (text.isEmpty()) return null
        if (isValidWebSessionId(text)) return text
        if (text.startsWith("qrbatch://weblogin") || text.contains("weblogin")) {
            return try {
                val uri = Uri.parse(text)
                val s = (uri.getQueryParameter("s") ?: uri.getQueryParameter("session") ?: "").trim()
                if (isValidWebSessionId(s)) s else null
            } catch (_: Exception) {
                null
            }
        }
        return null
    }

    fun parseQrPayload(raw: String): QrAccountData? {
        val text = raw.trim()
        if (text.isEmpty()) return null

        // 1. Direct raw channel ID
        if (isValidChannelId(text)) {
            return QrAccountData(channelId = text)
        }

        // 2. URI format: qrbatch://pair?c=...&r=...&n=...&k=...&provider=google
        if (text.startsWith("qrbatch://") || text.startsWith("http://") || text.startsWith("https://")) {
            return try {
                val uri = Uri.parse(text)
                val channel = (uri.getQueryParameter("c") ?: uri.getQueryParameter("channel") ?: "").trim()
                if (!isValidChannelId(channel)) return null
                val repo = (uri.getQueryParameter("r") ?: "").trim()
                val label = (uri.getQueryParameter("n") ?: "").trim().take(80)
                val provider = (uri.getQueryParameter("provider") ?: "qr").trim().lowercase()
                val rawSecret = (uri.getQueryParameter("k") ?: "").trim()
                val secret = if (isValidOwnerSecret(rawSecret)) rawSecret else ""
                QrAccountData(
                    channelId = channel,
                    apkRepo = repo,
                    accountLabel = label,
                    provider = if (provider == "google") "google" else "qr",
                    ownerSecret = secret
                )
            } catch (_: Exception) {
                null
            }
        }

        // 3. JSON format
        if (text.startsWith("{") && text.endsWith("}")) {
            return try {
                val obj = JSONObject(text)
                val channel = obj.optString("c", obj.optString("channelId", obj.optString("syncChannelId", ""))).trim()
                if (!isValidChannelId(channel)) return null
                val repo = obj.optString("r", obj.optString("apkRepo", "")).trim()
                val label = obj.optString("n", obj.optString("accountLabel", "")).trim().take(80)
                val provider = obj.optString("provider", "qr").trim().lowercase()
                val rawSecret = obj.optString("k", obj.optString("ownerSecret", "")).trim()
                val secret = if (isValidOwnerSecret(rawSecret)) rawSecret else ""
                QrAccountData(
                    channelId = channel,
                    apkRepo = repo,
                    accountLabel = label,
                    provider = if (provider == "google") "google" else "qr",
                    ownerSecret = secret
                )
            } catch (_: Exception) {
                null
            }
        }

        return null
    }

    fun saveAccount(context: Context, data: QrAccountData) {
        val prevChannel = FirebaseSyncClient.getChannelId(context).trim()
        val nextChannel = data.channelId.trim()
        if (prevChannel != nextChannel) {
            BarcodeQueueStore.clearQueue(context)
        }
        FirebaseSyncClient.saveChannelId(context, nextChannel)
        if (data.apkRepo.contains("/")) {
            AppUpdater.saveGithubRepo(context, data.apkRepo)
        }
        val label = data.accountLabel.ifBlank { "Tài khoản QRBatch (\${nextChannel.take(10)})" }
        val normalizedProvider = when (data.provider.trim().lowercase()) {
            "google" -> "google"
            "password" -> "password"
            else -> "qr"
        }
        val editor = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_LOGGED_IN, true)
            .putString(KEY_ACCOUNT_LABEL, label)
            .putString(KEY_AUTH_PROVIDER, normalizedProvider)
            .putBoolean(KEY_JOINED_SESSION_ACTIVE, false)
            .remove(KEY_JOINED_SESSION_ID)
            .remove(KEY_JOINED_SESSION_NAME)
            .remove(KEY_JOINED_SESSION_OWNER)
            .remove(KEY_PERSONAL_CHANNEL)
            .remove(KEY_PERSONAL_REPO)
        if (isValidOwnerSecret(data.ownerSecret)) {
            editor.putString(KEY_OWNER_SECRET, data.ownerSecret.trim())
        } else if (prevChannel != nextChannel) {
            editor.remove(KEY_OWNER_SECRET)
        }
        editor.apply()
    }

    fun enterJoinedSession(context: Context, data: JoinedSessionData) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val alreadyJoined = prefs.getBoolean(KEY_JOINED_SESSION_ACTIVE, false)
        val currentChannel = FirebaseSyncClient.getChannelId(context).trim()
        val nextChannel = data.channelId.trim()
        if (currentChannel != nextChannel) {
            BarcodeQueueStore.clearQueue(context)
        }
        val editor = prefs.edit()
        if (!alreadyJoined) {
            if (isValidChannelId(currentChannel) && currentChannel != nextChannel) {
                editor.putString(KEY_PERSONAL_CHANNEL, currentChannel)
                editor.putString(KEY_PERSONAL_REPO, AppUpdater.getGithubRepo(context))
            }
        }
        val existingLabel = prefs.getString(KEY_ACCOUNT_LABEL, "").orEmpty().trim()
        if (existingLabel.isEmpty()) {
            editor.putString(KEY_ACCOUNT_LABEL, "Thành viên (Android)")
            editor.putString(KEY_AUTH_PROVIDER, "qr")
        }
        editor
            .putBoolean(KEY_LOGGED_IN, true)
            .putBoolean(KEY_JOINED_SESSION_ACTIVE, true)
            .putString(KEY_JOINED_SESSION_ID, if (isValidCheckSessionId(data.sessionId)) data.sessionId.trim() else "")
            .putString(KEY_JOINED_SESSION_NAME, data.sessionName.ifBlank { "Phiên kiểm chung" })
            .putString(KEY_JOINED_SESSION_OWNER, data.ownerName)
            .apply()

        FirebaseSyncClient.saveChannelId(context, nextChannel)
        if (data.apkRepo.contains("/")) {
            AppUpdater.saveGithubRepo(context, data.apkRepo)
        }
    }

    fun leaveJoinedSession(context: Context): Boolean {
        BarcodeQueueStore.clearQueue(context)
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val personalChannel = prefs.getString(KEY_PERSONAL_CHANNEL, "").orEmpty().trim()
        val personalRepo = prefs.getString(KEY_PERSONAL_REPO, "").orEmpty().trim()
        val editor = prefs.edit()
            .putBoolean(KEY_JOINED_SESSION_ACTIVE, false)
            .remove(KEY_JOINED_SESSION_ID)
            .remove(KEY_JOINED_SESSION_NAME)
            .remove(KEY_JOINED_SESSION_OWNER)
            .remove(KEY_PERSONAL_CHANNEL)
            .remove(KEY_PERSONAL_REPO)

        return if (isValidChannelId(personalChannel)) {
            editor.apply()
            FirebaseSyncClient.saveChannelId(context, personalChannel)
            if (personalRepo.contains("/")) {
                AppUpdater.saveGithubRepo(context, personalRepo)
            }
            true
        } else {
            editor
                .putBoolean(KEY_LOGGED_IN, false)
                .remove(KEY_ACCOUNT_LABEL)
                .remove(KEY_AUTH_PROVIDER)
                .remove(KEY_OWNER_SECRET)
                .apply()
            FirebaseSyncClient.saveChannelId(context, "")
            false
        }
    }

    fun isInJoinedSession(context: Context): Boolean {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getBoolean(KEY_JOINED_SESSION_ACTIVE, false) &&
            isValidChannelId(FirebaseSyncClient.getChannelId(context))
    }

    fun getPersonalChannelId(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        if (prefs.getBoolean(KEY_JOINED_SESSION_ACTIVE, false)) {
            val savedPersonal = prefs.getString(KEY_PERSONAL_CHANNEL, "").orEmpty().trim()
            return if (isValidChannelId(savedPersonal)) savedPersonal else ""
        }
        val ch = FirebaseSyncClient.getChannelId(context)
        return if (isValidChannelId(ch)) ch else ""
    }

    fun getJoinedSessionId(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val raw = prefs.getString(KEY_JOINED_SESSION_ID, "").orEmpty().trim()
        return if (isValidCheckSessionId(raw)) raw else ""
    }

    fun getJoinedSessionName(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getString(KEY_JOINED_SESSION_NAME, "").orEmpty().trim().ifBlank { "Phiên kiểm chung" }
    }

    fun getJoinedSessionOwner(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getString(KEY_JOINED_SESSION_OWNER, "").orEmpty().trim()
    }

    fun getAuthProvider(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        return prefs.getString(KEY_AUTH_PROVIDER, "password").orEmpty().ifBlank { "password" }
    }

    fun getAccountLabel(context: Context): String {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val saved = prefs.getString(KEY_ACCOUNT_LABEL, "").orEmpty().trim()
        if (saved.isNotEmpty()) return saved
        val channel = FirebaseSyncClient.getChannelId(context)
        return if (isValidChannelId(channel)) "Phiên đồng bộ (\${channel.take(10)})" else ""
    }

    fun isLoggedIn(context: Context): Boolean {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        val flag = prefs.getBoolean(KEY_LOGGED_IN, false)
        return flag && isValidChannelId(FirebaseSyncClient.getChannelId(context))
    }

    fun clearAccount(context: Context) {
        BarcodeQueueStore.clearQueue(context)
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_LOGGED_IN, false)
            .putBoolean(KEY_JOINED_SESSION_ACTIVE, false)
            .remove(KEY_ACCOUNT_LABEL)
            .remove(KEY_AUTH_PROVIDER)
            .remove(KEY_OWNER_SECRET)
            .remove(KEY_JOINED_SESSION_ID)
            .remove(KEY_JOINED_SESSION_NAME)
            .remove(KEY_JOINED_SESSION_OWNER)
            .remove(KEY_PERSONAL_CHANNEL)
            .remove(KEY_PERSONAL_REPO)
            .apply()
        FirebaseSyncClient.saveChannelId(context, "")
    }

    fun buildPairUri(context: Context): String {
        val channel = FirebaseSyncClient.getChannelId(context)
        if (!isValidChannelId(channel)) return ""
        val repo = AppUpdater.getGithubRepo(context)
        val label = getAccountLabel(context)
        val sb = StringBuilder("qrbatch://pair?c=")
            .append(URLEncoder.encode(channel, "UTF-8"))
        if (repo.contains("/")) {
            sb.append("&r=").append(URLEncoder.encode(repo, "UTF-8"))
        }
        if (label.isNotBlank()) {
            sb.append("&n=").append(URLEncoder.encode(label, "UTF-8"))
        }
        if (!isInJoinedSession(context)) {
            val secret = getOwnerSecret(context)
            if (isValidOwnerSecret(secret)) {
                sb.append("&k=").append(URLEncoder.encode(secret, "UTF-8"))
            }
        }
        return sb.toString()
    }

    fun generateQrBitmap(content: String, sizePx: Int): Bitmap? {
        if (content.isBlank() || sizePx <= 0) return null
        return try {
            val matrix = QRCodeWriter().encode(content, BarcodeFormat.QR_CODE, sizePx, sizePx)
            val bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.RGB_565)
            for (x in 0 until sizePx) {
                for (y in 0 until sizePx) {
                    bmp.setPixel(x, y, if (matrix.get(x, y)) Color.BLACK else Color.WHITE)
                }
            }
            bmp
        } catch (_: Exception) {
            null
        }
    }
}
`;

  const mainActivityKt = `package com.qrbatch.autoclick

import android.app.AlertDialog
import android.app.Dialog
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Intent
import android.content.res.ColorStateList
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.ColorDrawable
import android.graphics.drawable.Drawable
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.LayerDrawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.Editable
import android.text.InputType
import android.text.TextUtils
import android.text.TextWatcher
import android.view.Gravity
import android.view.View
import android.view.Window
import android.view.WindowManager
import android.view.inputmethod.InputMethodManager
import android.widget.CheckBox
import java.io.File
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.app.AppCompatDelegate
import androidx.appcompat.widget.SwitchCompat
import androidx.core.view.WindowInsetsControllerCompat
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions

class MainActivity : AppCompatActivity() {

    // Stitch Light / Obsidian Dark Cobalt Design System Tokens
    private var isDarkMode = false
    private var colBg = "#FAF8FF"
    private var colSurfaceLow = "#F2F3FF"
    private var colSurfaceCard = "#FFFFFF"
    private var colOutline = "#C3C6D7"
    private var colDivider = "#E2E7FF"
    private var colInk = "#131B2E"
    private var colInkMuted = "#434655"
    private var colInkSubtle = "#737686"
    private var colPrimary = "#004AC6"
    private var colPrimaryBtn = "#2563EB"
    private var colPrimaryFixed = "#DBE1FF"
    private var colEmeraldBg = "#D8FCEB"
    private var colEmeraldBorder = "#8EE5BE"
    private var colEmeraldText = "#005236"
    private var colEmeraldDot = "#006C49"
    private var colAmberBg = "#FFF3DB"
    private var colAmberBorder = "#F5D08A"
    private var colAmberText = "#653E00"
    private var colError = "#BA1A1A"
    private var colErrorBg = "#FFDAD6"
    private var colScannerDark = "#283044"
    private var colInverseBtnBg = "#131B2E"

    private fun applyThemePalette(dark: Boolean) {
        isDarkMode = dark
        if (dark) {
            colBg = "#0B1120"
            colSurfaceLow = "#172033"
            colSurfaceCard = "#111827"
            colOutline = "#2A364F"
            colDivider = "#1F2A40"
            colInk = "#F1F5F9"
            colInkMuted = "#B6C2D9"
            colInkSubtle = "#8494B2"
            colPrimary = "#60A5FA"
            colPrimaryBtn = "#3B82F6"
            colPrimaryFixed = "#1E3258"
            colEmeraldBg = "#0D2B22"
            colEmeraldBorder = "#1B5E46"
            colEmeraldText = "#6EE7B7"
            colEmeraldDot = "#10B981"
            colAmberBg = "#2C200E"
            colAmberBorder = "#6B4A14"
            colAmberText = "#FCD34D"
            colError = "#F87171"
            colErrorBg = "#3B1518"
            colScannerDark = "#070B14"
            colInverseBtnBg = "#2563EB"
        } else {
            colBg = "#FAF8FF"
            colSurfaceLow = "#F2F3FF"
            colSurfaceCard = "#FFFFFF"
            colOutline = "#C3C6D7"
            colDivider = "#E2E7FF"
            colInk = "#131B2E"
            colInkMuted = "#434655"
            colInkSubtle = "#737686"
            colPrimary = "#004AC6"
            colPrimaryBtn = "#2563EB"
            colPrimaryFixed = "#DBE1FF"
            colEmeraldBg = "#D8FCEB"
            colEmeraldBorder = "#8EE5BE"
            colEmeraldText = "#005236"
            colEmeraldDot = "#006C49"
            colAmberBg = "#FFF3DB"
            colAmberBorder = "#F5D08A"
            colAmberText = "#653E00"
            colError = "#BA1A1A"
            colErrorBg = "#FFDAD6"
            colScannerDark = "#283044"
            colInverseBtnBg = "#131B2E"
        }
    }

    private fun toggleThemeMode() {
        val nextDark = !isDarkMode
        getSharedPreferences("qrbatch_ui_prefs", MODE_PRIVATE)
            .edit()
            .putString("theme_mode", if (nextDark) "dark" else "light")
            .apply()
        AppCompatDelegate.setDefaultNightMode(
            if (nextDark) AppCompatDelegate.MODE_NIGHT_YES else AppCompatDelegate.MODE_NIGHT_NO
        )
        recreate()
    }

    private lateinit var rootFrame: FrameLayout
    private lateinit var mainWorkspaceFrame: FrameLayout
    private lateinit var dashboardTabContainer: LinearLayout
    private lateinit var sessionsTabContainer: LinearLayout
    private lateinit var qrAccountTabContainer: LinearLayout

    // Dashboard Views
    private lateinit var dashStatusDot: View
    private lateinit var dashSyncAccountText: TextView
    private lateinit var dashSyncPill: LinearLayout
    private lateinit var systemStatusBadge: TextView
    private lateinit var accStatusSubtitle: TextView
    private lateinit var accSwitch: SwitchCompat
    private lateinit var overlayStatusSubtitle: TextView
    private lateinit var overlaySwitch: SwitchCompat
    private lateinit var bankingSafeBox: LinearLayout
    private lateinit var autoDisableAccCheck: CheckBox
    private lateinit var restrictedHelpBox: LinearLayout
    private lateinit var barcodeImeBadge: TextView
    private lateinit var barcodeImeQueueSummary: TextView

    private lateinit var lastSyncTimeLabel: TextView
    private lateinit var metricIntervalValue: TextView
    private lateinit var metricTotalValue: TextView
    private lateinit var metricPointsValue: TextView
    private lateinit var pointsCountNumber: TextView
    private lateinit var manualTuningContainer: LinearLayout
    private lateinit var manualTuningArrow: TextView
    private lateinit var dashSyncNowBtn: LinearLayout

    // Update Banner Views
    private lateinit var updateBannerCard: LinearLayout
    private lateinit var updateTitleText: TextView
    private lateinit var updateNotesText: TextView
    private lateinit var updateActionBtn: TextView

    // Joined Check Session Banner Views
    private lateinit var joinedSessionBanner: LinearLayout
    private lateinit var joinedSessionTitleText: TextView
    private lateinit var joinedSessionSubText: TextView

    // Floating Launch CTA (Tab 0) & Liquid Glass Dock
    private lateinit var floatingLaunchBtn: LinearLayout
    private lateinit var floatingLaunchIcon: ImageView
    private lateinit var floatingLaunchLabel: TextView
    private lateinit var dockTabDashboard: LinearLayout
    private lateinit var dockTabDashboardIcon: ImageView
    private lateinit var dockTabDashboardText: TextView
    private lateinit var dockTabSessions: LinearLayout
    private lateinit var dockTabSessionsIcon: ImageView
    private lateinit var dockTabSessionsText: TextView
    private lateinit var dockTabQr: LinearLayout
    private lateinit var dockTabQrIcon: ImageView
    private lateinit var dockTabQrText: TextView

    // Tab 1 (Check Sessions) Views
    private lateinit var sessionsSummaryBadge: TextView
    private lateinit var sessionsCreateBtn: TextView
    private lateinit var sessionsListContainer: LinearLayout
    private lateinit var sessionsFilterAllBtn: TextView
    private lateinit var sessionsFilterActiveBtn: TextView
    private lateinit var sessionsFilterEndedBtn: TextView
    private var sessionsFilterMode: String = "all"
    private var cachedCheckSessions: List<FirebaseSyncClient.CheckSessionItem> = emptyList()
    private var isLoadingSessions: Boolean = false

    // Tab 2 (QR & Account) Views
    private lateinit var profileAvatarInitial: TextView
    private lateinit var profileAccountName: TextView
    private lateinit var profileProviderSubtitle: TextView
    private lateinit var profileSyncBadge: TextView
    private lateinit var channelCodePreview: TextView
    private lateinit var firebaseStatusText: TextView
    private lateinit var apkVersionStatusPill: TextView
    private lateinit var advancedSectionBody: LinearLayout
    private lateinit var advancedSectionArrow: TextView

    // Inputs
    private lateinit var intervalInput: EditText
    private lateinit var totalInput: EditText
    private lateinit var delayInput: EditText
    private lateinit var offsetInput: EditText
    private lateinit var channelInput: EditText
    private lateinit var jsonPayloadInput: EditText
    private lateinit var autoSyncCheck: CheckBox
    private lateinit var keepPointsCheck: CheckBox

    private val speedPresetViews = mutableListOf<Pair<Long, TextView>>()
    private val pollHandler = Handler(Looper.getMainLooper())
    private var isProgrammaticUpdate = false
    private var isSwitchSyncing = false
    private var activeTabIndex = 0
    private var manualTuningExpanded = false
    private var advancedExpanded = false
    private var gateOverlay: FrameLayout? = null
    private var welcomeOverlay: LinearLayout? = null
    private var pendingUpdate: AppUpdater.UpdateInfo? = null
    private var isDownloadingUpdate = false
    private var promptedVersionName: String = ""

    private val qrScanLauncher = registerForActivityResult(ScanContract()) { result ->
        val raw = result.contents?.trim().orEmpty()
        if (raw.isEmpty()) return@registerForActivityResult

        // 1. Scan QR to join a check session (qrbatch://join?c=...&s=...&o=...)
        val joinSession = QrAuthHelper.parseSessionJoinPayload(raw)
        if (joinSession != null) {
            handleJoinCheckSession(joinSession)
            return@registerForActivityResult
        }

        // 2. Scan QR to approve Web login (qrbatch://weblogin?s=...)
        val webSessionId = QrAuthHelper.parseWebLoginSessionId(raw)
        if (webSessionId != null) {
            if (!QrAuthHelper.isLoggedIn(this)) {
                AlertDialog.Builder(this)
                    .setTitle("App điện thoại chưa đăng nhập")
                    .setMessage(
                        "Vui lòng đăng nhập trên ứng dụng bằng Email/Mật khẩu hoặc Google trước khi phê duyệt QR cho Web."
                    )
                    .setPositiveButton("Đã hiểu", null)
                    .show()
                return@registerForActivityResult
            }
            promptConfirmWebQrLogin(webSessionId)
            return@registerForActivityResult
        }

        // 3. Scan QR to pair/sign in directly (qrbatch://pair?c=...&k=own_... or raw qrb_...)
        val pairPayload = QrAuthHelper.parseQrPayload(raw)
        if (pairPayload != null) {
            QrAuthHelper.saveAccount(this, pairPayload)
            channelInput.setText(pairPayload.channelId)
            refreshQrAccountUi()
            dismissWelcomeScreen()
            updateAccessGates()
            Toast.makeText(
                this,
                "Đăng nhập bằng mã QR thành công! Đang đồng bộ dữ liệu...",
                Toast.LENGTH_SHORT
            ).show()
            triggerFirebaseSync(forceApply = true, showToast = false)
            refreshCheckSessions()
            return@registerForActivityResult
        }

        Toast.makeText(
            this,
            "Mã QR không phải mã tham gia phiên kiểm hoặc mã đăng nhập Web QRBatch.",
            Toast.LENGTH_LONG
        ).show()
    }

    private val pollRunnable = object : Runnable {
        override fun run() {
            if (FirebaseSyncClient.isAutoSyncEnabled(this@MainActivity)) {
                triggerFirebaseSync(forceApply = false, showToast = false)
            }
            pollHandler.postDelayed(this, 4000L)
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        val initialUiPrefs = getSharedPreferences("qrbatch_ui_prefs", MODE_PRIVATE)
        val savedDark = initialUiPrefs.getString("theme_mode", "light") == "dark"
        applyThemePalette(savedDark)
        val desiredNightMode = if (savedDark) {
            AppCompatDelegate.MODE_NIGHT_YES
        } else {
            AppCompatDelegate.MODE_NIGHT_NO
        }
        if (AppCompatDelegate.getDefaultNightMode() != desiredNightMode) {
            AppCompatDelegate.setDefaultNightMode(desiredNightMode)
        }
        super.onCreate(savedInstanceState)

        window.statusBarColor = Color.parseColor(colSurfaceCard)
        window.navigationBarColor = Color.parseColor(colBg)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = !isDarkMode
            isAppearanceLightNavigationBars = !isDarkMode
        }

        rootFrame = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor(colBg))
        }

        mainWorkspaceFrame = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor(colBg))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        // Build Tab 0 (Dashboard), Tab 1 (Check Sessions) & Tab 2 (QR & Account)
        dashboardTabContainer = buildDashboardTab()
        sessionsTabContainer = buildSessionsTab()
        sessionsTabContainer.visibility = View.GONE
        qrAccountTabContainer = buildQrAccountTab()
        qrAccountTabContainer.visibility = View.GONE

        mainWorkspaceFrame.addView(dashboardTabContainer)
        mainWorkspaceFrame.addView(sessionsTabContainer)
        mainWorkspaceFrame.addView(qrAccountTabContainer)

        // Floating Primary Action Button (above Liquid Glass Dock on Tab 0)
        floatingLaunchBtn = buildFloatingLaunchCta()
        mainWorkspaceFrame.addView(floatingLaunchBtn)

        // Liquid Glass Floating Bottom Navigation Dock (centered capsule)
        val liquidGlassDock = buildLiquidGlassFloatingDock()
        mainWorkspaceFrame.addView(liquidGlassDock)

        rootFrame.addView(mainWorkspaceFrame)
        setContentView(rootFrame)

        val uiPrefs = getSharedPreferences("qrbatch_ui_prefs", MODE_PRIVATE)
        activeTabIndex = uiPrefs.getInt("active_tab_idx", 0)
        switchMainTab(activeTabIndex)

        updateSummaryPreview()
        refreshSystemStatusUi()
        refreshOverlayButtonState()
        refreshQrAccountUi()
        updateAccessGates()
        handleIncomingAuthIntent(intent)
        checkAppUpdate(manual = false)

        val hasSeenWelcome = uiPrefs.getBoolean("has_seen_welcome", false)
        if (!hasSeenWelcome && !QrAuthHelper.isLoggedIn(this)) {
            showWelcomeScreen()
        }
    }

    // =========================================================================
    // TAB 0: DASHBOARD (STITCH SCREEN 2)
    // =========================================================================
    private fun buildDashboardTab(): LinearLayout {
        val tabRoot = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor(colBg))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        // Sticky TopAppBar (56dp)
        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor(colSurfaceCard))
            setPadding(dp(16f), dp(8f), dp(12f), dp(8f))
            elevation = dp(2f).toFloat()
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(58f)
            )
        }

        val logoTile = FrameLayout(this).apply {
            background = makeRoundedBg(colPrimaryFixed, 10f)
            layoutParams = LinearLayout.LayoutParams(dp(36f), dp(36f)).apply {
                rightMargin = dp(10f)
            }
            addView(ImageView(this@MainActivity).apply {
                setImageResource(R.drawable.ic_qr_logo)
                setColorFilter(Color.parseColor(colPrimary))
                layoutParams = FrameLayout.LayoutParams(dp(20f), dp(20f), Gravity.CENTER)
            })
        }
        topBar.addView(logoTile)

        topBar.addView(TextView(this).apply {
            text = "QRBatch Auto Click"
            textSize = 17f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        })

        topBar.addView(makeThemeToggleBtn(marginRightDp = 8f))

        val quickQrBtn = FrameLayout(this).apply {
            background = makeRoundedBg(colSurfaceLow, 12f, colDivider)
            layoutParams = LinearLayout.LayoutParams(dp(42f), dp(42f))
            isClickable = true
            isFocusable = true
            contentDescription = "Quét mã QR đăng nhập Web"
            setOnClickListener { launchQrLoginScanner() }
            addView(ImageView(this@MainActivity).apply {
                setImageResource(R.drawable.ic_qr_scanner)
                setColorFilter(Color.parseColor(colPrimary))
                layoutParams = FrameLayout.LayoutParams(dp(20f), dp(20f), Gravity.CENTER)
            })
        }
        topBar.addView(quickQrBtn)

        tabRoot.addView(topBar)
        tabRoot.addView(makeHairline(colOutline))

        val scroll = ScrollView(this).apply {
            isVerticalScrollBarEnabled = false
            clipToPadding = false
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            // Generous bottom padding so cards scroll cleanly behind Floating CTA + Liquid Glass Dock
            setPadding(dp(16f), dp(14f), dp(16f), dp(164f))
        }

        // Synced Account Strip + Version
        val statusStrip = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(14f) }
        }

        dashSyncPill = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = makeRoundedBg(colSurfaceLow, 99f, colOutline)
            setPadding(dp(10f), dp(5f), dp(12f), dp(5f))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                rightMargin = dp(8f)
            }
            setOnClickListener { switchMainTab(2) }
        }
        dashStatusDot = View(this).apply {
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor(colInkSubtle))
            }
            layoutParams = LinearLayout.LayoutParams(dp(7f), dp(7f)).apply {
                rightMargin = dp(7f)
            }
        }
        dashSyncAccountText = TextView(this).apply {
            text = "Đang chờ đồng bộ..."
            textSize = 11.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInkMuted))
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        dashSyncPill.addView(dashStatusDot)
        dashSyncPill.addView(dashSyncAccountText)

        val versionChip = TextView(this).apply {
            text = "v\${AppUpdater.CURRENT_VERSION_NAME}"
            textSize = 11.5f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(Color.parseColor(colPrimary))
            background = makeRoundedBg(colPrimaryFixed, 99f)
            setPadding(dp(10f), dp(5f), dp(10f), dp(5f))
            setOnClickListener { checkAppUpdate(manual = true) }
        }

        statusStrip.addView(dashSyncPill)
        statusStrip.addView(versionChip)
        content.addView(statusStrip)

        // Joined Check Session Banner (Visible when participating in a shared session via QR)
        joinedSessionBanner = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = makeRoundedBg(colEmeraldBg, 14f, colEmeraldBorder, 1.2f)
            setPadding(dp(14f), dp(12f), dp(12f), dp(12f))
            visibility = View.GONE
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(14f) }
        }
        val joinedTextCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                rightMargin = dp(10f)
            }
        }
        joinedSessionTitleText = TextView(this).apply {
            text = "Đang kiểm chung"
            textSize = 13.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colEmeraldText))
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        joinedSessionSubText = TextView(this).apply {
            text = "Đồng bộ trực tiếp tiến độ & bảng mã"
            textSize = 11.5f
            setTextColor(Color.parseColor(colEmeraldText))
            setPadding(0, dp(2f), 0, 0)
            maxLines = 2
            ellipsize = TextUtils.TruncateAt.END
        }
        joinedTextCol.addView(joinedSessionTitleText)
        joinedTextCol.addView(joinedSessionSubText)
        val leaveSessionBtn = TextView(this).apply {
            text = "Rời phiên"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colError))
            background = makeRoundedBg(colSurfaceCard, 10f, colError, 1f)
            setPadding(dp(11f), dp(7f), dp(11f), dp(7f))
            setOnClickListener { leaveJoinedSessionAndSync() }
        }
        joinedSessionBanner.addView(joinedTextCol)
        joinedSessionBanner.addView(leaveSessionBtn)
        content.addView(joinedSessionBanner)

        // Update Banner (Visible only when newer release exists)
        updateBannerCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg(colPrimaryFixed, 16f, colPrimaryBtn)
            setPadding(dp(16f), dp(14f), dp(16f), dp(14f))
            visibility = View.GONE
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(14f) }
        }
        updateTitleText = TextView(this).apply {
            textSize = 14f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
        }
        updateNotesText = TextView(this).apply {
            textSize = 12f
            setTextColor(Color.parseColor(colInkMuted))
            setPadding(0, dp(4f), 0, dp(10f))
        }
        updateActionBtn = TextView(this).apply {
            text = "Xem & Cập nhật ngay"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            background = makeRoundedBg(colPrimaryBtn, 14f)
            setPadding(dp(14f), dp(11f), dp(14f), dp(11f))
            setOnClickListener {
                val info = pendingUpdate ?: return@setOnClickListener
                showUpdateModal(info)
            }
        }
        updateBannerCard.addView(updateTitleText)
        updateBannerCard.addView(updateNotesText)
        updateBannerCard.addView(updateActionBtn)
        content.addView(updateBannerCard)

        // CARD 0: BÀN PHÍM BẮN MÃ VẠCH 100% CHUẨN (KHÔNG CẦN TRỢ NĂNG)
        val imeCard = makeCardContainer()
        val imeHeader = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(8f) }
        }
        imeHeader.addView(TextView(this).apply {
            text = "Bàn phím bắn mã vạch (100% chuẩn)"
            textSize = 15f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        })
        barcodeImeBadge = TextView(this).apply {
            text = "Chưa bật"
            textSize = 11f
            typeface = Typeface.DEFAULT_BOLD
            setPadding(dp(10f), dp(4f), dp(10f), dp(4f))
        }
        imeHeader.addView(barcodeImeBadge)
        imeCard.addView(imeHeader)

        imeCard.addView(TextView(this).apply {
            text = "Tự dán từng mã sản phẩm + nhấn Enter chuẩn như máy bắn mã vạch. Không cần bật Trợ năng nên Ngân hàng & MoMo hoạt động bình thường."
            textSize = 12f
            setTextColor(Color.parseColor(colInkMuted))
            setPadding(0, 0, 0, dp(10f))
        })

        barcodeImeQueueSummary = TextView(this).apply {
            text = "Đang tải danh sách mã..."
            textSize = 12f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(Color.parseColor(colPrimary))
            background = makeRoundedBg(colSurfaceLow, 10f, colOutline)
            setPadding(dp(11f), dp(8f), dp(11f), dp(8f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(10f) }
        }
        imeCard.addView(barcodeImeQueueSummary)

        val imeBtnRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }
        val enableImeBtn = TextView(this).apply {
            text = "1. Bật bàn phím"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(colInk))
            background = makeRoundedBg(colSurfaceLow, 11f, colOutline)
            setPadding(dp(10f), dp(11f), dp(10f), dp(11f))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            setOnClickListener {
                startActivity(Intent(Settings.ACTION_INPUT_METHOD_SETTINGS))
            }
        }
        val selectImeBtn = TextView(this).apply {
            text = "2. Chọn bàn phím"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            background = makeRoundedBg(colPrimaryBtn, 11f)
            setPadding(dp(10f), dp(11f), dp(10f), dp(11f))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                leftMargin = dp(8f)
            }
            setOnClickListener {
                if (!isBarcodeImeEnabled()) {
                    Toast.makeText(
                        this@MainActivity,
                        "Hãy bấm '1. Bật bàn phím' và bật 'QRBatch Máy bắn mã vạch' trước.",
                        Toast.LENGTH_LONG
                    ).show()
                    startActivity(Intent(Settings.ACTION_INPUT_METHOD_SETTINGS))
                    return@setOnClickListener
                }
                val imm = getSystemService(INPUT_METHOD_SERVICE) as? InputMethodManager
                imm?.showInputMethodPicker()
            }
        }
        imeBtnRow.addView(enableImeBtn)
        imeBtnRow.addView(selectImeBtn)
        imeCard.addView(imeBtnRow)

        val joinSessionQrBtn = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            background = makeRoundedBg(colPrimaryFixed, 11f, colPrimaryBtn, 1f)
            isClickable = true
            isFocusable = true
            setPadding(dp(12f), dp(11f), dp(12f), dp(11f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(10f) }
            setOnClickListener {
                launchQrLoginScanner("Đưa mã QR tham gia phiên kiểm vào khung vuông")
            }
            addView(ImageView(this@MainActivity).apply {
                setImageResource(R.drawable.ic_qr_scanner)
                setColorFilter(Color.parseColor(colPrimary))
                layoutParams = LinearLayout.LayoutParams(dp(18f), dp(18f)).apply {
                    rightMargin = dp(8f)
                }
            })
            addView(TextView(this@MainActivity).apply {
                text = "Quét QR tham gia phiên kiểm"
                textSize = 13f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor(colPrimary))
            })
        }
        imeCard.addView(joinSessionQrBtn)
        content.addView(imeCard)

        // CARD 1: TRẠNG THÁI HỆ THỐNG
        val sysCard = makeCardContainer()
        val sysHeader = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(12f) }
        }
        sysHeader.addView(TextView(this).apply {
            text = "Trạng thái hệ thống"
            textSize = 15f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        })
        systemStatusBadge = TextView(this).apply {
            text = "Sẵn sàng"
            textSize = 11f
            typeface = Typeface.DEFAULT_BOLD
            setPadding(dp(10f), dp(4f), dp(10f), dp(4f))
        }
        sysHeader.addView(systemStatusBadge)
        sysCard.addView(sysHeader)

        // Row 1: Accessibility Service
        accStatusSubtitle = TextView(this).apply {
            textSize = 12f
            setTextColor(Color.parseColor(colInkMuted))
            setPadding(0, dp(2f), 0, 0)
        }
        accSwitch = makeStyledSwitch()
        accSwitch.setOnCheckedChangeListener { _, checked ->
            if (isSwitchSyncing) return@setOnCheckedChangeListener
            if (!checked && isAccessibilityEnabled()) {
                disableAccessibilityForBanking()
            } else {
                startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                refreshSystemStatusUi()
            }
        }
        sysCard.addView(
            makeSystemToggleRow(
                iconRes = R.drawable.ic_accessibility,
                title = "Dịch vụ Trợ năng (Accessibility)",
                subtitleView = accStatusSubtitle,
                toggle = accSwitch
            ) {
                if (isAccessibilityEnabled()) {
                    disableAccessibilityForBanking()
                } else {
                    startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                }
            }
        )

        sysCard.addView(makeDivider(topDp = 10f, bottomDp = 10f))

        // Row 2: Floating Overlay Control
        overlayStatusSubtitle = TextView(this).apply {
            textSize = 12f
            setTextColor(Color.parseColor(colInkMuted))
            setPadding(0, dp(2f), 0, 0)
        }
        overlaySwitch = makeStyledSwitch()
        overlaySwitch.setOnCheckedChangeListener { _, checked ->
            if (isSwitchSyncing) return@setOnCheckedChangeListener
            if (!Settings.canDrawOverlays(this)) {
                startActivity(
                    Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:\$packageName")
                    )
                )
                refreshSystemStatusUi()
            } else if (checked && !FloatingControlService.isOverlayActive) {
                if (!isAccessibilityEnabled()) {
                    refreshSystemStatusUi()
                    promptEnableAccessibilityBeforeOverlay()
                } else {
                    startFloatingOverlayNow()
                }
            } else if (!checked && FloatingControlService.isOverlayActive) {
                stopService(Intent(this, FloatingControlService::class.java))
                overlaySwitch.postDelayed({
                    refreshOverlayButtonState()
                    refreshSystemStatusUi()
                }, 260)
            }
        }
        sysCard.addView(
            makeSystemToggleRow(
                iconRes = R.drawable.ic_layers,
                title = "Bảng điều khiển nổi (Overlay)",
                subtitleView = overlayStatusSubtitle,
                toggle = overlaySwitch
            ) {
                if (!Settings.canDrawOverlays(this)) {
                    startActivity(
                        Intent(
                            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                            Uri.parse("package:\$packageName")
                        )
                    )
                } else {
                    handleBottomCtaClick()
                }
            }
        )

        // Banking / MoMo Safe Mode toggle: auto-disable Accessibility when closing floating HUD
        autoDisableAccCheck = CheckBox(this).apply {
            text = "Tự tắt Trợ năng khi đóng bảng nổi (mở khóa Ngân hàng / MoMo)"
            textSize = 12f
            setTextColor(Color.parseColor(colInkMuted))
            buttonTintList = ColorStateList.valueOf(Color.parseColor(colPrimaryBtn))
            isChecked = AutoClickAccessibilityService.isAutoDisableForBankingEnabled(this@MainActivity)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(10f) }
            setOnCheckedChangeListener { _, checked ->
                AutoClickAccessibilityService.setAutoDisableForBankingEnabled(this@MainActivity, checked)
            }
        }
        sysCard.addView(autoDisableAccCheck)

        // 1-tap Banking / MoMo unlock card (visible whenever Accessibility is ON)
        bankingSafeBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg(colEmeraldBg, 12f, colEmeraldBorder)
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            visibility = View.GONE
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(10f) }
            addView(TextView(this@MainActivity).apply {
                text = "Đang bật Trợ năng · Ngân hàng / MoMo có thể tạm chặn giao dịch"
                textSize = 12f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor(colEmeraldText))
            })
            addView(TextView(this@MainActivity).apply {
                text = "Các app ngân hàng & MoMo chặn giao dịch khi có dịch vụ Trợ năng đang mở. Bấm nút dưới để tắt nhanh trong 1 chạm."
                textSize = 11.5f
                setTextColor(Color.parseColor(colEmeraldText))
                setPadding(0, dp(3f), 0, dp(8f))
            })
            addView(TextView(this@MainActivity).apply {
                text = "Tắt nhanh Trợ năng để dùng Ngân hàng / MoMo"
                textSize = 12.5f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                setTextColor(Color.WHITE)
                background = makeRoundedBg(colEmeraldDot, 10f)
                setPadding(dp(12f), dp(9f), dp(12f), dp(9f))
                setOnClickListener { disableAccessibilityForBanking() }
            })
        }
        sysCard.addView(bankingSafeBox)

        // Compact Xiaomi/Android 13+ helper (only visible when Accessibility not enabled)
        restrictedHelpBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg(colAmberBg, 12f, colAmberBorder)
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            visibility = View.GONE
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(10f) }
            addView(TextView(this@MainActivity).apply {
                text = "Bị chặn quyền Trợ năng trên Android 13+ / Xiaomi?"
                textSize = 12f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor(colAmberText))
            })
            addView(TextView(this@MainActivity).apply {
                text = "Mở Thông tin ứng dụng → bấm (⋮) góc phải → bật “Cho phép cài đặt bị hạn chế”, rồi quay lại bật Trợ năng."
                textSize = 11.5f
                setTextColor(Color.parseColor(colAmberText))
                setPadding(0, dp(3f), 0, dp(8f))
            })
            addView(makeOutlineButton("Mở Thông tin ứng dụng") {
                startActivity(
                    Intent(
                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:\$packageName")
                    )
                )
            })
        }
        sysCard.addView(restrictedHelpBox)
        content.addView(sysCard)

        // CARD 2: CẤU HÌNH ĐỒNG BỘ TỪ WEB
        val configCard = makeCardContainer()

        val cfgHeader = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(12f) }
        }
        cfgHeader.addView(ImageView(this).apply {
            setImageResource(R.drawable.ic_sync)
            setColorFilter(Color.parseColor(colPrimary))
            layoutParams = LinearLayout.LayoutParams(dp(18f), dp(18f)).apply {
                rightMargin = dp(8f)
            }
        })
        cfgHeader.addView(TextView(this).apply {
            text = "Cấu hình đồng bộ từ Web"
            textSize = 15f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        })
        lastSyncTimeLabel = TextView(this).apply {
            text = "--:--:--"
            textSize = 11.5f
            typeface = Typeface.MONOSPACE
            setTextColor(Color.parseColor(colInkSubtle))
        }
        cfgHeader.addView(lastSyncTimeLabel)
        configCard.addView(cfgHeader)

        // 3-Column Metric Tiles (#F2F3FF)
        val metricsRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(14f) }
        }
        metricIntervalValue = makeMetricTileValue("1200 ms", colInk)
        metricTotalValue = makeMetricTileValue("15 lượt", colPrimary)
        metricPointsValue = makeMetricTileValue("1 điểm", colInk)

        metricsRow.addView(makeMetricTile("Chu kỳ chạm", metricIntervalValue, isFirst = true))
        metricsRow.addView(makeMetricTile("Tổng lượt chạm", metricTotalValue, isFirst = false))
        metricsRow.addView(makeMetricTile("Số điểm chạm", metricPointsValue, isFirst = false))
        configCard.addView(metricsRow)

        // Full-width Outlined Sync Now Button (48dp)
        dashSyncNowBtn = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            background = makeRoundedBg(colSurfaceCard, 12f, colOutline, 1.2f)
            isClickable = true
            isFocusable = true
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(48f)
            )
            setOnClickListener {
                triggerFirebaseSync(forceApply = true, showToast = true)
            }
            addView(ImageView(this@MainActivity).apply {
                setImageResource(R.drawable.ic_sync)
                setColorFilter(Color.parseColor(colPrimary))
                layoutParams = LinearLayout.LayoutParams(dp(18f), dp(18f)).apply {
                    rightMargin = dp(8f)
                }
            })
            addView(TextView(this@MainActivity).apply {
                text = "Đồng bộ ngay"
                textSize = 14f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor(colPrimary))
            })
        }
        configCard.addView(dashSyncNowBtn)

        // Expandable Manual Rhythm & Tap Point Tuning (Preserves full manual control cleanly)
        val tuneToggleRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(2f), dp(12f), dp(2f), dp(2f))
            setOnClickListener {
                manualTuningExpanded = !manualTuningExpanded
                manualTuningContainer.visibility = if (manualTuningExpanded) View.VISIBLE else View.GONE
                manualTuningArrow.text = if (manualTuningExpanded) "▴" else "▾"
            }
        }
        tuneToggleRow.addView(TextView(this).apply {
            text = "Tùy chỉnh nhịp chạy & điểm chạm"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInkMuted))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        })
        manualTuningArrow = TextView(this).apply {
            text = "▾"
            textSize = 14f
            setTextColor(Color.parseColor(colInkSubtle))
        }
        tuneToggleRow.addView(manualTuningArrow)
        configCard.addView(tuneToggleRow)

        manualTuningContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            setPadding(0, dp(10f), 0, 0)
        }

        intervalInput = makeNumberInput(AutoClickConfig.current.intervalMs.toString(), large = true)
        totalInput = makeNumberInput(AutoClickConfig.current.totalCycles.toString(), large = true)
        delayInput = makeNumberInput(AutoClickConfig.current.startDelayMs.toString(), large = false)
        offsetInput = makeNumberInput(AutoClickConfig.current.offsetAfterQrMs.toString(), large = false)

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

        manualTuningContainer.addView(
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
                topMargin = dp(10f)
                bottomMargin = dp(10f)
            }
        }
        listOf(500L, 1000L, 1200L, 2000L, 3000L).forEachIndexed { idx, ms ->
            val chip = TextView(this).apply {
                text = if (ms % 1000L == 0L) "\${ms / 1000}s" else "\${ms / 1000.0}s"
                textSize = 12f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                setPadding(dp(4f), dp(8f), dp(4f), dp(8f))
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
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
        manualTuningContainer.addView(presetRow)

        manualTuningContainer.addView(
            makeTwoColRow(
                makeFieldColumn("Trễ khởi động (ms)", delayInput),
                makeFieldColumn("Lệch sau đổi QR (ms)", offsetInput)
            )
        )

        manualTuningContainer.addView(makeDivider(topDp = 12f, bottomDp = 10f))

        val pointRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val pointLeft = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        pointLeft.addView(TextView(this).apply {
            text = "Số điểm chạm: "
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
        })
        pointsCountNumber = TextView(this).apply {
            text = AutoClickConfig.current.points.size.toString()
            textSize = 14f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(Color.parseColor(colPrimary))
        }
        pointLeft.addView(pointsCountNumber)

        val minusPtBtn = makeStepperBtn("−") {
            if (AutoClickConfig.current.points.size > 1) {
                AutoClickConfig.current.points.removeAt(AutoClickConfig.current.points.lastIndex)
                updateSummaryPreview()
            }
        }
        val plusPtBtn = makeStepperBtn("+") {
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
        pointRow.addView(pointLeft)
        pointRow.addView(minusPtBtn)
        pointRow.addView(plusPtBtn)
        manualTuningContainer.addView(pointRow)

        configCard.addView(manualTuningContainer)
        content.addView(configCard)

        scroll.addView(content)
        tabRoot.addView(scroll)
        return tabRoot
    }

    // =========================================================================
    // TAB 1: QUÉT QR & TÀI KHOẢN (STITCH SCREEN 3)
    // =========================================================================
    private fun buildQrAccountTab(): LinearLayout {
        val tabRoot = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor(colBg))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        // Sticky TopAppBar (56dp)
        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor(colSurfaceCard))
            setPadding(dp(16f), dp(8f), dp(12f), dp(8f))
            elevation = dp(2f).toFloat()
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(58f)
            )
        }
        topBar.addView(TextView(this).apply {
            text = "Quét QR & Tài khoản"
            textSize = 17f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        })
        topBar.addView(makeThemeToggleBtn(marginRightDp = 8f))

        val flashQuickBtn = FrameLayout(this).apply {
            background = makeRoundedBg(colSurfaceLow, 12f, colDivider)
            layoutParams = LinearLayout.LayoutParams(dp(42f), dp(42f))
            isClickable = true
            isFocusable = true
            contentDescription = "Mở camera quét QR"
            setOnClickListener { launchQrLoginScanner() }
            addView(ImageView(this@MainActivity).apply {
                setImageResource(R.drawable.ic_flash)
                setColorFilter(Color.parseColor(colPrimary))
                layoutParams = FrameLayout.LayoutParams(dp(20f), dp(20f), Gravity.CENTER)
            })
        }
        topBar.addView(flashQuickBtn)
        tabRoot.addView(topBar)
        tabRoot.addView(makeHairline(colOutline))

        val scroll = ScrollView(this).apply {
            isVerticalScrollBarEnabled = false
            clipToPadding = false
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16f), dp(14f), dp(16f), dp(104f))
        }

        // CARD 1: PHÊ DUYỆT ĐĂNG NHẬP WEB (Dark Viewfinder Preview)
        val qrCard = makeCardContainer()
        val qrHeader = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(12f) }
        }
        qrHeader.addView(TextView(this).apply {
            text = "Quét QR · Phiên kiểm / Web"
            textSize = 15f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        })
        qrHeader.addView(TextView(this).apply {
            text = "Camera sẵn sàng"
            textSize = 11f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colEmeraldText))
            background = makeRoundedBg(colEmeraldBg, 99f)
            setPadding(dp(10f), dp(4f), dp(10f), dp(4f))
        })
        qrCard.addView(qrHeader)

        qrCard.addView(TextView(this).apply {
            text = "Quét mã QR tham gia phiên kiểm của đồng đội để dùng chung danh sách & tiến độ, hoặc quét QR phê duyệt đăng nhập Web."
            textSize = 12f
            setTextColor(Color.parseColor(colInkMuted))
            setPadding(0, 0, 0, dp(10f))
        })

        // Dark Scanner Preview Box (#283044) with Corner Brackets
        val scannerBox = FrameLayout(this).apply {
            background = makeRoundedBg(colScannerDark, 16f)
            isClickable = true
            isFocusable = true
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(192f)
            )
            setOnClickListener { launchQrLoginScanner() }
        }

        val reticleFrame = FrameLayout(this).apply {
            layoutParams = FrameLayout.LayoutParams(dp(132f), dp(132f), Gravity.CENTER).apply {
                bottomMargin = dp(14f)
            }
        }
        addCornerBracket(reticleFrame, Gravity.TOP or Gravity.START, "#6CF8BB")
        addCornerBracket(reticleFrame, Gravity.TOP or Gravity.END, "#6CF8BB")
        addCornerBracket(reticleFrame, Gravity.BOTTOM or Gravity.START, "#6CF8BB")
        addCornerBracket(reticleFrame, Gravity.BOTTOM or Gravity.END, "#6CF8BB")

        reticleFrame.addView(ImageView(this).apply {
            setImageResource(R.drawable.ic_qr_scanner)
            setColorFilter(Color.parseColor("#DBE1FF"))
            alpha = 0.9f
            layoutParams = FrameLayout.LayoutParams(dp(40f), dp(40f), Gravity.CENTER)
        })
        scannerBox.addView(reticleFrame)

        scannerBox.addView(TextView(this).apply {
            text = "Đặt mã QR vào trong khung · Chạm để quét"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#EEF0FF"))
            gravity = Gravity.CENTER
            background = makeRoundedBg("#4D131B2E", 99f)
            setPadding(dp(14f), dp(6f), dp(14f), dp(6f))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                FrameLayout.LayoutParams.WRAP_CONTENT,
                Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
            ).apply { bottomMargin = dp(14f) }
        })
        qrCard.addView(scannerBox)
        content.addView(qrCard)

        // CARD 2: THÔNG TIN TÀI KHOẢN & SYNC CHANNEL ID
        val profileCard = makeCardContainer()
        val profileTop = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        profileAvatarInitial = TextView(this).apply {
            text = "Q"
            textSize = 18f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(colPrimary))
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor(colPrimaryFixed))
            }
            layoutParams = LinearLayout.LayoutParams(dp(46f), dp(46f)).apply {
                rightMargin = dp(12f)
            }
        }

        val profileInfoCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                rightMargin = dp(8f)
            }
        }
        profileAccountName = TextView(this).apply {
            text = "Tài khoản QRBatch"
            textSize = 14.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
        }
        profileProviderSubtitle = TextView(this).apply {
            text = "Đã đăng nhập"
            textSize = 12f
            setTextColor(Color.parseColor(colInkMuted))
            setPadding(0, dp(2f), 0, 0)
        }
        profileInfoCol.addView(profileAccountName)
        profileInfoCol.addView(profileProviderSubtitle)

        profileSyncBadge = TextView(this).apply {
            text = "Đang đồng bộ"
            textSize = 11f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colEmeraldText))
            background = makeRoundedBg(colEmeraldBg, 99f)
            setPadding(dp(10f), dp(4f), dp(10f), dp(4f))
        }

        profileTop.addView(profileAvatarInitial)
        profileTop.addView(profileInfoCol)
        profileTop.addView(profileSyncBadge)
        profileCard.addView(profileTop)

        profileCard.addView(makeDivider(topDp = 14f, bottomDp = 12f))

        // Sync Channel ID Box (#F2F3FF)
        val chBox = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = makeRoundedBg(colSurfaceLow, 12f, colDivider)
            setPadding(dp(12f), dp(10f), dp(10f), dp(10f))
        }
        val chTextCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                rightMargin = dp(8f)
            }
        }
        chTextCol.addView(TextView(this).apply {
            text = "Sync Channel ID"
            textSize = 11f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInkSubtle))
        })
        channelCodePreview = TextView(this).apply {
            text = FirebaseSyncClient.getChannelId(this@MainActivity).ifBlank { "Chưa có mã kênh" }
            textSize = 13f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(Color.parseColor(colInk))
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.MIDDLE
            setPadding(0, dp(2f), 0, 0)
        }
        chTextCol.addView(channelCodePreview)

        val copyChannelBtn = FrameLayout(this).apply {
            background = makeRoundedBg(colSurfaceCard, 10f, colOutline)
            layoutParams = LinearLayout.LayoutParams(dp(38f), dp(38f))
            isClickable = true
            isFocusable = true
            setOnClickListener {
                val ch = FirebaseSyncClient.getChannelId(this@MainActivity)
                if (ch.isNotBlank()) {
                    val cm = getSystemService(CLIPBOARD_SERVICE) as ClipboardManager
                    cm.setPrimaryClip(ClipData.newPlainText("Sync Channel ID", ch))
                    Toast.makeText(this@MainActivity, "Đã sao chép mã kênh đồng bộ.", Toast.LENGTH_SHORT).show()
                }
            }
            addView(ImageView(this@MainActivity).apply {
                setImageResource(R.drawable.ic_copy)
                setColorFilter(Color.parseColor(colPrimary))
                layoutParams = FrameLayout.LayoutParams(dp(17f), dp(17f), Gravity.CENTER)
            })
        }
        chBox.addView(chTextCol)
        chBox.addView(copyChannelBtn)
        profileCard.addView(chBox)

        firebaseStatusText = TextView(this).apply {
            text = "Đang đồng bộ thời gian thực với Firebase..."
            textSize = 12f
            setTextColor(Color.parseColor(colInkMuted))
            setPadding(0, dp(10f), 0, dp(6f))
        }
        profileCard.addView(firebaseStatusText)

        val checkTint = ColorStateList.valueOf(Color.parseColor(colPrimaryBtn))
        autoSyncCheck = CheckBox(this).apply {
            text = "Tự động đồng bộ từ Web (mỗi 4 giây)"
            textSize = 12.5f
            setTextColor(Color.parseColor(colInk))
            buttonTintList = checkTint
            isChecked = FirebaseSyncClient.isAutoSyncEnabled(this@MainActivity)
            setOnCheckedChangeListener { _, checked ->
                FirebaseSyncClient.setAutoSyncEnabled(this@MainActivity, checked)
                if (checked) triggerFirebaseSync(forceApply = false, showToast = false)
            }
        }
        keepPointsCheck = CheckBox(this).apply {
            text = "Giữ nguyên vị trí điểm chạm đã kéo trên máy"
            textSize = 12.5f
            setTextColor(Color.parseColor(colInkMuted))
            buttonTintList = checkTint
            isChecked = FirebaseSyncClient.isKeepLocalPoints(this@MainActivity)
            setOnCheckedChangeListener { _, checked ->
                FirebaseSyncClient.setKeepLocalPoints(this@MainActivity, checked)
            }
        }
        profileCard.addView(autoSyncCheck)
        profileCard.addView(keepPointsCheck)
        content.addView(profileCard)

        // CARD 3: GIAO DIỆN, PHIÊN BẢN APK & HÀNH ĐỘNG
        val apkCard = makeCardContainer()

        val themeSubtitle = TextView(this).apply {
            text = if (isDarkMode) "Đang bật chế độ tối (Dark Mode)" else "Đang dùng chế độ sáng (Light Mode)"
            textSize = 12f
            setTextColor(Color.parseColor(colInkMuted))
            setPadding(0, dp(2f), 0, 0)
        }
        val darkModeSwitch = makeStyledSwitch().apply {
            isChecked = isDarkMode
            setOnCheckedChangeListener { _, checked ->
                if (checked != isDarkMode) {
                    toggleThemeMode()
                }
            }
        }
        apkCard.addView(
            makeSystemToggleRow(
                iconRes = if (isDarkMode) R.drawable.ic_moon else R.drawable.ic_sun,
                title = "Chế độ tối (Dark Mode)",
                subtitleView = themeSubtitle,
                toggle = darkModeSwitch
            ) {
                toggleThemeMode()
            }
        )
        apkCard.addView(makeDivider(topDp = 12f, bottomDp = 12f))

        val apkRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(12f) }
        }
        apkRow.addView(TextView(this).apply {
            text = "Phiên bản APK: v\${AppUpdater.CURRENT_VERSION_NAME}"
            textSize = 14f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        })
        apkVersionStatusPill = TextView(this).apply {
            text = "Mới nhất"
            textSize = 11f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colEmeraldText))
            background = makeRoundedBg(colEmeraldBg, 99f)
            setPadding(dp(10f), dp(4f), dp(10f), dp(4f))
        }
        apkRow.addView(apkVersionStatusPill)
        apkCard.addView(apkRow)

        val checkUpdateBtn = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            background = makeRoundedBg(colPrimaryBtn, 12f)
            isClickable = true
            isFocusable = true
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(48f)
            ).apply { bottomMargin = dp(10f) }
            setOnClickListener { checkAppUpdate(manual = true) }
            addView(ImageView(this@MainActivity).apply {
                setImageResource(R.drawable.ic_update)
                setColorFilter(Color.WHITE)
                layoutParams = LinearLayout.LayoutParams(dp(18f), dp(18f)).apply {
                    rightMargin = dp(8f)
                }
            })
            addView(TextView(this@MainActivity).apply {
                text = "Kiểm tra cập nhật APK"
                textSize = 14f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.WHITE)
            })
        }
        apkCard.addView(checkUpdateBtn)

        val switchGoogleBtn = makeGoogleSignInButton("Đổi sang tài khoản Google") {
            launchGoogleSignIn()
        }.apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(48f)
            ).apply { bottomMargin = dp(10f) }
        }
        apkCard.addView(switchGoogleBtn)

        val logoutBtn = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            background = makeRoundedBg(colSurfaceCard, 12f, colError, 1.2f)
            isClickable = true
            isFocusable = true
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(48f)
            )
            setOnClickListener {
                if (FloatingControlService.isOverlayActive) {
                    stopService(Intent(this@MainActivity, FloatingControlService::class.java))
                }
                QrAuthHelper.clearAccount(this@MainActivity)
                channelInput.setText("")
                refreshQrAccountUi()
                updateAccessGates()
                Toast.makeText(this@MainActivity, "Đã đăng xuất tài khoản.", Toast.LENGTH_SHORT).show()
            }
            addView(ImageView(this@MainActivity).apply {
                setImageResource(R.drawable.ic_logout)
                setColorFilter(Color.parseColor(colError))
                layoutParams = LinearLayout.LayoutParams(dp(18f), dp(18f)).apply {
                    rightMargin = dp(8f)
                }
            })
            addView(TextView(this@MainActivity).apply {
                text = "Đăng xuất"
                textSize = 14f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor(colError))
            })
        }
        apkCard.addView(logoutBtn)
        content.addView(apkCard)

        // CARD 4: EXPANDABLE ADVANCED / OFFLINE JSON FALLBACK
        val advCard = makeCardContainer()
        val advHeader = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setOnClickListener {
                advancedExpanded = !advancedExpanded
                advancedSectionBody.visibility = if (advancedExpanded) View.VISIBLE else View.GONE
                advancedSectionArrow.text = if (advancedExpanded) "▴" else "▾"
            }
        }
        advHeader.addView(TextView(this).apply {
            text = "Nhập JSON ngoại tuyến & Mã kênh thủ công"
            textSize = 13.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInkMuted))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        })
        advancedSectionArrow = TextView(this).apply {
            text = "▾"
            textSize = 14f
            setTextColor(Color.parseColor(colInkSubtle))
        }
        advHeader.addView(advancedSectionArrow)
        advCard.addView(advHeader)

        advancedSectionBody = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = View.GONE
            setPadding(0, dp(12f), 0, 0)
        }

        advancedSectionBody.addView(TextView(this).apply {
            text = "Mã kênh đồng bộ (chỉnh sửa thủ công)"
            textSize = 11.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInkMuted))
            setPadding(0, 0, 0, dp(5f))
        })
        channelInput = EditText(this).apply {
            setText(FirebaseSyncClient.getChannelId(this@MainActivity))
            hint = "qrb_xxxxxxxxxxxxxxxxxxxx"
            textSize = 13f
            typeface = Typeface.MONOSPACE
            isSingleLine = true
            setTextColor(Color.parseColor(colInk))
            setHintTextColor(Color.parseColor(colInkSubtle))
            background = makeRoundedBg(colSurfaceLow, 12f, colOutline)
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
                override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
                override fun afterTextChanged(s: Editable?) {
                    val v = s?.toString().orEmpty()
                    FirebaseSyncClient.saveChannelId(this@MainActivity, v)
                    channelCodePreview.text = v.ifBlank { "Chưa có mã kênh" }
                }
            })
        }
        advancedSectionBody.addView(channelInput)

        advancedSectionBody.addView(TextView(this).apply {
            text = "Chuỗi JSON dự phòng từ Web"
            textSize = 11.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInkMuted))
            setPadding(0, dp(12f), 0, dp(5f))
        })
        jsonPayloadInput = EditText(this).apply {
            hint = "{\\"i\\":1200,\\"n\\":15,...}"
            minLines = 3
            maxLines = 4
            gravity = Gravity.TOP or Gravity.START
            textSize = 12f
            typeface = Typeface.MONOSPACE
            setTextColor(Color.parseColor(colInk))
            setHintTextColor(Color.parseColor(colInkSubtle))
            background = makeRoundedBg(colSurfaceLow, 12f, colOutline)
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
        }
        advancedSectionBody.addView(jsonPayloadInput)

        val jsonBtns = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(10f) }
        }
        val pasteBtn = makeOutlineButton("Dán bộ nhớ tạm") {
            val cm = getSystemService(CLIPBOARD_SERVICE) as ClipboardManager
            val clipText = cm.primaryClip?.getItemAt(0)?.coerceToText(this)?.toString().orEmpty()
            if (clipText.isBlank()) {
                Toast.makeText(this, "Bộ nhớ tạm đang trống.", Toast.LENGTH_SHORT).show()
            } else {
                jsonPayloadInput.setText(clipText)
                Toast.makeText(this, "Đã dán JSON. Bấm Áp dụng để nạp.", Toast.LENGTH_SHORT).show()
            }
        }.apply {
            layoutParams = LinearLayout.LayoutParams(0, dp(42f), 1.1f)
        }
        val applyJsonBtn = TextView(this).apply {
            text = "Áp dụng"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            background = makeRoundedBg(colInverseBtnBg, 12f)
            layoutParams = LinearLayout.LayoutParams(0, dp(42f), 0.9f).apply {
                leftMargin = dp(10f)
            }
            setOnClickListener {
                val raw = jsonPayloadInput.text.toString().trim()
                if (raw.isEmpty()) {
                    Toast.makeText(this@MainActivity, "Hãy dán chuỗi JSON trước.", Toast.LENGTH_SHORT).show()
                } else if (AutoClickConfig.applyFromJson(raw, keepPointsCheck.isChecked)) {
                    applyConfigToInputs()
                    Toast.makeText(
                        this@MainActivity,
                        "Đã nạp \${AutoClickConfig.current.totalCycles} lượt · \${AutoClickConfig.current.intervalMs}ms!",
                        Toast.LENGTH_SHORT
                    ).show()
                } else {
                    Toast.makeText(this@MainActivity, "Lỗi định dạng JSON QRBatch.", Toast.LENGTH_SHORT).show()
                }
            }
        }
        jsonBtns.addView(pasteBtn)
        jsonBtns.addView(applyJsonBtn)
        advancedSectionBody.addView(jsonBtns)

        advCard.addView(advancedSectionBody)
        content.addView(advCard)

        scroll.addView(content)
        tabRoot.addView(scroll)
        return tabRoot
    }

    // =========================================================================
    // TAB 1: CHECK SESSIONS (ĐANG KIỂM / ĐÃ KẾT THÚC / THÀNH VIÊN / TẠO PHIÊN)
    // =========================================================================
    private fun buildSessionsTab(): LinearLayout {
        val tabRoot = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor(colBg))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        val scroll = ScrollView(this).apply {
            isFillViewport = true
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16f), dp(16f), dp(16f), dp(112f))
        }

        // Header Card
        val headerCard = makeCardContainer()
        val headerTop = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }
        val titleCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        titleCol.addView(TextView(this).apply {
            text = "Phiên kiểm hàng"
            textSize = 19f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
        })
        sessionsSummaryBadge = TextView(this).apply {
            text = "Đang tải danh sách phiên kiểm..."
            textSize = 12f
            setTextColor(Color.parseColor(colInkMuted))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(2f) }
        }
        titleCol.addView(sessionsSummaryBadge)
        headerTop.addView(titleCol)

        val refreshBtn = TextView(this).apply {
            text = "Làm mới"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colPrimary))
            background = makeRoundedBg(colSurfaceLow, 10f, colOutline)
            setPadding(dp(11f), dp(7f), dp(11f), dp(7f))
            isClickable = true
            isFocusable = true
            setOnClickListener { refreshCheckSessions(showLoadingState = true) }
        }
        headerTop.addView(refreshBtn)
        headerCard.addView(headerTop)

        // Action Buttons Row: Create Session + Scan QR Join
        val actionsRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(12f) }
        }
        sessionsCreateBtn = TextView(this).apply {
            text = "+ Tạo phiên kiểm"
            textSize = 13.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
            background = makeRoundedBg(colPrimaryBtn, 12f)
            setPadding(dp(12f), dp(11f), dp(12f), dp(11f))
            isClickable = true
            isFocusable = true
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                rightMargin = dp(8f)
            }
            setOnClickListener { showCreateCheckSessionDialog() }
        }
        val scanJoinBtn = TextView(this).apply {
            text = "Quét QR tham gia"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
            gravity = Gravity.CENTER
            background = makeRoundedBg(colSurfaceLow, 12f, colOutline)
            setPadding(dp(12f), dp(11f), dp(12f), dp(11f))
            isClickable = true
            isFocusable = true
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            setOnClickListener { launchQrLoginScanner("Quét mã QR để tham gia phiên kiểm") }
        }
        actionsRow.addView(sessionsCreateBtn)
        actionsRow.addView(scanJoinBtn)
        headerCard.addView(actionsRow)

        content.addView(headerCard)

        // Filter Pills Row (Tất cả / Đang kiểm / Đã kết thúc)
        val filterRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(12f) }
        }
        sessionsFilterAllBtn = buildSessionFilterChip("Tất cả", "all")
        sessionsFilterActiveBtn = buildSessionFilterChip("Đang kiểm", "active")
        sessionsFilterEndedBtn = buildSessionFilterChip("Đã kết thúc", "completed")
        filterRow.addView(sessionsFilterAllBtn)
        filterRow.addView(sessionsFilterActiveBtn)
        filterRow.addView(sessionsFilterEndedBtn)
        content.addView(filterRow)

        sessionsListContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }
        content.addView(sessionsListContainer)

        updateSessionFilterButtons()
        renderCheckSessionsList()

        scroll.addView(content)
        tabRoot.addView(scroll)
        return tabRoot
    }

    private fun buildSessionFilterChip(label: String, mode: String): TextView {
        return TextView(this).apply {
            text = label
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(dp(10f), dp(8f), dp(10f), dp(8f))
            isClickable = true
            isFocusable = true
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                if (mode != "completed") rightMargin = dp(6f)
            }
            setOnClickListener {
                sessionsFilterMode = mode
                updateSessionFilterButtons()
                renderCheckSessionsList()
            }
        }
    }

    private fun updateSessionFilterButtons() {
        val activeCount = cachedCheckSessions.count { it.status == "active" }
        val endedCount = cachedCheckSessions.count { it.status == "completed" }
        sessionsFilterAllBtn.text = "Tất cả (\${cachedCheckSessions.size})"
        sessionsFilterActiveBtn.text = "Đang kiểm (\$activeCount)"
        sessionsFilterEndedBtn.text = "Kết thúc (\$endedCount)"

        val pairs = listOf(
            Pair("all", sessionsFilterAllBtn),
            Pair("active", sessionsFilterActiveBtn),
            Pair("completed", sessionsFilterEndedBtn)
        )
        for ((mode, btn) in pairs) {
            val selected = sessionsFilterMode == mode
            if (selected) {
                btn.background = makeRoundedBg(colPrimaryBtn, 10f)
                btn.setTextColor(Color.WHITE)
            } else {
                btn.background = makeRoundedBg(colSurfaceCard, 10f, colOutline)
                btn.setTextColor(Color.parseColor(colInkMuted))
            }
        }
    }

    private fun refreshCheckSessions(showLoadingState: Boolean = false) {
        if (!QrAuthHelper.isLoggedIn(this)) {
            cachedCheckSessions = emptyList()
            isLoadingSessions = false
            sessionsSummaryBadge.text = "Đăng nhập để xem và tạo phiên kiểm."
            updateSessionFilterButtons()
            renderCheckSessionsList()
            return
        }
        if (showLoadingState) {
            isLoadingSessions = true
            sessionsSummaryBadge.text = "Đang tải phiên kiểm..."
            renderCheckSessionsList()
        }
        FirebaseSyncClient.fetchCheckSessions(this) { list, err ->
            isLoadingSessions = false
            if (err != null) {
                sessionsSummaryBadge.text = err
            } else {
                cachedCheckSessions = list
                val activeCnt = list.count { it.status == "active" }
                val endedCnt = list.count { it.status == "completed" }
                sessionsSummaryBadge.text = "\$activeCnt đang kiểm · \$endedCnt đã kết thúc"
            }
            updateSessionFilterButtons()
            renderCheckSessionsList()
        }
    }

    private fun formatIsoDateShort(iso: String): String {
        if (iso.length < 16) return ""
        val month = iso.substring(5, 7)
        val day = iso.substring(8, 10)
        val hhmm = iso.substring(11, 16)
        return "\$day/\$month \$hhmm"
    }

    private fun renderCheckSessionsList() {
        sessionsListContainer.removeAllViews()
        val isJoinedMember = QrAuthHelper.isInJoinedSession(this)
        if (::sessionsCreateBtn.isInitialized) {
            sessionsCreateBtn.visibility = if (isJoinedMember) View.GONE else View.VISIBLE
        }

        if (isLoadingSessions && cachedCheckSessions.isEmpty()) {
            val loadingCard = makeCardContainer()
            loadingCard.addView(TextView(this).apply {
                text = "Đang tải danh sách phiên kiểm từ đám mây..."
                textSize = 13f
                setTextColor(Color.parseColor(colInkMuted))
                gravity = Gravity.CENTER
                setPadding(dp(8f), dp(14f), dp(8f), dp(14f))
            })
            sessionsListContainer.addView(loadingCard)
            return
        }

        val filtered = when (sessionsFilterMode) {
            "active" -> cachedCheckSessions.filter { it.status == "active" }
            "completed" -> cachedCheckSessions.filter { it.status == "completed" }
            else -> cachedCheckSessions
        }

        if (filtered.isEmpty()) {
            val emptyCard = makeCardContainer()
            emptyCard.addView(TextView(this).apply {
                text = when (sessionsFilterMode) {
                    "active" -> "Chưa có phiên nào đang kiểm"
                    "completed" -> "Chưa có phiên nào kết thúc"
                    else -> "Chưa có phiên kiểm nào"
                }
                textSize = 14.5f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor(colInk))
                gravity = Gravity.CENTER
            })
            emptyCard.addView(TextView(this).apply {
                text = if (isJoinedMember) {
                    "Bạn chỉ nhìn thấy phiên kiểm mà người mở đã mời bạn tham gia."
                } else {
                    "Chỉ người mở và thành viên được thêm mới nhìn thấy phiên kiểm. Nhấn '+ Tạo phiên kiểm' để mở phiên mới."
                }
                textSize = 12.5f
                setTextColor(Color.parseColor(colInkMuted))
                gravity = Gravity.CENTER
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { topMargin = dp(4f) }
            })
            sessionsListContainer.addView(emptyCard)
            return
        }

        for (session in filtered) {
            val isActive = session.status == "active"
            val canManageSession = !isJoinedMember
            val card = makeCardContainer().apply {
                if (isActive) {
                    background = makeRoundedBg(colSurfaceCard, 16f, colPrimary, 1.4f)
                }
            }

            // Title + Status Badge Row
            val topRow = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                )
            }
            topRow.addView(TextView(this).apply {
                text = session.name
                textSize = 15.5f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor(colInk))
                layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                    rightMargin = dp(8f)
                }
            })
            topRow.addView(TextView(this).apply {
                text = if (isActive) "Đang kiểm" else "Đã kết thúc"
                textSize = 11f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor(if (isActive) colEmeraldText else colInkMuted))
                background = makeRoundedBg(
                    if (isActive) colEmeraldBg else colSurfaceLow,
                    8f,
                    if (isActive) colEmeraldBorder else colOutline
                )
                setPadding(dp(8f), dp(4f), dp(8f), dp(4f))
            })
            card.addView(topRow)

            // Optional Description
            if (session.description.isNotBlank()) {
                card.addView(TextView(this).apply {
                    text = session.description
                    textSize = 13f
                    setTextColor(Color.parseColor(colInkMuted))
                    layoutParams = LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.MATCH_PARENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT
                    ).apply { topMargin = dp(5f) }
                })
            }

            // Metadata line
            val createdShort = formatIsoDateShort(session.createdAtIso)
            val endedShort = formatIsoDateShort(session.endedAtIso)
            val srcName = when (session.createdBySource) {
                "android" -> "Android"
                "ios" -> "iOS"
                else -> "Web"
            }
            val metaParts = mutableListOf<String>()
            metaParts.add(if (canManageSession) "Bạn là người mở (\$srcName)" else "Người mở: \${session.createdByLabel} (\$srcName)")
            if (createdShort.isNotEmpty()) metaParts.add(createdShort)
            if (!isActive && endedShort.isNotEmpty()) metaParts.add("Kết thúc: \$endedShort")
            if (session.totalSteps > 0) metaParts.add("Tiến độ: \${session.completedSteps}/\${session.totalSteps}")

            card.addView(TextView(this).apply {
                text = metaParts.joinToString(" · ")
                textSize = 11.5f
                setTextColor(Color.parseColor(colInkSubtle))
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { topMargin = dp(6f) }
            })

            // Members Section
            card.addView(TextView(this).apply {
                text = "Thành viên trong phiên (\${session.members.size}):"
                textSize = 12f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor(colInkMuted))
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply { topMargin = dp(10f); bottomMargin = dp(6f) }
            })

            // Render member chips in clean rows of 2-3
            var currentChipRow: LinearLayout? = null
            var rowCharLen = 0
            for (member in session.members) {
                if (currentChipRow == null || rowCharLen + member.length > 28) {
                    currentChipRow = LinearLayout(this).apply {
                        orientation = LinearLayout.HORIZONTAL
                        layoutParams = LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT,
                            LinearLayout.LayoutParams.WRAP_CONTENT
                        ).apply { bottomMargin = dp(5f) }
                    }
                    card.addView(currentChipRow)
                    rowCharLen = 0
                }
                val chip = TextView(this).apply {
                    text = "• \$member"
                    textSize = 11.5f
                    typeface = Typeface.DEFAULT_BOLD
                    setTextColor(Color.parseColor(colInk))
                    background = makeRoundedBg(colSurfaceLow, 8f, colOutline)
                    setPadding(dp(9f), dp(4f), dp(9f), dp(4f))
                    layoutParams = LinearLayout.LayoutParams(
                        LinearLayout.LayoutParams.WRAP_CONTENT,
                        LinearLayout.LayoutParams.WRAP_CONTENT
                    ).apply { rightMargin = dp(6f) }
                }
                currentChipRow.addView(chip)
                rowCharLen += member.length + 4
            }

            // Active Session Actions: ONLY Opener can invite via QR or end session
            if (isActive) {
                if (canManageSession) {
                    val btnRow = LinearLayout(this).apply {
                        orientation = LinearLayout.HORIZONTAL
                        layoutParams = LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT,
                            LinearLayout.LayoutParams.WRAP_CONTENT
                        ).apply { topMargin = dp(8f) }
                    }
                    val qrInviteBtn = TextView(this).apply {
                        text = "QR mời kiểm"
                        textSize = 12.5f
                        typeface = Typeface.DEFAULT_BOLD
                        setTextColor(Color.parseColor(colPrimary))
                        gravity = Gravity.CENTER
                        background = makeRoundedBg(colSurfaceLow, 10f, colOutline)
                        setPadding(dp(10f), dp(9f), dp(10f), dp(9f))
                        isClickable = true
                        isFocusable = true
                        layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                            rightMargin = dp(8f)
                        }
                        setOnClickListener { showSessionInviteQrDialog(session) }
                    }
                    val endBtn = TextView(this).apply {
                        text = "Kết thúc phiên"
                        textSize = 12.5f
                        typeface = Typeface.DEFAULT_BOLD
                        setTextColor(Color.parseColor(colEmeraldText))
                        gravity = Gravity.CENTER
                        background = makeRoundedBg(colEmeraldBg, 10f, colEmeraldBorder)
                        setPadding(dp(10f), dp(9f), dp(10f), dp(9f))
                        isClickable = true
                        isFocusable = true
                        layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
                        setOnClickListener { confirmEndCheckSession(session) }
                    }
                    btnRow.addView(qrInviteBtn)
                    btnRow.addView(endBtn)
                    card.addView(btnRow)
                } else {
                    card.addView(TextView(this).apply {
                        text = "Thành viên được thêm · Chỉ người mở mới có thể kết thúc phiên này."
                        textSize = 11.5f
                        setTextColor(Color.parseColor(colInkMuted))
                        layoutParams = LinearLayout.LayoutParams(
                            LinearLayout.LayoutParams.MATCH_PARENT,
                            LinearLayout.LayoutParams.WRAP_CONTENT
                        ).apply { topMargin = dp(8f) }
                    })
                }
            }

            sessionsListContainer.addView(card)
        }
    }

    private fun showCreateCheckSessionDialog() {
        if (!QrAuthHelper.isLoggedIn(this)) {
            Toast.makeText(this, "Vui lòng đăng nhập tài khoản trước khi tạo phiên kiểm.", Toast.LENGTH_SHORT).show()
            return
        }
        if (QrAuthHelper.isInJoinedSession(this)) {
            Toast.makeText(this, "Hãy rời phiên chung trước khi tạo phiên kiểm riêng của bạn.", Toast.LENGTH_SHORT).show()
            return
        }
        val box = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20f), dp(14f), dp(20f), dp(6f))
        }
        val nameLabel = TextView(this).apply {
            text = "Tên phiên kiểm *"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
        }
        val nameInput = EditText(this).apply {
            hint = "VD: Kiểm kho sáng - Kệ A"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            setSingleLine(true)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(4f); bottomMargin = dp(12f) }
        }
        val descLabel = TextView(this).apply {
            text = "Mô tả (không bắt buộc)"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
        }
        val descInput = EditText(this).apply {
            hint = "Ghi chú ca kiểm, khu vực, lô hàng..."
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_FLAG_MULTI_LINE or InputType.TYPE_TEXT_FLAG_CAP_SENTENCES
            minLines = 2
            maxLines = 4
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(4f); bottomMargin = dp(12f) }
        }
        val emailsLabel = TextView(this).apply {
            text = "Email thành viên được xem (tùy chọn)"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
        }
        val emailsInput = EditText(this).apply {
            hint = "email1@gmail.com, email2@gmail.com"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
            setSingleLine(true)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(4f) }
        }
        box.addView(nameLabel)
        box.addView(nameInput)
        box.addView(descLabel)
        box.addView(descInput)
        box.addView(emailsLabel)
        box.addView(emailsInput)

        AlertDialog.Builder(this)
            .setTitle("Tạo phiên kiểm mới")
            .setView(box)
            .setNegativeButton("Hủy", null)
            .setPositiveButton("Tạo phiên") { _, _ ->
                val cleanName = nameInput.text.toString().trim()
                val cleanDesc = descInput.text.toString().trim()
                val rawEmails = emailsInput.text.toString().trim()
                if (cleanName.isEmpty()) {
                    Toast.makeText(this, "Vui lòng nhập tên phiên kiểm.", Toast.LENGTH_SHORT).show()
                    return@setPositiveButton
                }
                val queueSize = BarcodeQueueStore.loadExpandedQueue(this).size
                Toast.makeText(this, "Đang tạo phiên kiểm...", Toast.LENGTH_SHORT).show()
                FirebaseSyncClient.createCheckSession(
                    context = this,
                    name = cleanName,
                    description = cleanDesc,
                    totalSteps = queueSize,
                    allowedEmailsRaw = rawEmails
                ) { ok, msg ->
                    Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()
                    if (ok) {
                        sessionsFilterMode = "active"
                        refreshCheckSessions(showLoadingState = false)
                    }
                }
            }
            .show()
    }

    private fun showSessionInviteQrDialog(session: FirebaseSyncClient.CheckSessionItem) {
        if (QrAuthHelper.isInJoinedSession(this)) return
        val ch = FirebaseSyncClient.getChannelId(this).trim()
        if (!QrAuthHelper.isValidChannelId(ch)) return
        val owner = QrAuthHelper.getAccountLabel(this).trim().ifBlank { session.createdByLabel }
        val joinUri = Uri.Builder()
            .scheme("qrbatch")
            .authority("join")
            .appendQueryParameter("c", ch)
            .appendQueryParameter("sid", session.id)
            .appendQueryParameter("s", session.name.take(60))
            .appendQueryParameter("o", owner.take(60))
            .build()
            .toString()

        val qrBmp = QrAuthHelper.generateQrBitmap(joinUri, dp(220f))
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(20f), dp(16f), dp(20f), dp(10f))
        }
        if (qrBmp != null) {
            val qrView = ImageView(this).apply {
                setImageBitmap(qrBmp)
                setBackgroundColor(Color.WHITE)
                setPadding(dp(10f), dp(10f), dp(10f), dp(10f))
                layoutParams = LinearLayout.LayoutParams(dp(220f), dp(220f))
            }
            container.addView(qrView)
        }
        container.addView(TextView(this).apply {
            text = "Thành viên quét mã QR này sẽ chỉ thấy đúng phiên '\${session.name}' và không thể kết thúc phiên thay bạn."
            textSize = 12.5f
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(colInkMuted))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(12f) }
        })

        AlertDialog.Builder(this)
            .setTitle("QR mời tham gia phiên")
            .setView(container)
            .setPositiveButton("Đóng", null)
            .show()
    }

    private fun confirmEndCheckSession(session: FirebaseSyncClient.CheckSessionItem) {
        if (QrAuthHelper.isInJoinedSession(this)) {
            Toast.makeText(this, "Chỉ người mở phiên mới có thể kết thúc phiên này.", Toast.LENGTH_SHORT).show()
            return
        }
        AlertDialog.Builder(this)
            .setTitle("Kết thúc phiên kiểm?")
            .setMessage("Chuyển phiên '\${session.name}' sang trạng thái Đã kết thúc?")
            .setNegativeButton("Hủy", null)
            .setPositiveButton("Kết thúc") { _, _ ->
                val queueSize = BarcodeQueueStore.loadExpandedQueue(this).size
                val cursorNow = BarcodeQueueStore.getCursor(this)
                val finalDone = maxOf(session.completedSteps, cursorNow)
                val finalTotal = maxOf(session.totalSteps, queueSize)
                FirebaseSyncClient.endCheckSession(this, session.id, finalDone, finalTotal) { ok, msg ->
                    Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()
                    if (ok) {
                        refreshCheckSessions(showLoadingState = false)
                    }
                }
            }
            .show()
    }

    // =========================================================================
    // FLOATING LAUNCH CTA & LIQUID GLASS FLOATING BOTTOM NAVIGATION DOCK
    // =========================================================================
    private fun buildFloatingLaunchCta(): LinearLayout {
        val btn = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            elevation = dp(8f).toFloat()
            isClickable = true
            isFocusable = true
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                dp(50f),
                Gravity.BOTTOM
            ).apply {
                leftMargin = dp(16f)
                rightMargin = dp(16f)
                bottomMargin = dp(90f)
            }
            setOnClickListener { handleBottomCtaClick() }
        }

        floatingLaunchIcon = ImageView(this).apply {
            setImageResource(R.drawable.ic_layers)
            setColorFilter(Color.WHITE)
            layoutParams = LinearLayout.LayoutParams(dp(19f), dp(19f)).apply {
                rightMargin = dp(8f)
            }
        }
        floatingLaunchLabel = TextView(this).apply {
            text = "Bật bảng điều khiển nổi"
            textSize = 14.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.WHITE)
        }
        btn.addView(floatingLaunchIcon)
        btn.addView(floatingLaunchLabel)
        return btn
    }

    private fun buildLiquidGlassFloatingDock(): LinearLayout {
        val dock = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = makeLiquidGlassCapsuleBg()
            setPadding(dp(7f), dp(7f), dp(7f), dp(7f))
            elevation = dp(16f).toFloat()
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.WRAP_CONTENT,
                dp(60f),
                Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
            ).apply {
                bottomMargin = dp(16f)
            }
        }

        dockTabDashboardIcon = ImageView(this).apply {
            setImageResource(R.drawable.ic_dashboard)
            layoutParams = LinearLayout.LayoutParams(dp(18f), dp(18f)).apply {
                rightMargin = dp(5f)
            }
        }
        dockTabDashboardText = TextView(this).apply {
            text = "Điều khiển"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
        }
        dockTabDashboard = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            isClickable = true
            isFocusable = true
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.MATCH_PARENT
            ).apply { rightMargin = dp(3f) }
            addView(dockTabDashboardIcon)
            addView(dockTabDashboardText)
            setOnClickListener { switchMainTab(0) }
        }

        dockTabSessionsIcon = ImageView(this).apply {
            setImageResource(R.drawable.ic_sessions)
            layoutParams = LinearLayout.LayoutParams(dp(18f), dp(18f)).apply {
                rightMargin = dp(5f)
            }
        }
        dockTabSessionsText = TextView(this).apply {
            text = "Phiên kiểm"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
        }
        dockTabSessions = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            isClickable = true
            isFocusable = true
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.MATCH_PARENT
            ).apply { rightMargin = dp(3f) }
            addView(dockTabSessionsIcon)
            addView(dockTabSessionsText)
            setOnClickListener { switchMainTab(1) }
        }

        dockTabQrIcon = ImageView(this).apply {
            setImageResource(R.drawable.ic_qr_scanner)
            layoutParams = LinearLayout.LayoutParams(dp(18f), dp(18f)).apply {
                rightMargin = dp(5f)
            }
        }
        dockTabQrText = TextView(this).apply {
            text = "Quét QR"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
        }
        dockTabQr = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            isClickable = true
            isFocusable = true
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.MATCH_PARENT
            )
            addView(dockTabQrIcon)
            addView(dockTabQrText)
            setOnClickListener { switchMainTab(2) }
        }

        dock.addView(dockTabDashboard)
        dock.addView(dockTabSessions)
        dock.addView(dockTabQr)
        return dock
    }

    private fun makeLiquidGlassCapsuleBg(): Drawable {
        val radius = dp(999f).toFloat()
        val baseGlass = GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            intArrayOf(
                Color.parseColor("#D616213B"),
                Color.parseColor("#C4131B2E")
            )
        ).apply {
            cornerRadius = radius
            setStroke(dp(1.2f).coerceAtLeast(1), Color.parseColor("#4DFFFFFF"))
        }

        val specularSheen = GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            intArrayOf(
                Color.parseColor("#2BFFFFFF"),
                Color.parseColor("#08FFFFFF"),
                Color.parseColor("#00FFFFFF")
            )
        ).apply {
            cornerRadius = radius
        }

        val layer = LayerDrawable(arrayOf(baseGlass, specularSheen))
        val inset = dp(1f).coerceAtLeast(1)
        layer.setLayerInset(1, inset, inset, inset, dp(24f))
        return layer
    }

    private fun makeLiquidGlassActivePill(): Drawable {
        val radius = dp(999f).toFloat()
        val fill = GradientDrawable(
            GradientDrawable.Orientation.TOP_BOTTOM,
            intArrayOf(
                Color.parseColor("#42FFFFFF"),
                Color.parseColor("#26FFFFFF")
            )
        ).apply {
            cornerRadius = radius
            setStroke(dp(1f).coerceAtLeast(1), Color.parseColor("#59FFFFFF"))
        }
        return fill
    }

    private fun switchMainTab(tabIndex: Int) {
        activeTabIndex = tabIndex.coerceIn(0, 2)
        getSharedPreferences("qrbatch_ui_prefs", MODE_PRIVATE)
            .edit()
            .putInt("active_tab_idx", activeTabIndex)
            .apply()

        val isDashboard = activeTabIndex == 0
        val isSessions = activeTabIndex == 1
        val isQr = activeTabIndex == 2

        dashboardTabContainer.visibility = if (isDashboard) View.VISIBLE else View.GONE
        sessionsTabContainer.visibility = if (isSessions) View.VISIBLE else View.GONE
        qrAccountTabContainer.visibility = if (isQr) View.VISIBLE else View.GONE
        floatingLaunchBtn.visibility = if (isDashboard) View.VISIBLE else View.GONE

        val inactiveTint = Color.parseColor("#B8DBE1FF")
        val tabs = listOf(
            Triple(isDashboard, dockTabDashboard, Pair(dockTabDashboardIcon, dockTabDashboardText)),
            Triple(isSessions, dockTabSessions, Pair(dockTabSessionsIcon, dockTabSessionsText)),
            Triple(isQr, dockTabQr, Pair(dockTabQrIcon, dockTabQrText))
        )
        for ((active, container, iconText) in tabs) {
            if (active) {
                container.background = makeLiquidGlassActivePill()
                iconText.first.setColorFilter(Color.WHITE)
                iconText.second.setTextColor(Color.WHITE)
            } else {
                container.background = null
                iconText.first.setColorFilter(inactiveTint)
                iconText.second.setTextColor(inactiveTint)
            }
        }

        if (isSessions) {
            refreshCheckSessions(showLoadingState = cachedCheckSessions.isEmpty())
        }
    }

    // =========================================================================
    // LIFECYCLE & ACCESS GATES
    // =========================================================================
    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingAuthIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        refreshSystemStatusUi()
        refreshOverlayButtonState()
        refreshQrAccountUi()
        updateSummaryPreview()
        updateAccessGates()
        pollHandler.removeCallbacks(pollRunnable)
        if (QrAuthHelper.isLoggedIn(this) && FirebaseSyncClient.isAutoSyncEnabled(this)) {
            triggerFirebaseSync(forceApply = false, showToast = false)
            pollHandler.postDelayed(pollRunnable, 4000L)
        }
    }

    override fun onPause() {
        pollHandler.removeCallbacks(pollRunnable)
        super.onPause()
    }

    private fun handleIncomingAuthIntent(incomingIntent: Intent?) {
        val rawUri = incomingIntent?.data?.toString()?.trim().orEmpty()
        if (rawUri.isEmpty()) return

        if (rawUri.startsWith("qrbatch://join", ignoreCase = true)) {
            val joinInfo = QrAuthHelper.parseSessionJoinPayload(rawUri) ?: return
            handleJoinCheckSession(joinInfo)
            incomingIntent?.data = null
            return
        }

        if (!rawUri.startsWith("qrbatch://pair", ignoreCase = true)) return

        val parsed = QrAuthHelper.parseQrPayload(rawUri) ?: return
        QrAuthHelper.saveAccount(this, parsed)
        channelInput.setText(parsed.channelId)
        refreshQrAccountUi()
        dismissWelcomeScreen()
        updateAccessGates()

        val label = QrAuthHelper.getAccountLabel(this)
        val method = if (parsed.provider == "google") "Google" else "QR"
        Toast.makeText(
            this,
            "Đăng nhập \$method thành công (\$label)! Đang đồng bộ Firebase...",
            Toast.LENGTH_LONG
        ).show()
        triggerFirebaseSync(forceApply = true, showToast = false)
        incomingIntent?.data = null
    }

    private fun handleJoinCheckSession(info: QrAuthHelper.JoinedSessionData) {
        val myMemberLabel = QrAuthHelper.getAccountLabel(this).trim().ifBlank { "Android" }
        QrAuthHelper.enterJoinedSession(this, info)
        channelInput.setText(info.channelId)
        refreshQrAccountUi()
        dismissWelcomeScreen()
        updateAccessGates()
        if (QrAuthHelper.isValidCheckSessionId(info.sessionId)) {
            FirebaseSyncClient.appendMemberToSpecificSession(this, info.sessionId, myMemberLabel)
        }

        Toast.makeText(
            this,
            "Đang tham gia phiên kiểm: \${info.sessionName}...",
            Toast.LENGTH_SHORT
        ).show()

        FirebaseSyncClient.fetchLatest(this, true) { res ->
            if (res.success) {
                if (res.changed) {
                    applyConfigToInputs()
                }
                FirebaseSyncClient.fetchCheckProgress(this) { remote ->
                    val queueSize = BarcodeQueueStore.loadExpandedQueue(this).size
                    if (remote != null && queueSize > 0) {
                        val clamped = remote.cursorIndex.coerceIn(0, queueSize)
                        BarcodeQueueStore.setCursor(this, clamped)
                    }
                    refreshBarcodeImeUi()
                    refreshQrAccountUi()
                    if (activeTabIndex == 1) {
                        refreshCheckSessions(showLoadingState = false)
                    }
                    val cursorNow = BarcodeQueueStore.getCursor(this)
                    val progressMsg = if (queueSize > 0) " · Tiến độ \$cursorNow/\$queueSize" else ""
                    Toast.makeText(
                        this,
                        "Đã tham gia phiên: \${info.sessionName}\$progressMsg",
                        Toast.LENGTH_LONG
                    ).show()
                }
            } else {
                refreshBarcodeImeUi()
                refreshQrAccountUi()
                Toast.makeText(this, res.message, Toast.LENGTH_LONG).show()
            }
        }
    }

    private fun leaveJoinedSessionAndSync() {
        val stayedLoggedIn = QrAuthHelper.leaveJoinedSession(this)
        channelInput.setText(FirebaseSyncClient.getChannelId(this))
        refreshQrAccountUi()
        updateAccessGates()
        if (stayedLoggedIn) {
            Toast.makeText(this, "Đã rời phiên chung và quay về tài khoản cá nhân.", Toast.LENGTH_SHORT).show()
            triggerFirebaseSync(forceApply = true, showToast = false)
        } else {
            Toast.makeText(this, "Đã rời phiên kiểm.", Toast.LENGTH_SHORT).show()
        }
    }

    private fun launchGoogleSignIn() {
        try {
            val authUrl = QrAuthHelper.buildGoogleAuthUrl()
            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(authUrl)))
            Toast.makeText(this, "Đang mở trình duyệt để đăng nhập Google...", Toast.LENGTH_SHORT).show()
        } catch (_: Exception) {
            Toast.makeText(this, "Không tìm thấy trình duyệt trên máy để mở đăng nhập Google.", Toast.LENGTH_LONG).show()
        }
    }

    private fun launchQrLoginScanner(promptText: String = "Đưa mã QR phiên kiểm hoặc QR Web vào khung vuông") {
        val options = ScanOptions().apply {
            setCaptureActivity(QrScanActivity::class.java)
            setDesiredBarcodeFormats(ScanOptions.QR_CODE)
            setPrompt(promptText)
            setBeepEnabled(true)
            setOrientationLocked(true)
        }
        qrScanLauncher.launch(options)
    }

    private fun updateAccessGates() {
        val loggedIn = QrAuthHelper.isLoggedIn(this)

        // Only require login to enter the workspace.
        // Do NOT force Accessibility ON at launch so banking apps & MoMo stay unlocked
        // whenever the user only needs QR login, Firebase sync, or settings.
        if (loggedIn) {
            gateOverlay?.let {
                rootFrame.removeView(it)
                gateOverlay = null
            }
            mainWorkspaceFrame.visibility = View.VISIBLE
            return
        }

        mainWorkspaceFrame.visibility = View.GONE
        val nextGate = buildLoginGateOverlay()

        gateOverlay?.let { rootFrame.removeView(it) }
        gateOverlay = nextGate

        val welcomeIdx = welcomeOverlay?.let { rootFrame.indexOfChild(it) } ?: -1
        if (welcomeIdx >= 0) {
            rootFrame.addView(nextGate, welcomeIdx)
        } else {
            rootFrame.addView(nextGate)
        }
    }

    // =========================================================================
    // SCREEN 1: ĐĂNG NHẬP (STITCH SCREEN 1)
    // =========================================================================
    private fun buildLoginGateOverlay(): FrameLayout {
        val wrapper = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor(colSurfaceLow))
            isClickable = true
            isFocusable = true
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        val scroll = ScrollView(this).apply {
            isFillViewport = true
            isVerticalScrollBarEnabled = false
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(dp(22f), dp(32f), dp(22f), dp(32f))
        }

        // Minimal Centered Brand Logo Lockup (Cobalt QR tile + small emerald bolt badge)
        val brandLockup = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(dp(64f), dp(64f)).apply {
                bottomMargin = dp(14f)
            }
        }
        val mainLogoTile = FrameLayout(this).apply {
            background = makeRoundedBg(colPrimaryBtn, 16f)
            elevation = dp(4f).toFloat()
            layoutParams = FrameLayout.LayoutParams(dp(56f), dp(56f), Gravity.TOP or Gravity.START)
            addView(ImageView(this@MainActivity).apply {
                setImageResource(R.drawable.ic_qr_logo)
                setColorFilter(Color.WHITE)
                layoutParams = FrameLayout.LayoutParams(dp(30f), dp(30f), Gravity.CENTER)
            })
        }
        val boltBadge = FrameLayout(this).apply {
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(Color.parseColor(colEmeraldDot))
                setStroke(dp(2f), Color.parseColor(colSurfaceLow))
            }
            layoutParams = FrameLayout.LayoutParams(dp(24f), dp(24f), Gravity.BOTTOM or Gravity.END)
            addView(ImageView(this@MainActivity).apply {
                setImageResource(R.drawable.ic_bolt)
                setColorFilter(Color.WHITE)
                layoutParams = FrameLayout.LayoutParams(dp(13f), dp(13f), Gravity.CENTER)
            })
        }
        brandLockup.addView(mainLogoTile)
        brandLockup.addView(boltBadge)
        col.addView(brandLockup)

        col.addView(TextView(this).apply {
            text = "QRBatch Auto Click"
            textSize = 23f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(colInk))
        })

        col.addView(TextView(this).apply {
            text = "Đồng bộ cấu hình tự động & phê duyệt đăng nhập Web"
            textSize = 13f
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(colInkMuted))
            setPadding(0, dp(4f), 0, dp(22f))
        })

        // Pure White Login Card (#FFFFFF, 18dp radius, 1dp #C3C6D7 border)
        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg(colSurfaceCard, 18f, colOutline)
            setPadding(dp(20f), dp(20f), dp(20f), dp(20f))
            elevation = dp(2f).toFloat()
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }

        var isSignUpMode = false
        var isSubmitting = false
        var isPasswordVisible = false

        // Segmented toggle: Đăng nhập / Đăng ký mới
        val modeTrack = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            background = makeRoundedBg(colSurfaceLow, 12f, colDivider)
            setPadding(dp(4f), dp(4f), dp(4f), dp(4f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(16f) }
        }
        val signInTabBtn = TextView(this).apply {
            text = "Đăng nhập"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(dp(8f), dp(9f), dp(8f), dp(9f))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val signUpTabBtn = TextView(this).apply {
            text = "Đăng ký mới"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(dp(8f), dp(9f), dp(8f), dp(9f))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        modeTrack.addView(signInTabBtn)
        modeTrack.addView(signUpTabBtn)
        card.addView(modeTrack)

        card.addView(TextView(this).apply {
            text = "Email"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
            setPadding(0, 0, 0, dp(6f))
        })

        val emailInput = EditText(this).apply {
            hint = "name@example.com"
            textSize = 14f
            isSingleLine = true
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
            setTextColor(Color.parseColor(colInk))
            setHintTextColor(Color.parseColor(colInkSubtle))
            background = makeRoundedBg(colSurfaceLow, 12f, colOutline)
            setPadding(dp(14f), dp(12f), dp(14f), dp(12f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(48f)
            ).apply { bottomMargin = dp(14f) }
        }
        card.addView(emailInput)

        card.addView(TextView(this).apply {
            text = "Mật khẩu"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
            setPadding(0, 0, 0, dp(6f))
        })

        // Password Field Container with Show/Hide Eye Icon
        val passRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = makeRoundedBg(colSurfaceLow, 12f, colOutline)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(48f)
            )
        }
        val passwordInput = EditText(this).apply {
            hint = "Nhập mật khẩu (tối thiểu 6 ký tự)"
            textSize = 14f
            isSingleLine = true
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            setTextColor(Color.parseColor(colInk))
            setHintTextColor(Color.parseColor(colInkSubtle))
            background = null
            setPadding(dp(14f), dp(10f), dp(8f), dp(10f))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.MATCH_PARENT, 1f)
        }
        val eyeToggle = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(dp(44f), LinearLayout.LayoutParams.MATCH_PARENT)
            isClickable = true
            isFocusable = true
        }
        val eyeIcon = ImageView(this).apply {
            setImageResource(R.drawable.ic_eye)
            setColorFilter(Color.parseColor(colInkSubtle))
            layoutParams = FrameLayout.LayoutParams(dp(20f), dp(20f), Gravity.CENTER)
        }
        eyeToggle.addView(eyeIcon)
        eyeToggle.setOnClickListener {
            isPasswordVisible = !isPasswordVisible
            val cursorPos = passwordInput.selectionEnd.coerceAtLeast(0)
            passwordInput.inputType = if (isPasswordVisible) {
                InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_VISIBLE_PASSWORD
            } else {
                InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            }
            passwordInput.typeface = Typeface.DEFAULT
            passwordInput.setSelection(cursorPos.coerceAtMost(passwordInput.text.length))
            eyeIcon.setImageResource(if (isPasswordVisible) R.drawable.ic_eye_off else R.drawable.ic_eye)
        }
        passRow.addView(passwordInput)
        passRow.addView(eyeToggle)
        card.addView(passRow)

        val loginStatusText = TextView(this).apply {
            textSize = 12f
            setTextColor(Color.parseColor(colError))
            setPadding(0, dp(10f), 0, 0)
            visibility = View.GONE
        }
        card.addView(loginStatusText)

        val emailSubmitBtn = TextView(this).apply {
            text = "Đăng nhập"
            textSize = 14.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            background = makeRoundedBg(colPrimaryBtn, 12f)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(48f)
            ).apply { topMargin = dp(16f) }
        }
        card.addView(emailSubmitBtn)

        fun applyAuthModeUi() {
            if (isSignUpMode) {
                signInTabBtn.background = null
                signInTabBtn.setTextColor(Color.parseColor(colInkMuted))
                signUpTabBtn.background = makeRoundedBg(colSurfaceCard, 9f, colDivider)
                signUpTabBtn.setTextColor(Color.parseColor(colPrimary))
                emailSubmitBtn.text = if (isSubmitting) "Đang tạo tài khoản..." else "Tạo tài khoản & Đăng nhập"
            } else {
                signUpTabBtn.background = null
                signUpTabBtn.setTextColor(Color.parseColor(colInkMuted))
                signInTabBtn.background = makeRoundedBg(colSurfaceCard, 9f, colDivider)
                signInTabBtn.setTextColor(Color.parseColor(colPrimary))
                emailSubmitBtn.text = if (isSubmitting) "Đang xác thực..." else "Đăng nhập"
            }
        }
        applyAuthModeUi()

        signInTabBtn.setOnClickListener {
            if (isSubmitting) return@setOnClickListener
            isSignUpMode = false
            loginStatusText.visibility = View.GONE
            applyAuthModeUi()
        }
        signUpTabBtn.setOnClickListener {
            if (isSubmitting) return@setOnClickListener
            isSignUpMode = true
            loginStatusText.visibility = View.GONE
            applyAuthModeUi()
        }

        emailSubmitBtn.setOnClickListener {
            if (isSubmitting) return@setOnClickListener
            val emailVal = emailInput.text?.toString().orEmpty().trim()
            val passVal = passwordInput.text?.toString().orEmpty()
            if (emailVal.isEmpty() || !emailVal.contains("@") || !emailVal.contains(".")) {
                loginStatusText.text = "Vui lòng nhập địa chỉ email hợp lệ."
                loginStatusText.setTextColor(Color.parseColor(colError))
                loginStatusText.visibility = View.VISIBLE
                return@setOnClickListener
            }
            if (passVal.length < 6) {
                loginStatusText.text = "Mật khẩu cần tối thiểu 6 ký tự."
                loginStatusText.setTextColor(Color.parseColor(colError))
                loginStatusText.visibility = View.VISIBLE
                return@setOnClickListener
            }

            isSubmitting = true
            emailSubmitBtn.alpha = 0.7f
            applyAuthModeUi()
            loginStatusText.text = if (isSignUpMode) "Đang tạo tài khoản trên Firebase..." else "Đang xác thực tài khoản..."
            loginStatusText.setTextColor(Color.parseColor(colPrimary))
            loginStatusText.visibility = View.VISIBLE

            FirebaseSyncClient.authenticateWithEmailPassword(
                context = this@MainActivity,
                email = emailVal,
                password = passVal,
                isSignUp = isSignUpMode
            ) { res ->
                isSubmitting = false
                emailSubmitBtn.alpha = 1f
                applyAuthModeUi()
                if (res.success && QrAuthHelper.isValidChannelId(res.channelId)) {
                    QrAuthHelper.saveAccount(
                        this@MainActivity,
                        QrAuthHelper.QrAccountData(
                            channelId = res.channelId,
                            apkRepo = res.apkRepo,
                            accountLabel = res.email.ifBlank { emailVal },
                            provider = "password",
                            ownerSecret = res.ownerSecret
                        )
                    )
                    channelInput.setText(res.channelId)
                    refreshQrAccountUi()
                    updateAccessGates()
                    Toast.makeText(this@MainActivity, "Đăng nhập thành công!", Toast.LENGTH_SHORT).show()
                    triggerFirebaseSync(forceApply = true, showToast = false)
                } else {
                    loginStatusText.text = res.message
                    loginStatusText.setTextColor(Color.parseColor(colError))
                    loginStatusText.visibility = View.VISIBLE
                }
            }
        }

        // Clean Divider ("Hoặc")
        val orRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(18f)
                bottomMargin = dp(16f)
            }
        }
        orRow.addView(View(this).apply {
            setBackgroundColor(Color.parseColor(colDivider))
            layoutParams = LinearLayout.LayoutParams(0, dp(1f), 1f)
        })
        orRow.addView(TextView(this).apply {
            text = "Hoặc"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInkSubtle))
            setPadding(dp(12f), 0, dp(12f), 0)
        })
        orRow.addView(View(this).apply {
            setBackgroundColor(Color.parseColor(colDivider))
            layoutParams = LinearLayout.LayoutParams(0, dp(1f), 1f)
        })
        card.addView(orRow)

        val googleBtn = makeGoogleSignInButton("Tiếp tục với Google") {
            launchGoogleSignIn()
        }.apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(48f)
            ).apply { bottomMargin = dp(10f) }
        }
        card.addView(googleBtn)

        val scanJoinBtn = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            background = makeRoundedBg(colEmeraldBg, 12f, colEmeraldBorder, 1f)
            isClickable = true
            isFocusable = true
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(48f)
            )
            setOnClickListener {
                launchQrLoginScanner("Quét mã QR đăng nhập tài khoản hoặc tham gia phiên kiểm")
            }
            addView(ImageView(this@MainActivity).apply {
                setImageResource(R.drawable.ic_qr_scanner)
                setColorFilter(Color.parseColor(colEmeraldText))
                layoutParams = LinearLayout.LayoutParams(dp(18f), dp(18f)).apply {
                    rightMargin = dp(8f)
                }
            })
            addView(TextView(this@MainActivity).apply {
                text = "Quét QR đăng nhập / Phiên kiểm"
                textSize = 14f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor(colEmeraldText))
            })
        }
        card.addView(scanJoinBtn)

        col.addView(card)

        // Subtle Footer Link to Welcome Slides
        col.addView(TextView(this).apply {
            text = "Xem hướng dẫn nhanh QRBatch"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colPrimary))
            setPadding(dp(8f), dp(18f), dp(8f), dp(8f))
            setOnClickListener { showWelcomeScreen() }
        })

        scroll.addView(col)
        wrapper.addView(scroll)

        val loginThemeBtn = makeThemeToggleBtn(marginRightDp = 0f).apply {
            layoutParams = FrameLayout.LayoutParams(dp(42f), dp(42f), Gravity.TOP or Gravity.END).apply {
                topMargin = dp(14f)
                rightMargin = dp(16f)
            }
        }
        wrapper.addView(loginThemeBtn)
        return wrapper
    }

    // =========================================================================
    // PERMISSION GATE OVERLAY (STEP 2 / 2)
    // =========================================================================
    private fun buildPermissionGateOverlay(hasOverlay: Boolean, hasAcc: Boolean): FrameLayout {
        val wrapper = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor(colSurfaceLow))
            isClickable = true
            isFocusable = true
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        val scroll = ScrollView(this).apply {
            isFillViewport = true
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(20f), dp(28f), dp(20f), dp(28f))
        }

        val topRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(14f) }
        }
        topRow.addView(TextView(this).apply {
            text = "BƯỚC 2 / 2 · CẤP QUYỀN HỆ THỐNG"
            textSize = 11.5f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(Color.parseColor(colPrimary))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        })
        topRow.addView(TextView(this).apply {
            text = "Đăng xuất"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colError))
            setPadding(dp(8f), dp(4f), dp(4f), dp(4f))
            setOnClickListener {
                QrAuthHelper.clearAccount(this@MainActivity)
                channelInput.setText("")
                refreshQrAccountUi()
                updateAccessGates()
            }
        })
        col.addView(topRow)

        val card = makeCardContainer()

        val accLabel = QrAuthHelper.getAccountLabel(this)
        card.addView(TextView(this).apply {
            text = "Đã đăng nhập: \$accLabel"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colEmeraldText))
            setPadding(0, 0, 0, dp(6f))
        })

        card.addView(TextView(this).apply {
            text = "Bật đủ 2 quyền để sử dụng"
            textSize = 20f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInk))
        })

        card.addView(TextView(this).apply {
            text = "Cấp quyền Hiển thị trên ứng dụng khác và Trợ năng để hiển thị bảng điều khiển nổi và tự động chạm không cần root."
            textSize = 12.5f
            setTextColor(Color.parseColor(colInkMuted))
            setLineSpacing(dp(3f).toFloat(), 1f)
            setPadding(0, dp(6f), 0, dp(16f))
        })

        // Permission 1: Overlay
        val ovBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg(
                if (hasOverlay) colEmeraldBg else colSurfaceLow,
                12f,
                if (hasOverlay) colEmeraldBorder else colOutline
            )
            setPadding(dp(14f), dp(12f), dp(14f), dp(12f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(10f) }
        }
        ovBox.addView(TextView(this).apply {
            text = if (hasOverlay) "1. Hiển thị trên ứng dụng khác · Đã cấp ✓" else "1. Hiển thị trên ứng dụng khác · Chưa cấp"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(if (hasOverlay) colEmeraldText else colInk))
        })
        ovBox.addView(TextView(this).apply {
            text = "Hiển thị thanh HUD nổi và các tâm điểm chạm trên màn hình."
            textSize = 11.5f
            setTextColor(Color.parseColor(colInkMuted))
            setPadding(0, dp(3f), 0, if (hasOverlay) 0 else dp(10f))
        })
        if (!hasOverlay) {
            ovBox.addView(TextView(this).apply {
                text = "Cấp quyền hiển thị nổi →"
                textSize = 13f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                setTextColor(Color.WHITE)
                background = makeRoundedBg(colPrimaryBtn, 10f)
                setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
                setOnClickListener {
                    startActivity(
                        Intent(
                            Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                            Uri.parse("package:\$packageName")
                        )
                    )
                }
            })
        }
        card.addView(ovBox)

        // Permission 2: Accessibility
        val accBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg(
                if (hasAcc) colEmeraldBg else colSurfaceLow,
                12f,
                if (hasAcc) colEmeraldBorder else colOutline
            )
            setPadding(dp(14f), dp(12f), dp(14f), dp(12f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(12f) }
        }
        accBox.addView(TextView(this).apply {
            text = if (hasAcc) "2. Dịch vụ Trợ năng (Accessibility) · Đã cấp ✓" else "2. Dịch vụ Trợ năng (Accessibility) · Chưa cấp"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(if (hasAcc) colEmeraldText else colInk))
        })
        accBox.addView(TextView(this).apply {
            text = "Cho phép gửi thao tác chạm tự động theo nhịp đồng bộ."
            textSize = 11.5f
            setTextColor(Color.parseColor(colInkMuted))
            setPadding(0, dp(3f), 0, if (hasAcc) 0 else dp(10f))
        })
        if (!hasAcc) {
            accBox.addView(TextView(this).apply {
                text = "Mở cài đặt Trợ năng →"
                textSize = 13f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                setTextColor(Color.WHITE)
                background = makeRoundedBg(colPrimaryBtn, 10f)
                setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
                setOnClickListener {
                    startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                }
            })
        }
        card.addView(accBox)

        val tipBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg(colAmberBg, 12f, colAmberBorder)
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(12f) }
        }
        tipBox.addView(TextView(this).apply {
            text = "Mẹo mở khóa trên Android 13+ / Xiaomi:"
            textSize = 11.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colAmberText))
        })
        tipBox.addView(TextView(this).apply {
            text = "Mở Thông tin ứng dụng → bấm dấu (⋮) góc trên phải → chọn “Cho phép cài đặt bị hạn chế”, sau đó quay lại bật Trợ năng."
            textSize = 11.5f
            setTextColor(Color.parseColor(colAmberText))
            setPadding(0, dp(3f), 0, dp(8f))
        })
        tipBox.addView(makeOutlineButton("Mở Thông tin ứng dụng") {
            startActivity(
                Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:\$packageName")
                )
            )
        })
        card.addView(tipBox)

        card.addView(makeOutlineButton("Kiểm tra lại quyền & Vào ứng dụng") {
            updateAccessGates()
            if (!Settings.canDrawOverlays(this@MainActivity) || !isAccessibilityEnabled()) {
                Toast.makeText(this@MainActivity, "Vui lòng bật đủ cả 2 quyền trên.", Toast.LENGTH_SHORT).show()
            }
        })

        col.addView(card)
        scroll.addView(col)
        wrapper.addView(scroll)
        return wrapper
    }

    // =========================================================================
    // WEB QR APPROVAL & ACCOUNT REFRESH
    // =========================================================================
    private fun promptConfirmWebQrLogin(sessionId: String) {
        val label = QrAuthHelper.getAccountLabel(this).ifBlank { "QRBatch Mobile" }
        val channel = QrAuthHelper.getPersonalChannelId(this).ifBlank { FirebaseSyncClient.getChannelId(this) }
        val repo = AppUpdater.getGithubRepo(this)

        AlertDialog.Builder(this)
            .setTitle("Phê duyệt đăng nhập Web?")
            .setMessage(
                "Cho phép trình duyệt máy tính đăng nhập cùng toàn bộ dữ liệu tài khoản này?\\n\\n" +
                    "Tài khoản: \$label\\n" +
                    "Mã kênh: \$channel"
            )
            .setPositiveButton("Xác nhận đăng nhập") { _, _ ->
                firebaseStatusText.text = "Đang phê duyệt đăng nhập cho trình duyệt Web..."
                FirebaseSyncClient.approveWebQrLogin(
                    context = this,
                    sessionId = sessionId,
                    accountLabel = label,
                    apkRepo = repo
                ) { success, msg ->
                    firebaseStatusText.text = msg
                    Toast.makeText(this, msg, Toast.LENGTH_LONG).show()
                }
            }
            .setNegativeButton("Hủy", null)
            .show()
    }

    private fun refreshQrAccountUi() {
        val loggedIn = QrAuthHelper.isLoggedIn(this)
        val label = QrAuthHelper.getAccountLabel(this)
        val provider = QrAuthHelper.getAuthProvider(this)
        val ch = FirebaseSyncClient.getChannelId(this)
        val inJoinedSession = QrAuthHelper.isInJoinedSession(this)

        channelCodePreview.text = ch.ifBlank { "Chưa có mã kênh" }

        if (inJoinedSession) {
            val sessionName = QrAuthHelper.getJoinedSessionName(this)
            val ownerName = QrAuthHelper.getJoinedSessionOwner(this)
            val queueSize = BarcodeQueueStore.loadExpandedQueue(this).size
            val cursorNow = BarcodeQueueStore.getCursor(this).coerceIn(0, queueSize)
            joinedSessionBanner.visibility = View.VISIBLE
            joinedSessionTitleText.text = "Phiên chung: \$sessionName"
            val ownerPart = if (ownerName.isNotBlank()) "Chủ phiên: \$ownerName" else "Đã kết nối phiên kiểm"
            val progressPart = if (queueSize > 0) " · Tiến độ \$cursorNow/\$queueSize" else ""
            joinedSessionSubText.text = "\$ownerPart\$progressPart"
        } else {
            joinedSessionBanner.visibility = View.GONE
        }

        if (loggedIn && label.isNotBlank()) {
            profileAvatarInitial.text = label.trim().take(1).uppercase()
            profileAccountName.text = label
            profileProviderSubtitle.text = if (inJoinedSession) {
                "Đang tham gia phiên: \${QrAuthHelper.getJoinedSessionName(this)}"
            } else {
                when (provider) {
                    "google" -> "Đăng nhập bằng Google"
                    "password" -> "Đăng nhập bằng Email & Mật khẩu"
                    "qr" -> "Đăng nhập bằng mã QR"
                    else -> "Tài khoản QRBatch"
                }
            }
            profileSyncBadge.text = if (inJoinedSession) "Phiên chung" else "Đang đồng bộ"
            profileSyncBadge.setTextColor(Color.parseColor(colEmeraldText))
            profileSyncBadge.background = makeRoundedBg(colEmeraldBg, 99f)
            if (inJoinedSession) {
                dashSyncAccountText.text = "Phiên chung · \${QrAuthHelper.getJoinedSessionName(this)}"
            } else if (dashSyncAccountText.text.startsWith("Đang chờ") || dashSyncAccountText.text.startsWith("Phiên chung")) {
                dashSyncAccountText.text = "Đã đồng bộ · \$label"
            }
        } else {
            profileAvatarInitial.text = "Q"
            profileAccountName.text = "Chưa đăng nhập"
            profileProviderSubtitle.text = "Vui lòng đăng nhập tài khoản"
            profileSyncBadge.text = "Chưa kết nối"
            profileSyncBadge.setTextColor(Color.parseColor(colInkMuted))
            profileSyncBadge.background = makeRoundedBg(colSurfaceLow, 99f)
        }
    }

    // =========================================================================
    // WELCOME SLIDES (ONBOARDING)
    // =========================================================================
    private fun showWelcomeScreen() {
        welcomeOverlay?.let { rootFrame.removeView(it) }

        class Slide(val step: String, val iconRes: Int, val title: String, val desc: String)
        val slides = listOf(
            Slide(
                step = "01 / 03",
                iconRes = R.drawable.ic_qr_logo,
                title = "Chào mừng đến với\\nQRBatch Auto Click",
                desc = "Tự động chạm đồng bộ theo nhịp chạy mã QR và số lượng sản phẩm từ trình duyệt Web QRBatch."
            ),
            Slide(
                step = "02 / 03",
                iconRes = R.drawable.ic_qr_scanner,
                title = "Quét QR phê duyệt\\nĐăng nhập Web tức thì",
                desc = "Mở mục Quét QR trên ứng dụng để quét mã QR trên trình duyệt máy tính — Web tự đăng nhập với đầy đủ dữ liệu giống hệt mật khẩu."
            ),
            Slide(
                step = "03 / 03",
                iconRes = R.drawable.ic_layers,
                title = "Bảng nổi HUD &\\nCập nhật trực tiếp",
                desc = "Đặt điểm chạm linh hoạt, thu gọn thành bong bóng nổi và tự động cập nhật APK mới ngay trong ứng dụng."
            )
        )

        var currentIdx = 0

        val overlay = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor(colBg))
            setPadding(dp(22f), dp(22f), dp(22f), dp(24f))
            isClickable = true
            isFocusable = true
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val stepLabel = TextView(this).apply {
            textSize = 12f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(Color.parseColor(colPrimary))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val skipBtn = TextView(this).apply {
            text = "Bỏ qua"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colInkMuted))
            setPadding(dp(10f), dp(6f), dp(4f), dp(6f))
            setOnClickListener { dismissWelcomeScreen() }
        }
        topBar.addView(stepLabel)
        topBar.addView(skipBtn)
        overlay.addView(topBar)

        val centerArea = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, 0, 1f)
        }

        val iconBox = FrameLayout(this).apply {
            background = makeRoundedBg(colPrimaryBtn, 22f)
            elevation = dp(6f).toFloat()
            layoutParams = LinearLayout.LayoutParams(dp(80f), dp(80f)).apply {
                bottomMargin = dp(24f)
            }
        }
        val slideIcon = ImageView(this).apply {
            setColorFilter(Color.WHITE)
            layoutParams = FrameLayout.LayoutParams(dp(40f), dp(40f), Gravity.CENTER)
        }
        iconBox.addView(slideIcon)

        val slideTitle = TextView(this).apply {
            textSize = 23f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(colInk))
            setLineSpacing(dp(4f).toFloat(), 1f)
        }

        val slideDesc = TextView(this).apply {
            textSize = 14f
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(colInkMuted))
            setLineSpacing(dp(5f).toFloat(), 1f)
            setPadding(dp(8f), dp(12f), dp(8f), 0)
        }

        val dotsRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(26f) }
        }
        val dotViews = List(slides.size) {
            View(this).apply {
                layoutParams = LinearLayout.LayoutParams(dp(8f), dp(8f)).apply {
                    leftMargin = dp(4f)
                    rightMargin = dp(4f)
                }
            }.also { dotsRow.addView(it) }
        }

        centerArea.addView(iconBox)
        centerArea.addView(slideTitle)
        centerArea.addView(slideDesc)
        centerArea.addView(dotsRow)
        overlay.addView(centerArea)

        val primaryCta = TextView(this).apply {
            textSize = 14.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            background = makeRoundedBg(colPrimaryBtn, 12f)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(48f)
            )
        }

        fun renderSlide() {
            val s = slides[currentIdx]
            stepLabel.text = s.step
            slideIcon.setImageResource(s.iconRes)
            slideTitle.text = s.title
            slideDesc.text = s.desc

            dotViews.forEachIndexed { idx, v ->
                val active = idx == currentIdx
                v.layoutParams = LinearLayout.LayoutParams(
                    dp(if (active) 24f else 8f),
                    dp(8f)
                ).apply {
                    leftMargin = dp(4f)
                    rightMargin = dp(4f)
                }
                v.background = makeRoundedBg(if (active) colPrimaryBtn else colOutline, 99f)
            }

            if (currentIdx < slides.lastIndex) {
                primaryCta.text = "Tiếp theo →"
                primaryCta.setOnClickListener {
                    currentIdx++
                    renderSlide()
                }
            } else {
                primaryCta.text = "Bắt đầu ngay"
                primaryCta.setOnClickListener { dismissWelcomeScreen() }
            }
        }

        overlay.addView(primaryCta)
        renderSlide()
        welcomeOverlay = overlay
        rootFrame.addView(overlay)
    }

    private fun dismissWelcomeScreen() {
        getSharedPreferences("qrbatch_ui_prefs", MODE_PRIVATE)
            .edit()
            .putBoolean("has_seen_welcome", true)
            .apply()
        welcomeOverlay?.let {
            rootFrame.removeView(it)
            welcomeOverlay = null
        }
        updateAccessGates()
    }

    // =========================================================================
    // OVERLAY SERVICE, UPDATER & FIREBASE SYNC
    // =========================================================================
    private fun startFloatingOverlayNow() {
        saveInputsToConfig()
        val serviceIntent = Intent(this, FloatingControlService::class.java)
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            startForegroundService(serviceIntent)
        } else {
            startService(serviceIntent)
        }
        Toast.makeText(this, "Đã mở bảng nổi! Kéo tâm ngắm vào nút cần chạm.", Toast.LENGTH_SHORT).show()
        floatingLaunchBtn.postDelayed({
            refreshOverlayButtonState()
            refreshSystemStatusUi()
        }, 200)
    }

    private fun disableAccessibilityForBanking() {
        if (FloatingControlService.isOverlayActive) {
            stopService(Intent(this, FloatingControlService::class.java))
        }
        val svc = AutoClickAccessibilityService.instance
        if (svc != null && svc.disableServiceSafely()) {
            Toast.makeText(
                this,
                "Đã tắt Trợ năng! Bạn có thể dùng Ngân hàng & MoMo ngay bây giờ.",
                Toast.LENGTH_LONG
            ).show()
            rootFrame.postDelayed({
                refreshOverlayButtonState()
                refreshSystemStatusUi()
            }, 280)
        } else {
            Toast.makeText(
                this,
                "Hãy tắt QRBatch Auto Click trong mục Trợ năng để mở khóa Ngân hàng / MoMo.",
                Toast.LENGTH_LONG
            ).show()
            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
        }
    }

    private fun promptEnableAccessibilityBeforeOverlay() {
        AlertDialog.Builder(this)
            .setTitle("Bật Trợ năng để tự động chạm")
            .setMessage(
                "Android yêu cầu bật Trợ năng khi dùng Auto Click.\\n\\n" +
                    "Mẹo an toàn Ngân hàng & MoMo: Khi bạn bấm dấu (✕) đóng bảng nổi, ứng dụng sẽ TỰ ĐỘNG TẮT Trợ năng để MoMo và app ngân hàng giao dịch bình thường."
            )
            .setNegativeButton("Để sau", null)
            .setPositiveButton("Mở Cài đặt Trợ năng") { _, _ ->
                startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
            }
            .show()
    }

    private fun handleBottomCtaClick() {
        if (FloatingControlService.isOverlayActive) {
            val willAutoDisable = AutoClickAccessibilityService.isAutoDisableForBankingEnabled(this)
            val msg = if (willAutoDisable) {
                "Bảng điều khiển nổi sẽ đóng và Trợ năng sẽ tự động tắt để bạn dùng Ngân hàng / MoMo bình thường."
            } else {
                "Bảng điều khiển nổi và các điểm nhấp tự động trên màn hình sẽ tạm dừng."
            }
            AlertDialog.Builder(this)
                .setTitle("Tắt bảng điều khiển nổi?")
                .setMessage(msg)
                .setNegativeButton("Hủy", null)
                .setPositiveButton("Tắt ngay") { _, _ ->
                    stopService(Intent(this, FloatingControlService::class.java))
                    floatingLaunchBtn.postDelayed({
                        refreshOverlayButtonState()
                        refreshSystemStatusUi()
                    }, 280)
                    if (!willAutoDisable) {
                        Toast.makeText(this, "Đã tắt bảng điều khiển nổi.", Toast.LENGTH_SHORT).show()
                    }
                }
                .show()
            return
        }

        if (!Settings.canDrawOverlays(this)) {
            Toast.makeText(this, "Vui lòng bật quyền Hiển thị trên ứng dụng khác trước.", Toast.LENGTH_SHORT).show()
            startActivity(
                Intent(
                    Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                    Uri.parse("package:\$packageName")
                )
            )
            return
        }

        if (!isAccessibilityEnabled()) {
            promptEnableAccessibilityBeforeOverlay()
            return
        }

        startFloatingOverlayNow()
    }

    private var downloadedApkFile: File? = null
    private var updateModalDialog: Dialog? = null
    private var modalProgressBox: LinearLayout? = null
    private var modalProgressStatusText: TextView? = null
    private var modalProgressStatsText: TextView? = null
    private var modalProgressFillView: View? = null
    private var modalProgressTrackView: FrameLayout? = null
    private var modalErrorBox: LinearLayout? = null
    private var modalErrorText: TextView? = null
    private var modalPrimaryBtn: TextView? = null
    private var modalSecondaryBtn: TextView? = null
    private var modalVersionPill: TextView? = null
    private var lastDownloadPct: Int = 0
    private var lastDownloadedBytes: Long = 0L
    private var lastTotalBytes: Long = 0L

    private fun checkAppUpdate(
        manual: Boolean,
        fbVersionName: String = "",
        fbVersionCode: Int = 0,
        fbDownloadUrl: String = ""
    ) {
        if (manual) {
            Toast.makeText(this, "Đang kiểm tra phiên bản mới...", Toast.LENGTH_SHORT).show()
        }
        AppUpdater.checkForUpdate(
            context = this,
            fbVersionName = fbVersionName,
            fbVersionCode = fbVersionCode,
            fbDownloadUrl = fbDownloadUrl
        ) { info ->
            if (info.hasUpdate && info.downloadUrl.isNotBlank()) {
                if (pendingUpdate?.latestVersion != info.latestVersion) {
                    downloadedApkFile = null
                }
                pendingUpdate = info
                updateTitleText.text = "Có bản mới v\${info.latestVersion} (hiện tại v\${AppUpdater.CURRENT_VERSION_NAME})"
                updateNotesText.text = info.releaseNotes.ifBlank {
                    "Đã có bản APK mới trên GitHub Releases. Bấm để xem và cập nhật trực tiếp."
                }
                updateBannerCard.visibility = View.VISIBLE
                apkVersionStatusPill.text = "Có bản v\${info.latestVersion}"
                apkVersionStatusPill.setTextColor(Color.parseColor(colPrimary))
                apkVersionStatusPill.background = makeRoundedBg(colPrimaryFixed, 99f)

                if (manual || promptedVersionName != info.latestVersion) {
                    promptedVersionName = info.latestVersion
                    showUpdateModal(info)
                }
            } else {
                apkVersionStatusPill.text = "Mới nhất"
                apkVersionStatusPill.setTextColor(Color.parseColor(colEmeraldText))
                apkVersionStatusPill.background = makeRoundedBg(colEmeraldBg, 99f)
                if (manual) {
                    Toast.makeText(this, info.statusMessage, Toast.LENGTH_SHORT).show()
                }
            }
        }
    }

    private fun parseReleaseBullets(rawNotes: String): List<String> {
        val cleaned = rawNotes
            .replace("\\r\\n", "\\n")
            .split("\\n")
            .map { line ->
                line.trim()
                    .trimStart('#', '-', '*', '•', ' ', '\\t')
                    .replace("**", "")
                    .trim()
            }
            .filter { it.isNotBlank() && !it.startsWith("http", ignoreCase = true) }
            .take(4)

        return if (cleaned.isNotEmpty()) {
            cleaned
        } else {
            listOf(
                "Tối ưu tốc độ chạm đa điểm ổn định hơn",
                "Đồng bộ mượt mà mã QR & dữ liệu từ Web QRBatch",
                "Cải thiện giao diện bo tròn và trải nghiệm người dùng"
            )
        }
    }

    private fun showUpdateModal(info: AppUpdater.UpdateInfo) {
        if (isFinishing || isDestroyed) return
        updateModalDialog?.dismiss()

        val dialog = Dialog(this)
        dialog.requestWindowFeature(Window.FEATURE_NO_TITLE)
        dialog.setCancelable(true)

        val card = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            background = makeRoundedBg(colSurfaceCard, 24f, colOutline)
            elevation = dp(18f).toFloat()
            setPadding(dp(24f), dp(24f), dp(24f), dp(20f))
        }

        // Top 56dp Cobalt Icon Tile (rounded-2xl)
        val iconTile = FrameLayout(this).apply {
            background = makeRoundedBg(colPrimaryFixed, 16f)
            layoutParams = LinearLayout.LayoutParams(dp(56f), dp(56f)).apply {
                bottomMargin = dp(16f)
            }
            addView(ImageView(this@MainActivity).apply {
                setImageResource(R.drawable.ic_update)
                setColorFilter(Color.parseColor(colPrimary))
                layoutParams = FrameLayout.LayoutParams(dp(28f), dp(28f), Gravity.CENTER)
            })
        }
        card.addView(iconTile)

        // Title: "Có bản cập nhật mới!"
        card.addView(TextView(this).apply {
            text = "Có bản cập nhật mới!"
            textSize = 18f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(colInk))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        })

        // Version Pill: v1.9.3 → v1.9.4 (5.8 MB)
        val sizeSuffix = if (info.assetSizeBytes > 0L) {
            " (\${AppUpdater.formatMb(info.assetSizeBytes)})"
        } else if (lastTotalBytes > 0L) {
            " (\${AppUpdater.formatMb(lastTotalBytes)})"
        } else {
            ""
        }
        val verPill = TextView(this).apply {
            text = "v\${AppUpdater.CURRENT_VERSION_NAME} → v\${info.latestVersion}\$sizeSuffix"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colPrimary))
            background = makeRoundedBg(colPrimaryFixed, 99f)
            setPadding(dp(12f), dp(5f), dp(12f), dp(5f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(8f)
                bottomMargin = dp(16f)
            }
        }
        modalVersionPill = verPill
        card.addView(verPill)

        // Changelog Box
        val notesCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg(colSurfaceLow, 16f, colDivider)
            setPadding(dp(14f), dp(13f), dp(14f), dp(13f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = dp(18f)
            }
        }
        val bullets = parseReleaseBullets(info.releaseNotes)
        bullets.forEachIndexed { idx, line ->
            notesCard.addView(TextView(this).apply {
                text = "• \$line"
                textSize = 12.5f
                setTextColor(Color.parseColor(colInkMuted))
                setLineSpacing(dp(2f).toFloat(), 1.15f)
                layoutParams = LinearLayout.LayoutParams(
                    LinearLayout.LayoutParams.MATCH_PARENT,
                    LinearLayout.LayoutParams.WRAP_CONTENT
                ).apply {
                    if (idx > 0) topMargin = dp(6f)
                }
            })
        }
        card.addView(notesCard)

        // Progress Section (smooth rounded bar right inside modal)
        val progressBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            visibility = if (isDownloadingUpdate || downloadedApkFile != null) View.VISIBLE else View.GONE
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = dp(18f)
            }
        }

        val progressHeader = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = dp(8f)
            }
        }
        val pStatus = TextView(this).apply {
            text = if (downloadedApkFile != null) "Đã tải xong bản cập nhật" else "Đang tải bản cập nhật..."
            textSize = 12f
            setTextColor(Color.parseColor(colInkMuted))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val pStats = TextView(this).apply {
            text = ""
            textSize = 11.5f
            typeface = Typeface.MONOSPACE
            setTextColor(Color.parseColor(colInk))
        }
        progressHeader.addView(pStatus)
        progressHeader.addView(pStats)
        progressBox.addView(progressHeader)

        val track = FrameLayout(this).apply {
            background = makeRoundedBg(colDivider, 99f)
            clipToOutline = true
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(10f)
            )
        }
        val fill = View(this).apply {
            background = makeRoundedBg(colPrimaryBtn, 99f)
            layoutParams = FrameLayout.LayoutParams(
                if (downloadedApkFile != null) FrameLayout.LayoutParams.MATCH_PARENT else dp(8f),
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }
        track.addView(fill)
        progressBox.addView(track)

        modalProgressBox = progressBox
        modalProgressStatusText = pStatus
        modalProgressStatsText = pStats
        modalProgressTrackView = track
        modalProgressFillView = fill
        card.addView(progressBox)

        // Inline Error Box (shown only on failure, with browser fallback)
        val errBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg(colErrorBg, 14f, colError)
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            visibility = View.GONE
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                bottomMargin = dp(14f)
            }
        }
        val errTxt = TextView(this).apply {
            textSize = 11.5f
            setTextColor(Color.parseColor(colError))
            setLineSpacing(dp(2f).toFloat(), 1.15f)
        }
        val browserLink = TextView(this).apply {
            text = "Mở tải trực tiếp bằng trình duyệt →"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(colPrimary))
            setPadding(0, dp(6f), 0, 0)
            setOnClickListener {
                try {
                    startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(info.downloadUrl)))
                } catch (_: Exception) {
                    Toast.makeText(this@MainActivity, "Không mở được trình duyệt.", Toast.LENGTH_SHORT).show()
                }
            }
        }
        errBox.addView(errTxt)
        errBox.addView(browserLink)
        modalErrorBox = errBox
        modalErrorText = errTxt
        card.addView(errBox)

        // Primary CTA Button (rounded-2xl, 48dp)
        val primaryBtn = TextView(this).apply {
            text = when {
                downloadedApkFile != null -> "Cài đặt ngay"
                isDownloadingUpdate -> "Đang tải xuống..."
                else -> "Cập nhật ngay"
            }
            textSize = 14f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            background = makeRoundedBg(colPrimaryBtn, 16f)
            alpha = if (isDownloadingUpdate) 0.7f else 1f
            isEnabled = !isDownloadingUpdate
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(48f)
            ).apply {
                bottomMargin = dp(6f)
            }
            setOnClickListener {
                val readyFile = downloadedApkFile
                if (readyFile != null && readyFile.exists()) {
                    val (launched, msg) = AppUpdater.launchApkInstaller(this@MainActivity, readyFile)
                    if (!launched) {
                        Toast.makeText(this@MainActivity, msg, Toast.LENGTH_LONG).show()
                    }
                } else {
                    startApkUpdateDownload()
                }
            }
        }
        modalPrimaryBtn = primaryBtn
        card.addView(primaryBtn)

        // Secondary Ghost Button: "Để sau"
        val secondaryBtn = TextView(this).apply {
            text = if (isDownloadingUpdate) "Ẩn (tiếp tục tải nền)" else "Để sau"
            textSize = 14f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(colInkMuted))
            background = makeRoundedBg("#00000000", 16f)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(44f)
            )
            setOnClickListener {
                dialog.dismiss()
            }
        }
        modalSecondaryBtn = secondaryBtn
        card.addView(secondaryBtn)

        dialog.setContentView(card)
        dialog.window?.let { win ->
            win.setBackgroundDrawable(ColorDrawable(Color.TRANSPARENT))
            win.addFlags(WindowManager.LayoutParams.FLAG_DIM_BEHIND)
            win.setDimAmount(0.55f)
            val screenW = resources.displayMetrics.widthPixels
            val targetW = minOf(screenW - dp(32f), dp(340f))
            win.setLayout(targetW, WindowManager.LayoutParams.WRAP_CONTENT)
        }
        dialog.setOnDismissListener {
            if (updateModalDialog === dialog) {
                updateModalDialog = null
            }
        }
        updateModalDialog = dialog
        dialog.show()

        if (isDownloadingUpdate || downloadedApkFile != null) {
            updateModalProgressUi(
                pct = if (downloadedApkFile != null) 100 else lastDownloadPct,
                doneBytes = lastDownloadedBytes,
                totalBytes = lastTotalBytes.takeIf { it > 0L } ?: info.assetSizeBytes,
                completed = downloadedApkFile != null
            )
        }
    }

    private fun updateModalProgressUi(
        pct: Int,
        doneBytes: Long,
        totalBytes: Long,
        completed: Boolean
    ) {
        val box = modalProgressBox ?: return
        box.visibility = View.VISIBLE

        modalProgressStatusText?.text = if (completed) {
            "Đã tải xong bản cập nhật"
        } else {
            "Đang tải bản cập nhật..."
        }

        val statsLabel = if (totalBytes > 0L) {
            val doneMb = String.format(java.util.Locale.US, "%.1f", doneBytes.toDouble() / (1024.0 * 1024.0))
            val totalMb = String.format(java.util.Locale.US, "%.1f", totalBytes.toDouble() / (1024.0 * 1024.0))
            "\$pct% (\$doneMb / \$totalMb MB)"
        } else {
            "\$pct%"
        }
        modalProgressStatsText?.text = statsLabel

        val info = pendingUpdate
        if (info != null && totalBytes > 0L) {
            modalVersionPill?.text = "v\${AppUpdater.CURRENT_VERSION_NAME} → v\${info.latestVersion} (\${AppUpdater.formatMb(totalBytes)})"
        }

        val track = modalProgressTrackView
        val fill = modalProgressFillView
        if (track != null && fill != null) {
            track.post {
                val trackW = track.width
                if (trackW > 0) {
                    val targetW = if (completed || pct >= 100) {
                        trackW
                    } else {
                        ((trackW * pct.coerceIn(0, 100)) / 100f).toInt().coerceAtLeast(dp(10f))
                    }
                    fill.layoutParams = FrameLayout.LayoutParams(
                        targetW,
                        FrameLayout.LayoutParams.MATCH_PARENT
                    )
                    fill.requestLayout()
                }
            }
        }
    }

    private fun startApkUpdateDownload() {
        val info = pendingUpdate ?: return
        if (isDownloadingUpdate) return
        isDownloadingUpdate = true
        downloadedApkFile = null
        lastDownloadPct = 0
        lastDownloadedBytes = 0L
        lastTotalBytes = info.assetSizeBytes

        updateActionBtn.text = "Đang tải bản v\${info.latestVersion}..."
        modalErrorBox?.visibility = View.GONE
        modalPrimaryBtn?.apply {
            text = "Đang tải xuống..."
            alpha = 0.7f
            isEnabled = false
        }
        modalSecondaryBtn?.text = "Ẩn (tiếp tục tải nền)"
        updateModalProgressUi(0, 0L, info.assetSizeBytes, completed = false)

        AppUpdater.downloadAndInstallApk(
            activity = this,
            apkUrl = info.downloadUrl,
            onProgress = { pct, doneBytes, totalBytes ->
                lastDownloadPct = pct
                lastDownloadedBytes = doneBytes
                lastTotalBytes = totalBytes
                updateActionBtn.text = "Đang tải bản cập nhật... \$pct%"
                updateModalProgressUi(pct, doneBytes, totalBytes, completed = false)
            },
            onFinished = { ok, apkFile, msg ->
                isDownloadingUpdate = false
                if (ok && apkFile != null) {
                    downloadedApkFile = apkFile
                    lastDownloadPct = 100
                    lastDownloadedBytes = apkFile.length()
                    lastTotalBytes = apkFile.length()
                    updateActionBtn.text = "Cài đặt ngay (v\${info.latestVersion})"
                    updateModalProgressUi(100, apkFile.length(), apkFile.length(), completed = true)
                    modalPrimaryBtn?.apply {
                        text = "Cài đặt ngay"
                        alpha = 1f
                        isEnabled = true
                    }
                    modalSecondaryBtn?.text = "Để sau"

                    val (launched, installMsg) = AppUpdater.launchApkInstaller(this, apkFile)
                    if (!launched) {
                        Toast.makeText(this, installMsg, Toast.LENGTH_LONG).show()
                    }
                } else {
                    updateActionBtn.text = "Thử tải lại"
                    modalErrorText?.text = "\$msg Nếu máy báo xung đột chữ ký, hãy tải bằng trình duyệt."
                    modalErrorBox?.visibility = View.VISIBLE
                    modalPrimaryBtn?.apply {
                        text = "Thử tải lại"
                        alpha = 1f
                        isEnabled = true
                    }
                    modalSecondaryBtn?.text = "Để sau"
                    Toast.makeText(this, msg, Toast.LENGTH_LONG).show()
                }
            }
        )
    }

    private fun triggerFirebaseSync(forceApply: Boolean, showToast: Boolean) {
        if (forceApply) {
            firebaseStatusText.text = "Đang lấy dữ liệu từ Firebase..."
            firebaseStatusText.setTextColor(Color.parseColor(colPrimary))
        }
        FirebaseSyncClient.fetchLatest(this, forceApply) { res ->
            val label = QrAuthHelper.getAccountLabel(this).ifBlank { "Firebase" }
            if (res.success) {
                if (res.changed) {
                    applyConfigToInputs()
                }
                if (forceApply) {
                    FirebaseSyncClient.fetchCheckProgress(this) { remote ->
                        val queueSize = BarcodeQueueStore.loadExpandedQueue(this).size
                        if (remote != null && queueSize > 0) {
                            val clamped = remote.cursorIndex.coerceIn(0, queueSize)
                            BarcodeQueueStore.setCursor(this, clamped)
                        }
                        refreshBarcodeImeUi()
                        refreshQrAccountUi()
                    }
                } else {
                    refreshBarcodeImeUi()
                    refreshQrAccountUi()
                }
                val prodInfo = if (res.productCount > 0) " · \${res.productCount} mã SP" else ""
                firebaseStatusText.text = "\${res.message}\$prodInfo"
                firebaseStatusText.setTextColor(Color.parseColor(colEmeraldText))

                if (res.syncedAtLabel.isNotBlank()) {
                    lastSyncTimeLabel.text = res.syncedAtLabel
                }
                dashSyncAccountText.text = if (QrAuthHelper.isInJoinedSession(this)) {
                    "Phiên chung · \${QrAuthHelper.getJoinedSessionName(this)}"
                } else {
                    "Đã đồng bộ · \$label"
                }
                dashSyncAccountText.setTextColor(Color.parseColor(colEmeraldText))
                dashSyncPill.background = makeRoundedBg(colEmeraldBg, 99f)
                dashStatusDot.background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setColor(Color.parseColor(colEmeraldDot))
                }

                val fbHasNewer = if (res.apkVersionName.isNotBlank()) {
                    AppUpdater.compareVersions(res.apkVersionName, AppUpdater.CURRENT_VERSION_NAME) > 0
                } else {
                    res.apkVersionCode > AppUpdater.CURRENT_VERSION_CODE
                }
                if (res.apkDownloadUrl.startsWith("https://") && fbHasNewer) {
                    checkAppUpdate(
                        manual = false,
                        fbVersionName = res.apkVersionName,
                        fbVersionCode = res.apkVersionCode,
                        fbDownloadUrl = res.apkDownloadUrl
                    )
                }
                if (showToast) {
                    Toast.makeText(
                        this,
                        "Đã đồng bộ: \${AutoClickConfig.current.intervalMs}ms · \${AutoClickConfig.current.totalCycles} lượt",
                        Toast.LENGTH_SHORT
                    ).show()
                }
            } else {
                firebaseStatusText.text = res.message
                firebaseStatusText.setTextColor(Color.parseColor(colAmberText))

                dashSyncAccountText.text = "Chờ đồng bộ · \$label"
                dashSyncAccountText.setTextColor(Color.parseColor(colInkMuted))
                dashSyncPill.background = makeRoundedBg(colSurfaceLow, 99f, colOutline)
                dashStatusDot.background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setColor(Color.parseColor(colInkSubtle))
                }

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

    private fun isAccessibilityEnabled(): Boolean {
        if (AutoClickAccessibilityService.instance != null) return true
        return try {
            val enabledServices = Settings.Secure.getString(
                contentResolver,
                Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
            ) ?: return false
            val fullName = "\$packageName/\${AutoClickAccessibilityService::class.java.name}"
            val shortName = "\$packageName/.AutoClickAccessibilityService"
            enabledServices.split(':').any {
                it.equals(fullName, ignoreCase = true) || it.equals(shortName, ignoreCase = true)
            }
        } catch (_: Exception) {
            false
        }
    }

    private fun refreshSystemStatusUi() {
        val hasOverlay = Settings.canDrawOverlays(this)
        val hasAcc = isAccessibilityEnabled()
        val overlayActive = FloatingControlService.isOverlayActive
        val allGranted = hasOverlay && hasAcc

        isSwitchSyncing = true
        accSwitch.isChecked = hasAcc
        overlaySwitch.isChecked = hasOverlay && overlayActive
        isSwitchSyncing = false

        accStatusSubtitle.text = if (hasAcc) "Đang hoạt động" else "Chưa bật · Chạm để mở Cài đặt"
        accStatusSubtitle.setTextColor(Color.parseColor(if (hasAcc) colEmeraldText else colAmberText))

        overlayStatusSubtitle.text = when {
            !hasOverlay -> "Chưa cấp quyền · Chạm để bật"
            overlayActive -> "Đang hiển thị trên màn hình"
            else -> "Đã cấp quyền · Sẵn sàng khởi chạy"
        }
        overlayStatusSubtitle.setTextColor(
            Color.parseColor(if (hasOverlay) colEmeraldText else colAmberText)
        )

        if (allGranted) {
            systemStatusBadge.text = "Sẵn sàng"
            systemStatusBadge.setTextColor(Color.parseColor(colEmeraldText))
            systemStatusBadge.background = makeRoundedBg(colEmeraldBg, 99f)
        } else if (!hasAcc) {
            systemStatusBadge.text = "An toàn Ngân hàng"
            systemStatusBadge.setTextColor(Color.parseColor(colPrimary))
            systemStatusBadge.background = makeRoundedBg(colPrimaryFixed, 99f)
        } else {
            systemStatusBadge.text = "Cần quyền nổi"
            systemStatusBadge.setTextColor(Color.parseColor(colAmberText))
            systemStatusBadge.background = makeRoundedBg(colAmberBg, 99f, colAmberBorder)
        }

        bankingSafeBox.visibility = if (hasAcc) View.VISIBLE else View.GONE
        restrictedHelpBox.visibility = if (hasAcc) View.GONE else View.VISIBLE
        refreshBarcodeImeUi()
    }

    private fun isBarcodeImeEnabled(): Boolean {
        return try {
            val imm = getSystemService(INPUT_METHOD_SERVICE) as? InputMethodManager ?: return false
            imm.enabledInputMethodList.any { it.packageName == packageName }
        } catch (_: Exception) {
            false
        }
    }

    private fun isBarcodeImeSelected(): Boolean {
        return try {
            val currentIme = Settings.Secure.getString(
                contentResolver,
                Settings.Secure.DEFAULT_INPUT_METHOD
            ).orEmpty()
            currentIme.startsWith("\$packageName/")
        } catch (_: Exception) {
            false
        }
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus && ::barcodeImeBadge.isInitialized) {
            refreshBarcodeImeUi()
        }
    }

    private fun refreshBarcodeImeUi() {
        if (!::barcodeImeBadge.isInitialized || !::barcodeImeQueueSummary.isInitialized) return
        val imeEnabled = isBarcodeImeEnabled()
        val imeSelected = isBarcodeImeSelected()
        if (imeSelected) {
            barcodeImeBadge.text = "Đang chọn"
            barcodeImeBadge.setTextColor(Color.parseColor(colEmeraldText))
            barcodeImeBadge.background = makeRoundedBg(colEmeraldBg, 99f)
        } else if (imeEnabled) {
            barcodeImeBadge.text = "Đã bật"
            barcodeImeBadge.setTextColor(Color.parseColor(colPrimary))
            barcodeImeBadge.background = makeRoundedBg(colPrimaryFixed, 99f)
        } else {
            barcodeImeBadge.text = "Chưa bật"
            barcodeImeBadge.setTextColor(Color.parseColor(colAmberText))
            barcodeImeBadge.background = makeRoundedBg(colAmberBg, 99f, colAmberBorder)
        }

        val products = BarcodeQueueStore.getProductCount(this)
        val queueSize = BarcodeQueueStore.loadExpandedQueue(this).size
        barcodeImeQueueSummary.text = if (queueSize > 0) {
            "Sẵn sàng: \$products sản phẩm · \$queueSize lượt bắn (+ Enter)"
        } else {
            "Chưa có danh sách mã — bấm 'Đồng bộ ngay' bên dưới"
        }
    }

    private fun refreshOverlayButtonState() {
        val active = FloatingControlService.isOverlayActive
        floatingLaunchLabel.text = if (active) "Tắt bảng điều khiển nổi" else "Bật bảng điều khiển nổi"
        floatingLaunchBtn.background = makeRoundedBg(if (active) colError else colPrimaryBtn, 14f)
    }

    private fun updateSummaryPreview() {
        val interval = intervalInput.text.toString().toLongOrNull()?.coerceAtLeast(200L) ?: AutoClickConfig.current.intervalMs
        val total = totalInput.text.toString().toIntOrNull()?.coerceAtLeast(1) ?: AutoClickConfig.current.totalCycles
        val ptCount = AutoClickConfig.current.points.size

        metricIntervalValue.text = "\$interval ms"
        metricTotalValue.text = "\$total lượt"
        metricPointsValue.text = "\$ptCount điểm"
        pointsCountNumber.text = ptCount.toString()
        refreshPresetStyles(interval)
    }

    private fun refreshPresetStyles(selectedMs: Long) {
        speedPresetViews.forEach { (ms, view) ->
            val isSelected = ms == selectedMs
            view.background = makeRoundedBg(
                colorHex = if (isSelected) colPrimaryBtn else colSurfaceLow,
                radiusDp = 10f,
                strokeHex = if (isSelected) colPrimary else colDivider,
                strokeWidthDp = 1f
            )
            view.setTextColor(Color.parseColor(if (isSelected) "#FFFFFF" else colInkMuted))
        }
    }

    // =========================================================================
    // UI BUILDER HELPERS
    // =========================================================================
    private fun dp(value: Float): Int = (value * resources.displayMetrics.density).toInt()

    private fun makeRoundedBg(
        colorHex: String,
        radiusDp: Float,
        strokeHex: String? = null,
        strokeWidthDp: Float = 1f
    ): GradientDrawable {
        return GradientDrawable().apply {
            setColor(Color.parseColor(colorHex))
            cornerRadius = radiusDp * resources.displayMetrics.density
            if (strokeHex != null) {
                setStroke(dp(strokeWidthDp).coerceAtLeast(1), Color.parseColor(strokeHex))
            }
        }
    }

    private fun makeHairline(colorHex: String): View {
        return View(this).apply {
            setBackgroundColor(Color.parseColor(colorHex))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(1f).coerceAtLeast(1)
            )
        }
    }

    private fun makeCardContainer(): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg(colSurfaceCard, 16f, colOutline)
            setPadding(dp(16f), dp(15f), dp(16f), dp(16f))
            elevation = dp(1f).toFloat()
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(14f) }
        }
    }

    private fun makeStyledSwitch(): SwitchCompat {
        val states = arrayOf(
            intArrayOf(android.R.attr.state_checked),
            intArrayOf(-android.R.attr.state_checked)
        )
        return SwitchCompat(this).apply {
            thumbTintList = ColorStateList(
                states,
                intArrayOf(Color.WHITE, Color.WHITE)
            )
            trackTintList = ColorStateList(
                states,
                intArrayOf(Color.parseColor(colPrimaryBtn), Color.parseColor(colOutline))
            )
        }
    }

    private fun makeSystemToggleRow(
        iconRes: Int,
        title: String,
        subtitleView: TextView,
        toggle: SwitchCompat,
        onRowClick: () -> Unit
    ): LinearLayout {
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            isClickable = true
            isFocusable = true
            setOnClickListener { onRowClick() }
        }
        val iconTile = FrameLayout(this).apply {
            background = makeRoundedBg(colPrimaryFixed, 10f)
            layoutParams = LinearLayout.LayoutParams(dp(38f), dp(38f)).apply {
                rightMargin = dp(12f)
            }
            addView(ImageView(this@MainActivity).apply {
                setImageResource(iconRes)
                setColorFilter(Color.parseColor(colPrimary))
                layoutParams = FrameLayout.LayoutParams(dp(20f), dp(20f), Gravity.CENTER)
            })
        }
        val textCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                rightMargin = dp(8f)
            }
            addView(TextView(this@MainActivity).apply {
                text = title
                textSize = 13.5f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor(colInk))
            })
            addView(subtitleView)
        }
        row.addView(iconTile)
        row.addView(textCol)
        row.addView(toggle)
        return row
    }

    private fun makeMetricTileValue(initial: String, colorHex: String): TextView {
        return TextView(this).apply {
            text = initial
            textSize = 14f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(Color.parseColor(colorHex))
            setPadding(0, dp(4f), 0, 0)
        }
    }

    private fun makeMetricTile(label: String, valueView: TextView, isFirst: Boolean): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg(colSurfaceLow, 12f, colDivider)
            setPadding(dp(10f), dp(10f), dp(10f), dp(10f))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                if (!isFirst) leftMargin = dp(8f)
            }
            addView(TextView(this@MainActivity).apply {
                text = label
                textSize = 11f
                setTextColor(Color.parseColor(colInkMuted))
            })
            addView(valueView)
        }
    }

    private fun addCornerBracket(parent: FrameLayout, gravity: Int, colorHex: String) {
        val len = dp(22f)
        val thick = dp(3f)
        val color = Color.parseColor(colorHex)

        val hBar = View(this).apply {
            setBackgroundColor(color)
            layoutParams = FrameLayout.LayoutParams(len, thick, gravity)
        }
        val vBar = View(this).apply {
            setBackgroundColor(color)
            layoutParams = FrameLayout.LayoutParams(thick, len, gravity)
        }
        parent.addView(hBar)
        parent.addView(vBar)
    }

    private fun makeDivider(topDp: Float = 8f, bottomDp: Float = 8f): View {
        return View(this).apply {
            setBackgroundColor(Color.parseColor(colDivider))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(1f).coerceAtLeast(1)
            ).apply {
                topMargin = dp(topDp)
                bottomMargin = dp(bottomDp)
            }
        }
    }

    private fun makeNumberInput(initial: String, large: Boolean): EditText {
        return EditText(this).apply {
            setText(initial)
            inputType = InputType.TYPE_CLASS_NUMBER
            textSize = if (large) 15f else 13.5f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(Color.parseColor(colInk))
            gravity = Gravity.END or Gravity.CENTER_VERTICAL
            background = makeRoundedBg(colSurfaceLow, 10f, colOutline)
            minimumHeight = dp(if (large) 44f else 40f)
            setPadding(dp(10f), dp(6f), dp(10f), dp(6f))
        }
    }

    private fun makeFieldColumn(label: String, input: EditText): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            addView(TextView(this@MainActivity).apply {
                text = label
                textSize = 11.5f
                setTextColor(Color.parseColor(colInkMuted))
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

    private fun makeStepperBtn(label: String, onClick: () -> Unit): TextView {
        return TextView(this).apply {
            text = label
            textSize = 17f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(colInk))
            background = makeRoundedBg(colSurfaceLow, 10f, colOutline)
            layoutParams = LinearLayout.LayoutParams(dp(38f), dp(38f)).apply {
                leftMargin = dp(8f)
            }
            setOnClickListener { onClick() }
        }
    }

    private fun makeOutlineButton(label: String, onClick: () -> Unit): TextView {
        return TextView(this).apply {
            text = label
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(colInk))
            background = makeRoundedBg(colSurfaceCard, 12f, colOutline, 1.1f)
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            setOnClickListener { onClick() }
        }
    }

    private fun makeThemeToggleBtn(marginRightDp: Float = 0f): FrameLayout {
        return FrameLayout(this).apply {
            background = makeRoundedBg(colSurfaceLow, 12f, colDivider)
            layoutParams = LinearLayout.LayoutParams(dp(42f), dp(42f)).apply {
                if (marginRightDp > 0f) rightMargin = dp(marginRightDp)
            }
            isClickable = true
            isFocusable = true
            contentDescription = if (isDarkMode) "Chuyển sang chế độ sáng" else "Chuyển sang chế độ tối"
            setOnClickListener { toggleThemeMode() }
            addView(ImageView(this@MainActivity).apply {
                setImageResource(if (isDarkMode) R.drawable.ic_sun else R.drawable.ic_moon)
                setColorFilter(Color.parseColor(if (isDarkMode) "#FBBF24" else colPrimary))
                layoutParams = FrameLayout.LayoutParams(dp(20f), dp(20f), Gravity.CENTER)
            })
        }
    }

    private fun makeGoogleSignInButton(label: String, onClick: () -> Unit): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            background = makeRoundedBg(colSurfaceCard, 12f, colOutline, 1.2f)
            setPadding(dp(16f), dp(10f), dp(16f), dp(10f))
            isClickable = true
            isFocusable = true
            setOnClickListener { onClick() }

            addView(ImageView(this@MainActivity).apply {
                setImageResource(R.drawable.ic_google_g)
                layoutParams = LinearLayout.LayoutParams(dp(20f), dp(20f)).apply {
                    rightMargin = dp(10f)
                }
            })

            addView(TextView(this@MainActivity).apply {
                text = label
                textSize = 14f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor(colInk))
            })
        }
    }
}
`;

  const githubWorkflowYml = `name: Build & Publish QRBatch Android APK + iOS Keyboard IPA

on:
  push:
    branches: [ main, master ]
  workflow_dispatch:

permissions:
  contents: write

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

      - name: Verify Fixed APK Signing Keystore (qrbatch-debug.p12)
        run: |
          if [ -f app/qrbatch-debug.p12 ]; then
            echo "Using fixed project keystore app/qrbatch-debug.p12 for consistent in-app updates."
          else
            mkdir -p ~/.android
            if [ -n "\${{ secrets.ANDROID_KEYSTORE_BASE64 }}" ]; then
              echo "\${{ secrets.ANDROID_KEYSTORE_BASE64 }}" | base64 -d > ~/.android/debug.keystore
            elif [ ! -f ~/.android/debug.keystore ]; then
              keytool -genkey -v \\
                -keystore ~/.android/debug.keystore \\
                -storepass android \\
                -alias androiddebugkey \\
                -keypass android \\
                -keyalg RSA \\
                -keysize 2048 \\
                -validity 10000 \\
                -dname "CN=QRBatch Debug,O=QRBatch,C=VN"
            fi
          fi

      - name: Build Debug APK
        run: gradle assembleDebug

      - name: Prepare Release APK Filename
        run: cp app/build/outputs/apk/debug/app-debug.apk QRBatch-AutoClick.apk

      - name: Upload APK Artifact
        uses: actions/upload-artifact@v4
        with:
          name: QRBatch-AutoClick-APK
          path: QRBatch-AutoClick.apk

  build-ios-ipa:
    runs-on: macos-latest
    timeout-minutes: 15
    steps:
      - name: Checkout source
        uses: actions/checkout@v4

      - name: Install XcodeGen
        run: brew install xcodegen

      - name: Generate Xcode Project
        working-directory: ios
        run: xcodegen generate

      - name: Build Unsigned iOS App & Custom Keyboard Extension
        working-directory: ios
        run: |
          xcodebuild \\
            -project QRBatchKeyboard.xcodeproj \\
            -scheme QRBatchKeyboard \\
            -configuration Release \\
            -sdk iphoneos \\
            -derivedDataPath build \\
            CODE_SIGNING_ALLOWED=NO \\
            CODE_SIGNING_REQUIRED=NO \\
            CODE_SIGN_IDENTITY="" \\
            AD_HOC_CODE_SIGNING_ALLOWED=YES \\
            build

      - name: Package QRBatch-iOS-Keyboard.ipa
        run: |
          APP_PATH="ios/build/Build/Products/Release-iphoneos/QRBatchKeyboard.app"
          test -d "\$APP_PATH"
          test -f "\$APP_PATH/Info.plist"
          ls -la "\$APP_PATH/PlugIns"
          rm -rf ipa_stage QRBatch-iOS-Keyboard.ipa
          mkdir -p ipa_stage/Payload
          cp -R "\$APP_PATH" ipa_stage/Payload/
          (cd ipa_stage && zip -qry ../QRBatch-iOS-Keyboard.ipa Payload)
          unzip -l QRBatch-iOS-Keyboard.ipa | grep -q "Payload/QRBatchKeyboard.app/Info.plist"
          ls -lh QRBatch-iOS-Keyboard.ipa

      - name: Upload iOS IPA Artifact
        uses: actions/upload-artifact@v4
        with:
          name: QRBatch-iOS-Keyboard-IPA
          path: QRBatch-iOS-Keyboard.ipa

  build-ios-ipa-fallback:
    runs-on: macos-15-intel
    needs: [build-ios-ipa]
    if: \${{ failure() }}
    timeout-minutes: 20
    steps:
      - name: Checkout source
        uses: actions/checkout@v4

      - name: Install XcodeGen
        run: brew install xcodegen

      - name: Generate Xcode Project
        working-directory: ios
        run: xcodegen generate

      - name: Build Unsigned iOS App & Custom Keyboard Extension (Intel Fallback)
        working-directory: ios
        run: |
          xcodebuild \\
            -project QRBatchKeyboard.xcodeproj \\
            -scheme QRBatchKeyboard \\
            -configuration Release \\
            -sdk iphoneos \\
            -derivedDataPath build \\
            CODE_SIGNING_ALLOWED=NO \\
            CODE_SIGNING_REQUIRED=NO \\
            CODE_SIGN_IDENTITY="" \\
            AD_HOC_CODE_SIGNING_ALLOWED=YES \\
            build

      - name: Package QRBatch-iOS-Keyboard.ipa
        run: |
          APP_PATH="ios/build/Build/Products/Release-iphoneos/QRBatchKeyboard.app"
          test -d "\$APP_PATH"
          test -f "\$APP_PATH/Info.plist"
          ls -la "\$APP_PATH/PlugIns"
          rm -rf ipa_stage QRBatch-iOS-Keyboard.ipa
          mkdir -p ipa_stage/Payload
          cp -R "\$APP_PATH" ipa_stage/Payload/
          (cd ipa_stage && zip -qry ../QRBatch-iOS-Keyboard.ipa Payload)
          unzip -l QRBatch-iOS-Keyboard.ipa | grep -q "Payload/QRBatchKeyboard.app/Info.plist"
          ls -lh QRBatch-iOS-Keyboard.ipa

      - name: Upload iOS IPA Artifact (Fallback)
        uses: actions/upload-artifact@v4
        with:
          name: QRBatch-iOS-Keyboard-IPA-Fallback
          path: QRBatch-iOS-Keyboard.ipa

  publish-release:
    runs-on: ubuntu-latest
    needs: [build-apk, build-ios-ipa, build-ios-ipa-fallback]
    if: \${{ always() && needs.build-apk.result == 'success' && (needs.build-ios-ipa.result == 'success' || needs.build-ios-ipa-fallback.result == 'success') }}
    steps:
      - name: Checkout source
        uses: actions/checkout@v4

      - name: Download Android APK Artifact
        uses: actions/download-artifact@v4
        with:
          name: QRBatch-AutoClick-APK
          path: release-assets

      - name: Download iOS IPA Artifact (Primary)
        if: \${{ needs.build-ios-ipa.result == 'success' }}
        uses: actions/download-artifact@v4
        with:
          name: QRBatch-iOS-Keyboard-IPA
          path: release-assets

      - name: Download iOS IPA Artifact (Fallback)
        if: \${{ needs.build-ios-ipa.result != 'success' && needs.build-ios-ipa-fallback.result == 'success' }}
        uses: actions/download-artifact@v4
        with:
          name: QRBatch-iOS-Keyboard-IPA-Fallback
          path: release-assets

      - name: Verify Release Assets
        run: |
          test -s release-assets/QRBatch-AutoClick.apk
          test -s release-assets/QRBatch-iOS-Keyboard.ipa
          unzip -l release-assets/QRBatch-iOS-Keyboard.ipa | grep -q "Payload/QRBatchKeyboard.app/Info.plist"
          ls -lh release-assets

      - name: Publish GitHub Release (APK + IPA Atomically)
        env:
          GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}
        run: |
          VERSION=\$(grep -oP 'versionName\\s*=\\s*"\\K[^"]+' app/build.gradle.kts || echo "${APK_TEMPLATE_VERSION_NAME}")
          TAG="v\$VERSION"
          if gh release view "\$TAG" >/dev/null 2>&1; then
            gh release upload "\$TAG" \\
              release-assets/QRBatch-AutoClick.apk \\
              release-assets/QRBatch-iOS-Keyboard.ipa \\
              --clobber
            gh release edit "\$TAG" --latest
          else
            gh release create "\$TAG" \\
              release-assets/QRBatch-AutoClick.apk \\
              release-assets/QRBatch-iOS-Keyboard.ipa \\
              --latest \\
              --title "QRBatch Auto Click \$TAG" \\
              --notes "Bản build tự động \$TAG hỗ trợ Android APK (đồng bộ Firebase, bàn phím bắn mã vạch) và iOS Keyboard IPA cho iPhone."
          fi
`;

  const readmeMd = `# QRBatch Auto Click v${APK_TEMPLATE_VERSION_NAME} (Android APK · Firebase + Tự động cập nhật)

Ứng dụng Android Auto Click không cần root (AccessibilityService + Floating Overlay + Firebase Firestore + Auto-Updater):
- Phiên bản: **v${APK_TEMPLATE_VERSION_NAME}** (versionCode ${APK_TEMPLATE_VERSION_CODE})
- Chu kỳ chạm mặc định: **${payload.i} ms** · Tổng lượt: **${payload.n}**
- Repo GitHub phát hành APK: \`${normalizedRepo}\`
- Mã kênh đồng bộ Firebase: \`${syncChannelId || '(nhập trong ứng dụng sau khi đăng nhập Google trên web)'}\`

## Tự động build & phát hành link tải .APK trực tiếp
1. Giải nén file zip này và đẩy lên repo GitHub **${normalizedRepo}** (chế độ Public).
2. GitHub Actions tự động biên dịch file \`QRBatch-AutoClick.apk\` và phát hành **GitHub Release \`v${APK_TEMPLATE_VERSION_NAME}\`**.
3. Sau ~2 phút, bấm trực tiếp nút **Tải trực tiếp file .APK** ngay trên web QRBatch (không cần đăng nhập GitHub hay giải nén).
4. Từ những bản sau, mỗi khi tăng \`versionName\` và đẩy lên GitHub, app đã cài trên điện thoại sẽ **tự động hiện thông báo cập nhật** và cho tải cài ngay trong app.
`;

  return [
    {
      path: 'app/src/main/java/com/qrbatch/autoclick/AppUpdater.kt',
      label: 'AppUpdater.kt',
      content: appUpdaterKt,
    },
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
      path: 'app/src/main/java/com/qrbatch/autoclick/QrAuthHelper.kt',
      label: 'QrAuthHelper.kt',
      content: qrAuthHelperKt,
    },
    {
      path: 'app/src/main/java/com/qrbatch/autoclick/QrScanActivity.kt',
      label: 'QrScanActivity.kt',
      content: qrScanActivityKt,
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
      path: 'app/src/main/java/com/qrbatch/autoclick/BarcodeQueueStore.kt',
      label: 'BarcodeQueueStore.kt',
      content: barcodeQueueStoreKt,
    },
    {
      path: 'app/src/main/java/com/qrbatch/autoclick/BarcodeImeService.kt',
      label: 'BarcodeImeService.kt',
      content: barcodeImeServiceKt,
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
      path: 'app/src/main/res/layout/view_qr_scanner.xml',
      label: 'view_qr_scanner.xml',
      content: viewQrScannerXml,
    },
    {
      path: 'app/src/main/res/layout/activity_qr_scan.xml',
      label: 'activity_qr_scan.xml',
      content: activityQrScanXml,
    },
    {
      path: 'app/src/main/res/xml/file_paths.xml',
      label: 'file_paths.xml',
      content: filePathsXml,
    },
    {
      path: 'app/src/main/res/xml/accessibility_service_config.xml',
      label: 'accessibility_service_config.xml',
      content: accessibilityConfigXml,
    },
    {
      path: 'app/src/main/res/xml/barcode_ime_method.xml',
      label: 'barcode_ime_method.xml',
      content: barcodeImeMethodXml,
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
      path: 'app/src/main/res/drawable/ic_qr_logo.xml',
      label: 'ic_qr_logo.xml',
      content: icQrLogoXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_bolt.xml',
      label: 'ic_bolt.xml',
      content: icBoltXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_dashboard.xml',
      label: 'ic_dashboard.xml',
      content: icDashboardXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_sessions.xml',
      label: 'ic_sessions.xml',
      content: icSessionsXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_qr_scanner.xml',
      label: 'ic_qr_scanner.xml',
      content: icQrScannerXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_sync.xml',
      label: 'ic_sync.xml',
      content: icSyncXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_accessibility.xml',
      label: 'ic_accessibility.xml',
      content: icAccessibilityXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_layers.xml',
      label: 'ic_layers.xml',
      content: icLayersXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_eye.xml',
      label: 'ic_eye.xml',
      content: icEyeXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_eye_off.xml',
      label: 'ic_eye_off.xml',
      content: icEyeOffXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_flash.xml',
      label: 'ic_flash.xml',
      content: icFlashXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_copy.xml',
      label: 'ic_copy.xml',
      content: icCopyXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_update.xml',
      label: 'ic_update.xml',
      content: icUpdateXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_logout.xml',
      label: 'ic_logout.xml',
      content: icLogoutXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_google_g.xml',
      label: 'ic_google_g.xml',
      content: icGoogleGXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_sun.xml',
      label: 'ic_sun.xml',
      content: icSunXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_moon.xml',
      label: 'ic_moon.xml',
      content: icMoonXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_kb_restart.xml',
      label: 'ic_kb_restart.xml',
      content: icKbRestartXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_kb_contrast.xml',
      label: 'ic_kb_contrast.xml',
      content: icKbContrastXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_kb_chevron_left.xml',
      label: 'ic_kb_chevron_left.xml',
      content: icKbChevronLeftXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_kb_chevron_right.xml',
      label: 'ic_kb_chevron_right.xml',
      content: icKbChevronRightXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_kb_play.xml',
      label: 'ic_kb_play.xml',
      content: icKbPlayXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_kb_pause.xml',
      label: 'ic_kb_pause.xml',
      content: icKbPauseXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_kb_return.xml',
      label: 'ic_kb_return.xml',
      content: icKbReturnXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_kb_schedule.xml',
      label: 'ic_kb_schedule.xml',
      content: icKbScheduleXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_kb_expand_more.xml',
      label: 'ic_kb_expand_more.xml',
      content: icKbExpandMoreXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_kb_backspace.xml',
      label: 'ic_kb_backspace.xml',
      content: icKbBackspaceXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_kb_newline.xml',
      label: 'ic_kb_newline.xml',
      content: icKbNewlineXml,
    },
    {
      path: 'app/src/main/res/drawable/ic_kb_globe.xml',
      label: 'ic_kb_globe.xml',
      content: icKbGlobeXml,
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
  syncChannelId = '',
  githubRepo = DEFAULT_APK_GITHUB_REPO
): Promise<void> {
  const zip = new JSZip();
  const rootFolder = zip.folder('QRBatch-AutoClick-Android');
  if (!rootFolder) return;

  const files = getAndroidProjectFiles(
    profile,
    effectiveIntervalMs,
    effectiveTotalClicks,
    syncChannelId,
    githubRepo
  );

  for (const file of files) {
    rootFolder.file(file.path, file.content);
  }
  rootFolder.file('app/qrbatch-debug.p12', FIXED_DEBUG_KEYSTORE_BASE64, {
    base64: true,
  });

  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `QRBatch-AutoClick-v${APK_TEMPLATE_VERSION_NAME}-Android.zip`;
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
