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
        <item name="colorPrimaryVariant">#1D4ED8</item>
        <item name="colorOnPrimary">#FFFFFF</item>
        <item name="android:statusBarColor">#0F172A</item>
        <item name="android:navigationBarColor">#0F172A</item>
        <item name="android:windowBackground">#0F172A</item>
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
        val statusMessage: String = ""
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
                if (assets != null) {
                    for (i in 0 until assets.length()) {
                        val asset = assets.optJSONObject(i) ?: continue
                        val name = asset.optString("name", "")
                        val dl = asset.optString("browser_download_url", "")
                        if (name.endsWith(".apk", ignoreCase = true) && dl.startsWith("https://")) {
                            apkUrl = dl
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
                        }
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

    fun downloadAndInstallApk(
        activity: Activity,
        apkUrl: String,
        onProgress: (Int) -> Unit,
        onFinished: (Boolean, String) -> Unit
    ) {
        if (!apkUrl.startsWith("https://")) {
            onFinished(false, "Liên kết APK không hợp lệ.")
            return
        }

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O &&
            !activity.packageManager.canRequestPackageInstalls()
        ) {
            Toast.makeText(
                activity,
                "Hãy bật “Cho phép từ nguồn này” để cài bản cập nhật APK.",
                Toast.LENGTH_LONG
            ).show()
            val intent = Intent(
                Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                Uri.parse("package:\${activity.packageName}")
            )
            activity.startActivity(intent)
            onFinished(false, "Cần cấp quyền cài đặt ứng dụng từ nguồn này rồi bấm cập nhật lại.")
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

                activeConn.inputStream.use { input ->
                    FileOutputStream(outFile).use { output ->
                        while (true) {
                            val read = input.read(buffer)
                            if (read <= 0) break
                            output.write(buffer, 0, read)
                            downloaded += read
                            if (totalBytes > 0) {
                                val pct = ((downloaded * 100) / totalBytes).toInt().coerceIn(0, 100)
                                if (pct != lastPct) {
                                    lastPct = pct
                                    mainHandler.post { onProgress(pct) }
                                }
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

                mainHandler.post {
                    try {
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
                        onFinished(true, "Đã tải xong bản cập nhật! Hãy bấm Cài đặt trên hộp thoại hệ thống.")
                    } catch (installErr: Exception) {
                        val errMsg = installErr.message ?: "Không mở được trình cài đặt."
                        onFinished(false, "Lỗi mở trình cài đặt: \$errMsg")
                    }
                }
            } catch (e: Exception) {
                val errMsg = e.message ?: "Không tải được tệp APK."
                mainHandler.post {
                    onFinished(false, "Tải cập nhật thất bại: \$errMsg")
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

            if (!forceApply && updateTime.isNotEmpty() && updateTime == lastSeen) {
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
        val channelId = getChannelId(appCtx)
        if (!QrAuthHelper.isValidChannelId(channelId)) {
            mainHandler.post {
                onResult(false, "App điện thoại chưa có Mã kênh đồng bộ hợp lệ.")
            }
            return
        }

        executor.execute {
            val res = performApproveWebQrLogin(
                sessionId = sessionId.trim(),
                channelId = channelId,
                accountLabel = accountLabel.trim().ifBlank { "QRBatch Mobile" }.take(80),
                apkRepo = apkRepo.trim().take(120)
            )
            mainHandler.post { onResult(res.first, res.second) }
        }
    }

    private fun performApproveWebQrLogin(
        sessionId: String,
        channelId: String,
        accountLabel: String,
        apkRepo: String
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
                    if (QrAuthHelper.isValidChannelId(existingChannel)) {
                        return EmailAuthResult(
                            success = true,
                            channelId = existingChannel,
                            apkRepo = existingRepo,
                            email = email,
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
    }

    override fun onBind(intent: Intent?): IBinder? = null

    override fun onDestroy() {
        isOverlayActive = false
        AutoClickAccessibilityService.instance?.stopClicking()
        AutoClickAccessibilityService.statusListener = null
        controlBar?.let { runCatching { windowManager.removeView(it) } }
        floatingBubble?.let { runCatching { windowManager.removeView(it) } }
        clearMarkers()
        super.onDestroy()
    }

    override fun onProgress(running: Boolean, completed: Int, total: Int) {
        val label = "\$completed/\$total"
        statusText?.text = label
        bubbleCounterBadge?.text = label
        statusDot?.background = makeCircleBg(if (running) "#10B981" else "#64748B")
        playPauseBtn?.apply {
            text = if (running) "❚❚ Dừng" else "▶ Chạy"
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
                svc.stopClicking()
            } else {
                syncMarkerCoordinates()
                svc.startClicking()
            }
        }
        playPauseBtn = toggleBtn

        val syncBtn = makeDockButton("↻", "#1E293B", "#93C5FD", minWidthDp = 30f, horizontalPadDp = 7f) {
            if (AutoClickAccessibilityService.instance?.isClicking() == true) return@makeDockButton
            FirebaseSyncClient.fetchLatest(this@FloatingControlService, forceApply = true) { res ->
                if (res.success) {
                    val label = "0/\${AutoClickConfig.current.totalCycles}"
                    statusText?.text = label
                    bubbleCounterBadge?.text = label
                    if (!FirebaseSyncClient.isKeepLocalPoints(this@FloatingControlService)) {
                        rebuildMarkers()
                    }
                    Toast.makeText(
                        this@FloatingControlService,
                        "Đã lấy Firebase: \${AutoClickConfig.current.intervalMs}ms · \${AutoClickConfig.current.totalCycles} lượt",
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

    data class QrAccountData(
        val channelId: String,
        val apkRepo: String = "",
        val accountLabel: String = "",
        val provider: String = "qr"
    )

    private val channelRegex = Regex("^[a-zA-Z0-9_-]{16,64}\$")
    private val webSessionRegex = Regex("^qrs_[a-zA-Z0-9_-]{20,60}\$")

    fun buildGoogleAuthUrl(): String {
        val base = DEFAULT_WEB_APP_URL.trim().trimEnd('/')
        return "\$base/?mobile_auth=google"
    }

    fun isValidChannelId(id: String): Boolean = channelRegex.matches(id.trim())

    fun isValidWebSessionId(id: String): Boolean = webSessionRegex.matches(id.trim())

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

        // 2. URI format: qrbatch://pair?c=...&r=...&n=...&provider=google
        if (text.startsWith("qrbatch://") || text.startsWith("http://") || text.startsWith("https://")) {
            return try {
                val uri = Uri.parse(text)
                val channel = (uri.getQueryParameter("c") ?: uri.getQueryParameter("channel") ?: "").trim()
                if (!isValidChannelId(channel)) return null
                val repo = (uri.getQueryParameter("r") ?: "").trim()
                val label = (uri.getQueryParameter("n") ?: "").trim().take(80)
                val provider = (uri.getQueryParameter("provider") ?: "qr").trim().lowercase()
                QrAccountData(
                    channelId = channel,
                    apkRepo = repo,
                    accountLabel = label,
                    provider = if (provider == "google") "google" else "qr"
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
                QrAccountData(
                    channelId = channel,
                    apkRepo = repo,
                    accountLabel = label,
                    provider = if (provider == "google") "google" else "qr"
                )
            } catch (_: Exception) {
                null
            }
        }

        return null
    }

    fun saveAccount(context: Context, data: QrAccountData) {
        FirebaseSyncClient.saveChannelId(context, data.channelId)
        if (data.apkRepo.contains("/")) {
            AppUpdater.saveGithubRepo(context, data.apkRepo)
        }
        val label = data.accountLabel.ifBlank { "Tài khoản QRBatch (\${data.channelId.take(10)})" }
        val normalizedProvider = when (data.provider.trim().lowercase()) {
            "google" -> "google"
            "password" -> "password"
            else -> "qr"
        }
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_LOGGED_IN, true)
            .putString(KEY_ACCOUNT_LABEL, label)
            .putString(KEY_AUTH_PROVIDER, normalizedProvider)
            .apply()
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
        context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            .edit()
            .putBoolean(KEY_LOGGED_IN, false)
            .remove(KEY_ACCOUNT_LABEL)
            .remove(KEY_AUTH_PROVIDER)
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
import android.content.ClipboardManager
import android.content.Intent
import android.content.res.ColorStateList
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
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.WindowInsetsControllerCompat
import com.journeyapps.barcodescanner.ScanContract
import com.journeyapps.barcodescanner.ScanOptions

class MainActivity : AppCompatActivity() {

    private data class Palette(
        val bg: String,
        val cardBg: String,
        val cardBorder: String,
        val inputBg: String,
        val inputBorder: String,
        val textPrimary: String,
        val textSecondary: String,
        val textMuted: String,
        val divider: String,
        val summaryBg: String,
        val summaryBorder: String,
        val summaryAccent: String,
        val pillIdleBg: String,
        val pillIdleText: String,
        val pillActiveBg: String,
        val pillActiveBorder: String,
        val btnSecBg: String,
        val btnSecBorder: String,
        val btnSecText: String,
        val btnSolidDarkBg: String,
        val btnSolidDarkBorder: String,
        val iconBtnBg: String,
        val iconBtnBorder: String,
        val iconBtnText: String,
        val syncOkBg: String,
        val syncOkBorder: String,
        val syncOkText: String,
        val warnBg: String,
        val warnBorder: String,
        val warnTitle: String,
        val warnText: String,
        val updateBg: String,
        val updateBorder: String,
        val updateTitle: String,
        val updateText: String,
        val bottomBarBg: String,
        val bottomBarBorder: String
    )

    private val darkPalette = Palette(
        bg = "#0F172A",
        cardBg = "#1E293B",
        cardBorder = "#334155",
        inputBg = "#0F172A",
        inputBorder = "#334155",
        textPrimary = "#F8FAFC",
        textSecondary = "#94A3B8",
        textMuted = "#64748B",
        divider = "#334155",
        summaryBg = "#172554",
        summaryBorder = "#1E3A8A",
        summaryAccent = "#60A5FA",
        pillIdleBg = "#334155",
        pillIdleText = "#CBD5E1",
        pillActiveBg = "#1D4ED8",
        pillActiveBorder = "#60A5FA",
        btnSecBg = "#334155",
        btnSecBorder = "#475569",
        btnSecText = "#E2E8F0",
        btnSolidDarkBg = "#020617",
        btnSolidDarkBorder = "#334155",
        iconBtnBg = "#1E293B",
        iconBtnBorder = "#334155",
        iconBtnText = "#CBD5E1",
        syncOkBg = "#064E3B",
        syncOkBorder = "#065F46",
        syncOkText = "#34D399",
        warnBg = "#451A03",
        warnBorder = "#92400E",
        warnTitle = "#FDE68A",
        warnText = "#FCD34D",
        updateBg = "#172554",
        updateBorder = "#2563EB",
        updateTitle = "#DBEAFE",
        updateText = "#93C5FD",
        bottomBarBg = "#0F172A",
        bottomBarBorder = "#1E293B"
    )

    private val lightPalette = Palette(
        bg = "#F1F5F9",
        cardBg = "#FFFFFF",
        cardBorder = "#E2E8F0",
        inputBg = "#F8FAFC",
        inputBorder = "#CBD5E1",
        textPrimary = "#0F172A",
        textSecondary = "#64748B",
        textMuted = "#94A3B8",
        divider = "#E2E8F0",
        summaryBg = "#EFF6FF",
        summaryBorder = "#BFDBFE",
        summaryAccent = "#1D4ED8",
        pillIdleBg = "#F1F5F9",
        pillIdleText = "#475569",
        pillActiveBg = "#1D4ED8",
        pillActiveBorder = "#60A5FA",
        btnSecBg = "#F1F5F9",
        btnSecBorder = "#CBD5E1",
        btnSecText = "#334155",
        btnSolidDarkBg = "#0F172A",
        btnSolidDarkBorder = "#0F172A",
        iconBtnBg = "#FFFFFF",
        iconBtnBorder = "#CBD5E1",
        iconBtnText = "#334155",
        syncOkBg = "#ECFDF5",
        syncOkBorder = "#A7F3D0",
        syncOkText = "#059669",
        warnBg = "#FFFBEB",
        warnBorder = "#FDE68A",
        warnTitle = "#92400E",
        warnText = "#78350F",
        updateBg = "#EFF6FF",
        updateBorder = "#93C5FD",
        updateTitle = "#1E3A8A",
        updateText = "#1E40AF",
        bottomBarBg = "#FFFFFF",
        bottomBarBorder = "#E2E8F0"
    )

    private lateinit var pal: Palette
    private var isDarkTheme = true

    private lateinit var headerSyncBadge: TextView
    private lateinit var permSummaryBadge: TextView
    private lateinit var permToggleText: TextView
    private lateinit var permDetailsContainer: LinearLayout
    private lateinit var overlayBadge: TextView
    private lateinit var accBadge: TextView

    private lateinit var summaryTimeValue: TextView
    private lateinit var summaryCountValue: TextView
    private lateinit var summaryPointValue: TextView
    private lateinit var pointsCountNumber: TextView

    private lateinit var firebaseStatusText: TextView
    private lateinit var rootFrame: FrameLayout
    private lateinit var mainDashboardContainer: LinearLayout
    private lateinit var autoClickScrollView: ScrollView
    private lateinit var accountSyncScrollView: ScrollView
    private lateinit var launchCtaWrapper: LinearLayout
    private lateinit var navAutoClickTab: LinearLayout
    private lateinit var navAccountTab: LinearLayout
    private lateinit var navAutoClickIcon: TextView
    private lateinit var navAutoClickLabel: TextView
    private lateinit var navAccountIcon: TextView
    private lateinit var navAccountLabel: TextView
    private var activeTabIndex = 0
    private var gateOverlay: FrameLayout? = null
    private var welcomeOverlay: LinearLayout? = null
    private lateinit var qrAccountStatusText: TextView
    private lateinit var scanQrLoginBtn: TextView
    private lateinit var logoutQrBtn: TextView
    private lateinit var launchBtn: TextView

    private lateinit var updateBannerCard: LinearLayout
    private lateinit var updateTitleText: TextView
    private lateinit var updateNotesText: TextView
    private lateinit var updateActionBtn: TextView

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
    private var permExpanded = false
    private var userToggledPerm = false
    private var pendingUpdate: AppUpdater.UpdateInfo? = null
    private var isDownloadingUpdate = false
    private var promptedVersionName: String = ""

    private val qrScanLauncher = registerForActivityResult(ScanContract()) { result ->
        val raw = result.contents?.trim().orEmpty()
        if (raw.isEmpty()) return@registerForActivityResult

        // Mobile app uses its square QR camera strictly to approve Web Login QR (qrbatch://weblogin?s=qrs_...)
        val webSessionId = QrAuthHelper.parseWebLoginSessionId(raw)
        if (webSessionId == null) {
            Toast.makeText(
                this,
                "Mã QR không phải mã đăng nhập Web QRBatch. Hãy mở tab Mã QR App trên trình duyệt máy tính.",
                Toast.LENGTH_LONG
            ).show()
            return@registerForActivityResult
        }

        if (!QrAuthHelper.isLoggedIn(this)) {
            AlertDialog.Builder(this)
                .setTitle("App điện thoại chưa đăng nhập")
                .setMessage(
                    "Vui lòng đăng nhập trên ứng dụng bằng Email/Mật khẩu hoặc Google trước khi quét mã QR cho Web."
                )
                .setPositiveButton("Đã hiểu", null)
                .show()
            return@registerForActivityResult
        }

        promptConfirmWebQrLogin(webSessionId)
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
        super.onCreate(savedInstanceState)

        val uiPrefs = getSharedPreferences("qrbatch_ui_prefs", MODE_PRIVATE)
        isDarkTheme = uiPrefs.getBoolean("is_dark_mode", true)
        pal = if (isDarkTheme) darkPalette else lightPalette

        window.statusBarColor = Color.parseColor(pal.bg)
        window.navigationBarColor = Color.parseColor(pal.bottomBarBg)
        WindowInsetsControllerCompat(window, window.decorView).apply {
            isAppearanceLightStatusBars = !isDarkTheme
            isAppearanceLightNavigationBars = !isDarkTheme
        }

        rootFrame = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor(pal.bg))
        }

        val rootLayout = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor(pal.bg))
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }
        mainDashboardContainer = rootLayout

        val pageHost = FrameLayout(this).apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

        autoClickScrollView = ScrollView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            isVerticalScrollBarEnabled = false
        }

        val content = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16f), dp(16f), dp(16f), dp(22f))
        }

        // ============================================================
        // HEADER SECTION (Matches pasted dark/light mobile mockup)
        // ============================================================
        val headerRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(16f) }
        }

        val headerLeft = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                rightMargin = dp(10f)
            }
        }

        val titleLine = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        titleLine.addView(TextView(this).apply {
            text = "QRBatch Auto Click"
            textSize = 21f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.textPrimary))
        })

        headerSyncBadge = TextView(this).apply {
            text = "● Đang chờ đồng bộ"
            textSize = 10.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.textSecondary))
            background = makeRoundedBg(pal.cardBg, 99f, pal.cardBorder)
            setPadding(dp(8f), dp(3f), dp(8f), dp(3f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(6f)
            }
            setOnClickListener { switchMainTab(1) }
        }

        val subtitleLine = TextView(this).apply {
            text = "Tự động chạm đồng bộ theo nhịp và số lượng của web QRBatch"
            textSize = 12f
            setTextColor(Color.parseColor(pal.textSecondary))
            setPadding(0, dp(4f), 0, 0)
            setLineSpacing(dp(2f).toFloat(), 1f)
        }

        val metaRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            )
        }
        metaRow.addView(headerSyncBadge)
        metaRow.addView(TextView(this).apply {
            text = "v\${AppUpdater.CURRENT_VERSION_NAME} · Cập nhật"
            textSize = 10.5f
            typeface = Typeface.MONOSPACE
            setTextColor(Color.parseColor(pal.summaryAccent))
            background = makeRoundedBg(pal.summaryBg, 99f, pal.summaryBorder)
            setPadding(dp(8f), dp(3f), dp(8f), dp(3f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                leftMargin = dp(6f)
                topMargin = dp(6f)
            }
            setOnClickListener { checkAppUpdate(manual = true) }
        })

        headerLeft.addView(titleLine)
        headerLeft.addView(subtitleLine)
        headerLeft.addView(metaRow)

        val headerActions = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.TOP
        }

        val themeBtn = makeHeaderIconBtn(if (isDarkTheme) "☀" else "☾") {
            saveInputsToConfig()
            uiPrefs.edit().putBoolean("is_dark_mode", !isDarkTheme).apply()
            recreate()
        }
        val helpBtn = makeHeaderIconBtn("?") {
            showHelpDialog()
        }.apply {
            val lp = layoutParams as LinearLayout.LayoutParams
            lp.leftMargin = dp(8f)
            layoutParams = lp
        }

        headerActions.addView(themeBtn)
        headerActions.addView(helpBtn)
        headerRow.addView(headerLeft)
        headerRow.addView(headerActions)
        content.addView(headerRow)

        // ============================================================
        // DYNAMIC UPDATE BANNER CARD (Hidden unless newer APK exists)
        // ============================================================
        updateBannerCard = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg(pal.updateBg, 16f, pal.updateBorder)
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
            setTextColor(Color.parseColor(pal.updateTitle))
        }
        updateNotesText = TextView(this).apply {
            textSize = 12f
            setTextColor(Color.parseColor(pal.updateText))
            setPadding(0, dp(4f), 0, dp(10f))
        }
        updateActionBtn = TextView(this).apply {
            text = "Tải & Cập nhật ngay"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            background = makeRoundedBg("#2563EB", 12f)
            setPadding(dp(14f), dp(11f), dp(14f), dp(11f))
            setOnClickListener { startApkUpdateDownload() }
        }
        updateBannerCard.addView(updateTitleText)
        updateBannerCard.addView(updateNotesText)
        updateBannerCard.addView(updateActionBtn)
        content.addView(updateBannerCard)

        // ============================================================
        // CARD 1: PERMISSIONS (Auto-collapses when both granted!)
        // ============================================================
        val permCard = makeCardContainer()
        val permHeaderRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setOnClickListener {
                userToggledPerm = true
                permExpanded = !permExpanded
                applyPermExpandedState()
            }
        }
        permHeaderRow.addView(TextView(this).apply {
            text = "1. Quyền hệ thống"
            textSize = 15f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.textPrimary))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        })
        permSummaryBadge = TextView(this).apply {
            text = "Cần cấp quyền"
            textSize = 11f
            typeface = Typeface.DEFAULT_BOLD
            setPadding(dp(8f), dp(3f), dp(8f), dp(3f))
        }
        permToggleText = TextView(this).apply {
            text = "▾"
            textSize = 14f
            setTextColor(Color.parseColor(pal.textSecondary))
            setPadding(dp(8f), 0, 0, 0)
        }
        permHeaderRow.addView(permSummaryBadge)
        permHeaderRow.addView(permToggleText)
        permCard.addView(permHeaderRow)

        permDetailsContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(0, dp(10f), 0, 0)
        }
        overlayBadge = makeStatusText()
        accBadge = makeStatusText()

        permDetailsContainer.addView(
            makePermissionRow("Hiển thị trên ứng dụng khác", overlayBadge, "Cấp quyền") {
                startActivity(
                    Intent(
                        Settings.ACTION_MANAGE_OVERLAY_PERMISSION,
                        Uri.parse("package:\$packageName")
                    )
                )
            }
        )
        permDetailsContainer.addView(makeDivider())
        permDetailsContainer.addView(
            makePermissionRow("Dịch vụ Trợ năng (Accessibility)", accBadge, "Bật ngay") {
                startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
            }
        )
        permDetailsContainer.addView(makeDivider())

        val restrictedBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg(pal.warnBg, 12f, pal.warnBorder)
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
            setTextColor(Color.parseColor(pal.warnTitle))
        })
        restrictedBox.addView(TextView(this).apply {
            text = "Bấm nút dưới → mở Thông tin ứng dụng → chạm (⋮) góc phải hoặc cuộn xuống cuối → bật “Cho phép cài đặt bị hạn chế”, rồi quay lại bật Trợ năng."
            textSize = 11.5f
            setTextColor(Color.parseColor(pal.warnText))
            setPadding(0, dp(4f), 0, dp(8f))
            setLineSpacing(dp(2f).toFloat(), 1f)
        })
        restrictedBox.addView(
            makeSecondaryButton("Mở Thông tin ứng dụng để mở khóa") {
                startActivity(
                    Intent(
                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:\$packageName")
                    )
                )
            }
        )
        permDetailsContainer.addView(restrictedBox)
        permCard.addView(permDetailsContainer)
        content.addView(permCard)

        // ============================================================
        // CARD 2: RHYTHM & CLICKS (Exact match to Section2_RhythmAndClicks)
        // ============================================================
        val timingCard = makeCardContainer()

        val timingHeader = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(12f) }
        }
        timingHeader.addView(TextView(this).apply {
            text = "2. Nhịp chạy & số lượt chạm"
            textSize = 15.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.textPrimary))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        })
        timingHeader.addView(TextView(this).apply {
            text = "Tự động tính"
            textSize = 10.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.summaryAccent))
            background = makeRoundedBg(pal.summaryBg, 99f, pal.summaryBorder)
            setPadding(dp(9f), dp(3f), dp(9f), dp(3f))
        })
        timingCard.addView(timingHeader)

        // 3-Column Summary Metric Strip
        val summaryStrip = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = makeRoundedBg(pal.summaryBg, 13f, pal.summaryBorder)
            setPadding(dp(8f), dp(10f), dp(8f), dp(10f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(14f) }
        }
        summaryTimeValue = makeSummaryMetricValue("21,0s")
        summaryCountValue = makeSummaryMetricValue("15 lượt")
        summaryPointValue = makeSummaryMetricValue("1 điểm")

        summaryStrip.addView(makeSummaryMetricCell("Ước tính", summaryTimeValue))
        summaryStrip.addView(makeVerticalDivider(pal.summaryBorder))
        summaryStrip.addView(makeSummaryMetricCell("Số lượt", summaryCountValue))
        summaryStrip.addView(makeVerticalDivider(pal.summaryBorder))
        summaryStrip.addView(makeSummaryMetricCell("Mục tiêu", summaryPointValue))
        timingCard.addView(summaryStrip)

        // Primary 2-column inputs (48dp height, bold 16sp)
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

        timingCard.addView(
            makeTwoColRow(
                makeFieldColumn("Chu kỳ chạm (ms)", intervalInput),
                makeFieldColumn("Tổng lượt chạm", totalInput)
            )
        )

        // 5 Quick Interval Pills (0.5s, 1s, 1.2s, 2s, 3s)
        val presetRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(10f)
                bottomMargin = dp(12f)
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
        timingCard.addView(presetRow)

        // Secondary 2-column inputs (Trễ khởi động & Lệch sau đổi QR)
        timingCard.addView(
            makeTwoColRow(
                makeFieldColumn("Trễ khởi động (ms)", delayInput),
                makeFieldColumn("Lệch sau đổi QR (ms)", offsetInput)
            )
        )

        timingCard.addView(makeDivider(topDp = 14f, bottomDp = 12f))

        // Target points stepper row
        val pointRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val pointLeft = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val pointTitleRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        pointTitleRow.addView(TextView(this).apply {
            text = "Số điểm chạm trên màn hình: "
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.textPrimary))
        })
        pointsCountNumber = TextView(this).apply {
            text = AutoClickConfig.current.points.size.toString()
            textSize = 14f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(Color.parseColor(pal.summaryAccent))
        }
        pointTitleRow.addView(pointsCountNumber)
        pointLeft.addView(pointTitleRow)
        pointLeft.addView(TextView(this).apply {
            text = "Mục tiêu gắn trực tiếp lên màn hình"
            textSize = 11f
            setTextColor(Color.parseColor(pal.textSecondary))
            setPadding(0, dp(2f), 0, 0)
        })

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
        timingCard.addView(pointRow)
        content.addView(timingCard)

        autoClickScrollView.addView(content)
        pageHost.addView(autoClickScrollView)

        // ============================================================
        // PAGE 2: DEDICATED ACCOUNT & WEB SYNC PAGE
        // ============================================================
        accountSyncScrollView = ScrollView(this).apply {
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
            isVerticalScrollBarEnabled = false
            visibility = View.GONE
        }

        val accountContent = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16f), dp(16f), dp(16f), dp(24f))
        }

        val accHeaderRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(16f) }
        }
        val accHeaderLeft = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                rightMargin = dp(10f)
            }
        }
        accHeaderLeft.addView(TextView(this).apply {
            text = "Tài khoản & Đồng bộ"
            textSize = 21f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.textPrimary))
        })
        accHeaderLeft.addView(TextView(this).apply {
            text = "Quét QR đăng nhập cho Web và quản lý đồng bộ Firebase"
            textSize = 12f
            setTextColor(Color.parseColor(pal.textSecondary))
            setPadding(0, dp(4f), 0, 0)
            setLineSpacing(dp(2f).toFloat(), 1f)
        })
        val accHeaderActions = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.TOP
        }
        val accThemeBtn = makeHeaderIconBtn(if (isDarkTheme) "☀" else "☾") {
            saveInputsToConfig()
            uiPrefs.edit().putBoolean("is_dark_mode", !isDarkTheme).apply()
            recreate()
        }
        val accHelpBtn = makeHeaderIconBtn("?") {
            showHelpDialog()
        }.apply {
            val lp = layoutParams as LinearLayout.LayoutParams
            lp.leftMargin = dp(8f)
            layoutParams = lp
        }
        accHeaderActions.addView(accThemeBtn)
        accHeaderActions.addView(accHelpBtn)
        accHeaderRow.addView(accHeaderLeft)
        accHeaderRow.addView(accHeaderActions)
        accountContent.addView(accHeaderRow)

        // Card A: Account & Web QR Login Approval
        val accountCard = makeCardContainer()
        accountCard.addView(TextView(this).apply {
            text = "1. Tài khoản & Đăng nhập Web"
            textSize = 15.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.textPrimary))
            setPadding(0, 0, 0, dp(4f))
        })

        qrAccountStatusText = TextView(this).apply {
            text = "Chưa đăng nhập tài khoản"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.summaryAccent))
            setPadding(0, 0, 0, dp(12f))
        }
        accountCard.addView(qrAccountStatusText)

        scanQrLoginBtn = TextView(this).apply {
            text = "Quét QR đăng nhập cho Web"
            textSize = 14f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            background = GradientDrawable(
                GradientDrawable.Orientation.LEFT_RIGHT,
                intArrayOf(Color.parseColor("#2563EB"), Color.parseColor("#1D4ED8"))
            ).apply { cornerRadius = dp(12f).toFloat() }
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(48f)
            ).apply { bottomMargin = dp(10f) }
            setOnClickListener { launchQrLoginScanner() }
        }
        accountCard.addView(scanQrLoginBtn)

        val googleCardBtn = makeGoogleSignInButton("Đổi sang tài khoản Google") {
            launchGoogleSignIn()
        }.apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(46f)
            ).apply { bottomMargin = dp(10f) }
        }
        accountCard.addView(googleCardBtn)

        logoutQrBtn = TextView(this).apply {
            text = "Đăng xuất tài khoản"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor("#F87171"))
            background = makeRoundedBg(pal.inputBg, 10f, "#7F1D1D")
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            visibility = View.GONE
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
        }
        accountCard.addView(logoutQrBtn)
        accountContent.addView(accountCard)

        // Card B: Live Firebase Cloud Sync
        val firebaseCard = makeCardContainer()
        firebaseCard.addView(TextView(this).apply {
            text = "2. Đồng bộ Firebase với Web"
            textSize = 15.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.textPrimary))
            setPadding(0, 0, 0, dp(4f))
        })

        firebaseStatusText = TextView(this).apply {
            text = "Đang chờ đồng bộ từ Firebase..."
            textSize = 12f
            setTextColor(Color.parseColor(pal.textSecondary))
            setPadding(0, 0, 0, dp(10f))
        }
        firebaseCard.addView(firebaseStatusText)

        firebaseCard.addView(TextView(this).apply {
            text = "Mã kênh đồng bộ Firebase (tự gắn theo tài khoản)"
            textSize = 11.5f
            setTextColor(Color.parseColor(pal.textSecondary))
            setPadding(0, 0, 0, dp(5f))
        })

        channelInput = EditText(this).apply {
            setText(FirebaseSyncClient.getChannelId(this@MainActivity))
            hint = "qrb_xxxxxxxxxxxxxxxxxxxx"
            textSize = 13f
            typeface = Typeface.MONOSPACE
            isSingleLine = true
            setTextColor(Color.parseColor(pal.textPrimary))
            setHintTextColor(Color.parseColor(pal.textMuted))
            background = makeRoundedBg(pal.inputBg, 12f, pal.inputBorder)
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            addTextChangedListener(object : TextWatcher {
                override fun beforeTextChanged(s: CharSequence?, start: Int, count: Int, after: Int) {}
                override fun onTextChanged(s: CharSequence?, start: Int, before: Int, count: Int) {}
                override fun afterTextChanged(s: Editable?) {
                    FirebaseSyncClient.saveChannelId(this@MainActivity, s?.toString().orEmpty())
                }
            })
        }
        firebaseCard.addView(channelInput)

        val checkTint = ColorStateList.valueOf(Color.parseColor("#3B82F6"))

        autoSyncCheck = CheckBox(this).apply {
            text = "Tự động lấy dữ liệu Firebase (mỗi 4 giây)"
            textSize = 12.5f
            setTextColor(Color.parseColor(pal.textPrimary))
            buttonTintList = checkTint
            isChecked = FirebaseSyncClient.isAutoSyncEnabled(this@MainActivity)
            setPadding(dp(4f), dp(8f), 0, dp(2f))
            setOnCheckedChangeListener { _, checked ->
                FirebaseSyncClient.setAutoSyncEnabled(this@MainActivity, checked)
                if (checked) {
                    triggerFirebaseSync(forceApply = false, showToast = false)
                }
            }
        }
        firebaseCard.addView(autoSyncCheck)

        keepPointsCheck = CheckBox(this).apply {
            text = "Giữ nguyên vị trí điểm chạm đã kéo trên máy"
            textSize = 12.5f
            setTextColor(Color.parseColor(pal.textSecondary))
            buttonTintList = checkTint
            isChecked = FirebaseSyncClient.isKeepLocalPoints(this@MainActivity)
            setPadding(dp(4f), dp(2f), 0, dp(8f))
            setOnCheckedChangeListener { _, checked ->
                FirebaseSyncClient.setKeepLocalPoints(this@MainActivity, checked)
            }
        }
        firebaseCard.addView(keepPointsCheck)

        val fetchFirebaseBtn = TextView(this).apply {
            text = "Lấy dữ liệu từ Firebase ngay"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            background = makeRoundedBg("#2563EB", 12f)
            setPadding(dp(12f), dp(11f), dp(12f), dp(11f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(4f) }
            setOnClickListener {
                FirebaseSyncClient.saveChannelId(this@MainActivity, channelInput.text.toString())
                triggerFirebaseSync(forceApply = true, showToast = true)
            }
        }
        firebaseCard.addView(fetchFirebaseBtn)
        accountContent.addView(firebaseCard)

        // Card C: Offline JSON Fallback Import
        val jsonCard = makeCardContainer()
        jsonCard.addView(TextView(this).apply {
            text = "3. Nhập cấu hình JSON dự phòng"
            textSize = 15.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.textPrimary))
            setPadding(0, 0, 0, dp(4f))
        })

        jsonCard.addView(TextView(this).apply {
            text = "Khi không có mạng, bấm “Chép JSON” trên trang Tài khoản & Đồng bộ của web QRBatch rồi dán vào đây để cập nhật ngay nhịp chạy và tổng lượt chạm."
            textSize = 12f
            setTextColor(Color.parseColor(pal.textSecondary))
            setLineSpacing(dp(2f).toFloat(), 1f)
            setPadding(0, 0, 0, dp(8f))
        })

        jsonPayloadInput = EditText(this).apply {
            hint = "{\\"i\\":1200,\\"n\\":15,...}"
            minLines = 3
            maxLines = 4
            gravity = Gravity.TOP or Gravity.START
            textSize = 12f
            typeface = Typeface.MONOSPACE
            setTextColor(Color.parseColor(pal.textPrimary))
            setHintTextColor(Color.parseColor(pal.textMuted))
            background = makeRoundedBg(pal.inputBg, 12f, pal.inputBorder)
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
        }
        jsonCard.addView(jsonPayloadInput)

        val jsonBtnRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(10f) }
        }

        val pasteBtn = makeSecondaryButton("Dán từ bộ nhớ tạm") {
            val cm = getSystemService(CLIPBOARD_SERVICE) as ClipboardManager
            val clipText = cm.primaryClip?.getItemAt(0)?.coerceToText(this)?.toString().orEmpty()
            if (clipText.isBlank()) {
                Toast.makeText(this, "Bộ nhớ tạm đang trống.", Toast.LENGTH_SHORT).show()
            } else {
                jsonPayloadInput.setText(clipText)
                Toast.makeText(this, "Đã dán JSON. Bấm “Áp dụng” để nạp.", Toast.LENGTH_SHORT).show()
            }
        }.apply {
            layoutParams = LinearLayout.LayoutParams(0, dp(44f), 1.15f)
        }

        val applyJsonBtn = TextView(this).apply {
            text = "Áp dụng"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            background = makeRoundedBg(pal.btnSolidDarkBg, 12f, pal.btnSolidDarkBorder)
            layoutParams = LinearLayout.LayoutParams(0, dp(44f), 0.85f).apply {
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
                        "Đã nạp \${AutoClickConfig.current.totalCycles} lượt, nhịp \${AutoClickConfig.current.intervalMs}ms!",
                        Toast.LENGTH_SHORT
                    ).show()
                } else {
                    Toast.makeText(this@MainActivity, "Lỗi định dạng JSON QRBatch.", Toast.LENGTH_SHORT).show()
                }
            }
        }

        jsonBtnRow.addView(pasteBtn)
        jsonBtnRow.addView(applyJsonBtn)
        jsonCard.addView(jsonBtnRow)
        accountContent.addView(jsonCard)

        accountSyncScrollView.addView(accountContent)
        pageHost.addView(accountSyncScrollView)

        // ============================================================
        // STICKY LAUNCH CTA (Shown on Auto Click page)
        // ============================================================
        launchCtaWrapper = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor(pal.bg))
            setPadding(dp(16f), dp(8f), dp(16f), dp(10f))
        }
        launchBtn = TextView(this).apply {
            textSize = 14.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            minimumHeight = dp(50f)
            setPadding(dp(16f), dp(13f), dp(16f), dp(13f))
            setOnClickListener { handleBottomCtaClick() }
        }
        launchCtaWrapper.addView(launchBtn)

        // ============================================================
        // 2-TAB BOTTOM NAVIGATION BAR (Auto Click | Tài khoản & Đồng bộ)
        // ============================================================
        val bottomNavContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor(pal.bottomBarBg))
            elevation = dp(10f).toFloat()
        }
        bottomNavContainer.addView(View(this).apply {
            setBackgroundColor(Color.parseColor(pal.bottomBarBorder))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(1f).coerceAtLeast(1)
            )
        })

        val navRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(8f), dp(6f), dp(8f), dp(10f))
        }

        navAutoClickIcon = TextView(this).apply {
            text = "⚡"
            textSize = 17f
            gravity = Gravity.CENTER
        }
        navAutoClickLabel = TextView(this).apply {
            text = "Auto Click"
            textSize = 11.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(0, dp(2f), 0, 0)
        }
        navAutoClickTab = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            minimumHeight = dp(48f)
            setPadding(dp(8f), dp(6f), dp(8f), dp(6f))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                rightMargin = dp(4f)
            }
            addView(navAutoClickIcon)
            addView(navAutoClickLabel)
            setOnClickListener { switchMainTab(0) }
        }

        navAccountIcon = TextView(this).apply {
            text = "☁"
            textSize = 17f
            gravity = Gravity.CENTER
        }
        navAccountLabel = TextView(this).apply {
            text = "Tài khoản & Đồng bộ"
            textSize = 11.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(0, dp(2f), 0, 0)
        }
        navAccountTab = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            minimumHeight = dp(48f)
            setPadding(dp(8f), dp(6f), dp(8f), dp(6f))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f).apply {
                leftMargin = dp(4f)
            }
            addView(navAccountIcon)
            addView(navAccountLabel)
            setOnClickListener { switchMainTab(1) }
        }

        navRow.addView(navAutoClickTab)
        navRow.addView(navAccountTab)
        bottomNavContainer.addView(navRow)

        rootLayout.addView(pageHost)
        rootLayout.addView(launchCtaWrapper)
        rootLayout.addView(bottomNavContainer)
        rootFrame.addView(rootLayout)
        setContentView(rootFrame)

        activeTabIndex = uiPrefs.getInt("active_tab_idx", 0)
        switchMainTab(activeTabIndex)

        updateSummaryPreview()
        refreshPermissionBadges()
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

    private fun switchMainTab(tabIndex: Int) {
        activeTabIndex = if (tabIndex == 1) 1 else 0
        getSharedPreferences("qrbatch_ui_prefs", MODE_PRIVATE)
            .edit()
            .putInt("active_tab_idx", activeTabIndex)
            .apply()

        val isAutoClick = activeTabIndex == 0
        autoClickScrollView.visibility = if (isAutoClick) View.VISIBLE else View.GONE
        accountSyncScrollView.visibility = if (isAutoClick) View.GONE else View.VISIBLE
        launchCtaWrapper.visibility = if (isAutoClick) View.VISIBLE else View.GONE

        if (isAutoClick) {
            navAutoClickTab.background = makeRoundedBg(pal.summaryBg, 12f, pal.summaryBorder)
            navAutoClickIcon.setTextColor(Color.parseColor(pal.summaryAccent))
            navAutoClickLabel.setTextColor(Color.parseColor(pal.summaryAccent))

            navAccountTab.background = null
            navAccountIcon.setTextColor(Color.parseColor(pal.textMuted))
            navAccountLabel.setTextColor(Color.parseColor(pal.textSecondary))
        } else {
            navAutoClickTab.background = null
            navAutoClickIcon.setTextColor(Color.parseColor(pal.textMuted))
            navAutoClickLabel.setTextColor(Color.parseColor(pal.textSecondary))

            navAccountTab.background = makeRoundedBg(pal.summaryBg, 12f, pal.summaryBorder)
            navAccountIcon.setTextColor(Color.parseColor(pal.summaryAccent))
            navAccountLabel.setTextColor(Color.parseColor(pal.summaryAccent))
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingAuthIntent(intent)
    }

    override fun onResume() {
        super.onResume()
        refreshPermissionBadges()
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
        if (rawUri.isEmpty() || !rawUri.startsWith("qrbatch://pair")) return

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

        // Clear consumed data so rotation/recreate doesn't re-trigger toast
        incomingIntent?.data = null
    }

    private fun launchGoogleSignIn() {
        try {
            val authUrl = QrAuthHelper.buildGoogleAuthUrl()
            val browserIntent = Intent(Intent.ACTION_VIEW, Uri.parse(authUrl))
            startActivity(browserIntent)
            Toast.makeText(
                this,
                "Đang mở trình duyệt để đăng nhập Google...",
                Toast.LENGTH_SHORT
            ).show()
        } catch (_: Exception) {
            Toast.makeText(
                this,
                "Không tìm thấy trình duyệt trên máy để mở đăng nhập Google.",
                Toast.LENGTH_LONG
            ).show()
        }
    }

    private fun launchQrLoginScanner() {
        val options = ScanOptions().apply {
            setCaptureActivity(QrScanActivity::class.java)
            setDesiredBarcodeFormats(ScanOptions.QR_CODE)
            setPrompt("Đưa mã QR vào khung hình vuông")
            setBeepEnabled(true)
            setOrientationLocked(true)
        }
        qrScanLauncher.launch(options)
    }

    private fun updateAccessGates() {
        val loggedIn = QrAuthHelper.isLoggedIn(this)
        val hasOverlay = Settings.canDrawOverlays(this)
        val hasAcc = isAccessibilityEnabled()

        if (loggedIn && hasOverlay && hasAcc) {
            gateOverlay?.let {
                rootFrame.removeView(it)
                gateOverlay = null
            }
            mainDashboardContainer.visibility = View.VISIBLE
            return
        }

        mainDashboardContainer.visibility = View.GONE
        val nextGate = if (!loggedIn) {
            buildLoginGateOverlay()
        } else {
            buildPermissionGateOverlay(hasOverlay, hasAcc)
        }

        gateOverlay?.let { rootFrame.removeView(it) }
        gateOverlay = nextGate

        // Keep welcomeOverlay on top if it is currently visible
        val welcomeIdx = welcomeOverlay?.let { rootFrame.indexOfChild(it) } ?: -1
        if (welcomeIdx >= 0) {
            rootFrame.addView(nextGate, welcomeIdx)
        } else {
            rootFrame.addView(nextGate)
        }
    }

    private fun buildLoginGateOverlay(): FrameLayout {
        val wrapper = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor(pal.bg))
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
            setPadding(dp(22f), dp(30f), dp(22f), dp(30f))
        }

        // Top Step Header + Theme toggle
        val topRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(20f) }
        }
        topRow.addView(TextView(this).apply {
            text = "BƯỚC 1 / 2 · ĐĂNG NHẬP BẮT BUỘC"
            textSize = 11.5f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(Color.parseColor(pal.summaryAccent))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        })
        topRow.addView(TextView(this).apply {
            text = "Giới thiệu"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.textSecondary))
            setPadding(dp(8f), dp(4f), dp(4f), dp(4f))
            setOnClickListener { showWelcomeScreen() }
        })
        col.addView(topRow)

        val card = makeCardContainer()

        val iconBadge = TextView(this).apply {
            text = "⊞"
            textSize = 28f
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            background = GradientDrawable(
                GradientDrawable.Orientation.BL_TR,
                intArrayOf(Color.parseColor("#2563EB"), Color.parseColor("#4F46E5"))
            ).apply { cornerRadius = dp(16f).toFloat() }
            layoutParams = LinearLayout.LayoutParams(dp(58f), dp(58f)).apply {
                bottomMargin = dp(16f)
            }
        }
        card.addView(iconBadge)

        card.addView(TextView(this).apply {
            text = "Đăng nhập QRBatch"
            textSize = 22f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.textPrimary))
        })

        card.addView(TextView(this).apply {
            text = "Đăng nhập bằng tài khoản Email & Mật khẩu hoặc Google để đồng bộ dữ liệu và sử dụng QRBatch Auto Click."
            textSize = 13f
            setTextColor(Color.parseColor(pal.textSecondary))
            setLineSpacing(dp(4f).toFloat(), 1f)
            setPadding(0, dp(8f), 0, dp(16f))
        })

        var isSignUpMode = false
        var isSubmitting = false

        // Segmented toggle: Đăng nhập / Đăng ký mới
        val modeRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            background = makeRoundedBg(pal.inputBg, 12f, pal.inputBorder)
            setPadding(dp(4f), dp(4f), dp(4f), dp(4f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(14f) }
        }
        val signInTabBtn = TextView(this).apply {
            text = "Đăng nhập"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(dp(8f), dp(9f), dp(8f), dp(9f))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val signUpTabBtn = TextView(this).apply {
            text = "Đăng ký mới"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setPadding(dp(8f), dp(9f), dp(8f), dp(9f))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        modeRow.addView(signInTabBtn)
        modeRow.addView(signUpTabBtn)
        card.addView(modeRow)

        card.addView(TextView(this).apply {
            text = "Email"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.textSecondary))
            setPadding(0, 0, 0, dp(6f))
        })

        val emailInput = EditText(this).apply {
            hint = "name@example.com"
            textSize = 14f
            isSingleLine = true
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_EMAIL_ADDRESS
            setTextColor(Color.parseColor(pal.textPrimary))
            setHintTextColor(Color.parseColor(pal.textMuted))
            background = makeRoundedBg(pal.inputBg, 12f, pal.inputBorder)
            setPadding(dp(12f), dp(11f), dp(12f), dp(11f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(10f) }
        }
        card.addView(emailInput)

        card.addView(TextView(this).apply {
            text = "Mật khẩu"
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.textSecondary))
            setPadding(0, 0, 0, dp(6f))
        })

        val passwordInput = EditText(this).apply {
            hint = "Nhập mật khẩu (tối thiểu 6 ký tự)"
            textSize = 14f
            isSingleLine = true
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
            setTextColor(Color.parseColor(pal.textPrimary))
            setHintTextColor(Color.parseColor(pal.textMuted))
            background = makeRoundedBg(pal.inputBg, 12f, pal.inputBorder)
            setPadding(dp(12f), dp(11f), dp(12f), dp(11f))
        }
        card.addView(passwordInput)

        val loginStatusText = TextView(this).apply {
            textSize = 12f
            setTextColor(Color.parseColor("#F87171"))
            setPadding(0, dp(8f), 0, 0)
            visibility = View.GONE
        }
        card.addView(loginStatusText)

        val emailSubmitBtn = TextView(this).apply {
            text = "Đăng nhập bằng Mật khẩu"
            textSize = 14.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            minimumHeight = dp(50f)
            background = GradientDrawable(
                GradientDrawable.Orientation.LEFT_RIGHT,
                intArrayOf(Color.parseColor("#2563EB"), Color.parseColor("#1D4ED8"))
            ).apply { cornerRadius = dp(14f).toFloat() }
            setPadding(dp(16f), dp(13f), dp(16f), dp(13f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(50f)
            ).apply { topMargin = dp(12f) }
        }
        card.addView(emailSubmitBtn)

        fun applyAuthModeUi() {
            if (isSignUpMode) {
                signInTabBtn.background = null
                signInTabBtn.setTextColor(Color.parseColor(pal.textSecondary))
                signUpTabBtn.background = makeRoundedBg("#2563EB", 9f)
                signUpTabBtn.setTextColor(Color.WHITE)
                emailSubmitBtn.text = if (isSubmitting) "Đang tạo tài khoản..." else "Tạo tài khoản & Đăng nhập"
            } else {
                signUpTabBtn.background = null
                signUpTabBtn.setTextColor(Color.parseColor(pal.textSecondary))
                signInTabBtn.background = makeRoundedBg("#2563EB", 9f)
                signInTabBtn.setTextColor(Color.WHITE)
                emailSubmitBtn.text = if (isSubmitting) "Đang xác thực..." else "Đăng nhập bằng Mật khẩu"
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
                loginStatusText.setTextColor(Color.parseColor("#F87171"))
                loginStatusText.visibility = View.VISIBLE
                return@setOnClickListener
            }
            if (passVal.length < 6) {
                loginStatusText.text = "Mật khẩu cần tối thiểu 6 ký tự."
                loginStatusText.setTextColor(Color.parseColor("#F87171"))
                loginStatusText.visibility = View.VISIBLE
                return@setOnClickListener
            }

            isSubmitting = true
            emailSubmitBtn.alpha = 0.7f
            applyAuthModeUi()
            loginStatusText.text = if (isSignUpMode) "Đang tạo tài khoản trên Firebase..." else "Đang xác thực tài khoản..."
            loginStatusText.setTextColor(Color.parseColor(pal.summaryAccent))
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
                            provider = "password"
                        )
                    )
                    channelInput.setText(res.channelId)
                    refreshQrAccountUi()
                    updateAccessGates()
                    Toast.makeText(
                        this@MainActivity,
                        "Đăng nhập thành công!",
                        Toast.LENGTH_SHORT
                    ).show()
                    triggerFirebaseSync(forceApply = true, showToast = false)
                } else {
                    loginStatusText.text = res.message
                    loginStatusText.setTextColor(Color.parseColor("#F87171"))
                    loginStatusText.visibility = View.VISIBLE
                }
            }
        }

        // Divider between Email/Password and Google
        val orRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply {
                topMargin = dp(18f)
                bottomMargin = dp(14f)
            }
        }
        orRow.addView(View(this).apply {
            setBackgroundColor(Color.parseColor(pal.divider))
            layoutParams = LinearLayout.LayoutParams(0, dp(1f), 1f)
        })
        orRow.addView(TextView(this).apply {
            text = "Hoặc"
            textSize = 11.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.textMuted))
            setPadding(dp(12f), 0, dp(12f), 0)
        })
        orRow.addView(View(this).apply {
            setBackgroundColor(Color.parseColor(pal.divider))
            layoutParams = LinearLayout.LayoutParams(0, dp(1f), 1f)
        })
        card.addView(orRow)

        val googleBtn = makeGoogleSignInButton("Đăng nhập bằng Google") {
            launchGoogleSignIn()
        }.apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(50f)
            )
        }
        card.addView(googleBtn)

        col.addView(card)
        scroll.addView(col)
        wrapper.addView(scroll)
        return wrapper
    }

    private fun buildPermissionGateOverlay(hasOverlay: Boolean, hasAcc: Boolean): FrameLayout {
        val wrapper = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor(pal.bg))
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
            setPadding(dp(22f), dp(28f), dp(22f), dp(28f))
        }

        val topRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(16f) }
        }
        topRow.addView(TextView(this).apply {
            text = "BƯỚC 2 / 2 · CẤP QUYỀN BẮT BUỘC"
            textSize = 11.5f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(Color.parseColor(pal.summaryAccent))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        })
        topRow.addView(TextView(this).apply {
            text = "Đăng xuất"
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor("#F87171"))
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
            setTextColor(Color.parseColor(pal.syncOkText))
            setPadding(0, 0, 0, dp(6f))
        })

        card.addView(TextView(this).apply {
            text = "Cấp đủ 2 quyền để vào ứng dụng"
            textSize = 20f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.textPrimary))
        })

        card.addView(TextView(this).apply {
            text = "QRBatch Auto Click cần 2 quyền hệ thống bên dưới để vẽ bảng điều khiển nổi và thực hiện thao tác chạm tự động. Sau khi bật đủ 2 quyền, ứng dụng sẽ tự động mở khóa."
            textSize = 12.5f
            setTextColor(Color.parseColor(pal.textSecondary))
            setLineSpacing(dp(4f).toFloat(), 1f)
            setPadding(0, dp(8f), 0, dp(16f))
        })

        // Permission 1: Overlay
        val ovBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg(
                if (hasOverlay) pal.syncOkBg else pal.inputBg,
                12f,
                if (hasOverlay) pal.syncOkBorder else pal.inputBorder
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
            setTextColor(Color.parseColor(if (hasOverlay) pal.syncOkText else pal.textPrimary))
        })
        ovBox.addView(TextView(this).apply {
            text = "Cho phép hiển thị thanh HUD nổi và các điểm chạm trên màn hình."
            textSize = 11.5f
            setTextColor(Color.parseColor(pal.textSecondary))
            setPadding(0, dp(3f), 0, if (hasOverlay) 0 else dp(10f))
        })
        if (!hasOverlay) {
            ovBox.addView(TextView(this).apply {
                text = "Mở cài đặt cấp quyền nổi →"
                textSize = 12.5f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                setTextColor(Color.WHITE)
                background = makeRoundedBg("#2563EB", 10f)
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
                if (hasAcc) pal.syncOkBg else pal.inputBg,
                12f,
                if (hasAcc) pal.syncOkBorder else pal.inputBorder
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
            setTextColor(Color.parseColor(if (hasAcc) pal.syncOkText else pal.textPrimary))
        })
        accBox.addView(TextView(this).apply {
            text = "Cho phép thực hiện chạm tự động không cần root máy."
            textSize = 11.5f
            setTextColor(Color.parseColor(pal.textSecondary))
            setPadding(0, dp(3f), 0, if (hasAcc) 0 else dp(10f))
        })
        if (!hasAcc) {
            accBox.addView(TextView(this).apply {
                text = "Mở cài đặt Trợ năng →"
                textSize = 12.5f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                setTextColor(Color.WHITE)
                background = makeRoundedBg("#2563EB", 10f)
                setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
                setOnClickListener {
                    startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
                }
            })
        }
        card.addView(accBox)

        // HyperOS / Android 13+ Restricted Settings Help Card
        val tipBox = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg(pal.warnBg, 12f, pal.warnBorder)
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(12f) }
        }
        tipBox.addView(TextView(this).apply {
            text = "Nếu Android báo “Quyền bị hạn chế” (Xiaomi/HyperOS):"
            textSize = 11.5f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.warnTitle))
        })
        tipBox.addView(TextView(this).apply {
            text = "Bấm nút bên dưới để mở Thông tin ứng dụng → kéo xuống hoặc bấm dấu ⋮ góc trên phải → chọn “Cho phép cài đặt bị hạn chế”, sau đó quay lại bật Trợ năng."
            textSize = 11f
            setTextColor(Color.parseColor(pal.warnText))
            setLineSpacing(dp(3f).toFloat(), 1f)
            setPadding(0, dp(4f), 0, dp(8f))
        })
        tipBox.addView(makeSecondaryButton("Mở Thông tin ứng dụng") {
            startActivity(
                Intent(
                    Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:\$packageName")
                )
            )
        })
        card.addView(tipBox)

        val recheckBtn = makeSecondaryButton("Kiểm tra lại quyền & Vào ứng dụng") {
            updateAccessGates()
            if (!Settings.canDrawOverlays(this@MainActivity) || !isAccessibilityEnabled()) {
                Toast.makeText(
                    this@MainActivity,
                    "Vui lòng bật đủ cả 2 quyền trên để tiếp tục.",
                    Toast.LENGTH_SHORT
                ).show()
            }
        }
        card.addView(recheckBtn)

        col.addView(card)
        scroll.addView(col)
        wrapper.addView(scroll)
        return wrapper
    }

    private fun promptConfirmWebQrLogin(sessionId: String) {
        val label = QrAuthHelper.getAccountLabel(this).ifBlank { "QRBatch Mobile" }
        val channel = FirebaseSyncClient.getChannelId(this)
        val repo = AppUpdater.getGithubRepo(this)

        AlertDialog.Builder(this)
            .setTitle("Xác nhận đăng nhập Web?")
            .setMessage(
                "Cho phép trình duyệt máy tính đăng nhập vào phiên QRBatch của bạn?\\n\\n" +
                    "Tài khoản: \$label\\n" +
                    "Kênh: \$channel"
            )
            .setPositiveButton("Xác nhận đăng nhập") { _, _ ->
                firebaseStatusText.text = "Đang xác nhận đăng nhập cho trình duyệt Web..."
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
        if (loggedIn && label.isNotBlank()) {
            val methodPrefix = when (provider) {
                "google" -> "Đã đăng nhập Google"
                "password" -> "Đã đăng nhập Email"
                else -> "Đã đăng nhập"
            }
            qrAccountStatusText.text = "\$methodPrefix: \$label — sẵn sàng quét QR đăng nhập cho Web"
            qrAccountStatusText.setTextColor(Color.parseColor(pal.syncOkText))
            scanQrLoginBtn.text = "Quét QR đăng nhập cho Web"
            logoutQrBtn.visibility = View.VISIBLE
        } else {
            qrAccountStatusText.text = "Chưa đăng nhập — vui lòng đăng nhập bằng Email/Mật khẩu hoặc Google"
            qrAccountStatusText.setTextColor(Color.parseColor(pal.summaryAccent))
            scanQrLoginBtn.text = "Quét QR đăng nhập cho Web"
            logoutQrBtn.visibility = View.GONE
        }
    }

    private fun showWelcomeScreen() {
        welcomeOverlay?.let { rootFrame.removeView(it) }

        class Slide(val step: String, val icon: String, val title: String, val desc: String)
        val slides = listOf(
            Slide(
                step = "01 / 04",
                icon = "⚡",
                title = "Chào mừng đến với\\nQRBatch Auto Click",
                desc = "Tự động chạm đồng bộ theo nhịp chạy mã QR và số lượng sản phẩm từ hệ thống web QRBatch, giúp kiểm kho và nhập hàng nhanh gấp nhiều lần."
            ),
            Slide(
                step = "02 / 04",
                icon = "⊞",
                title = "Quét QR trên App để\\nĐăng nhập Web ngay",
                desc = "Khi app điện thoại đã đăng nhập, bạn chỉ cần mở camera quét mã QR hiển thị trên trình duyệt Web và bấm Xác nhận — Web tự động đăng nhập tức thì."
            ),
            Slide(
                step = "03 / 04",
                icon = "◎",
                title = "Bảng nổi HUD &\\nBong bóng thông minh",
                desc = "Đặt nhiều điểm chạm trực tiếp lên màn hình, điều chỉnh chu kỳ theo mili-giây và thu gọn thanh điều khiển thành bong bóng nổi ⚡ gọn gàng."
            ),
            Slide(
                step = "04 / 04",
                icon = "↻",
                title = "Đồng bộ Firebase &\\nTự động cập nhật APK",
                desc = "Mọi thay đổi bảng Excel trên máy tính được đồng bộ thời gian thực về điện thoại, kèm thông báo tải và cài đặt phiên bản mới ngay trong app."
            )
        )

        var currentIdx = 0

        val overlay = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor(pal.bg))
            setPadding(dp(22f), dp(22f), dp(22f), dp(24f))
            isClickable = true
            isFocusable = true
            layoutParams = FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT,
                FrameLayout.LayoutParams.MATCH_PARENT
            )
        }

        // Top Skip Bar
        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        val stepLabel = TextView(this).apply {
            textSize = 12f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(Color.parseColor(pal.summaryAccent))
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
        }
        val skipBtn = TextView(this).apply {
            text = "Bỏ qua"
            textSize = 13f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.textSecondary))
            setPadding(dp(10f), dp(6f), dp(4f), dp(6f))
            setOnClickListener { dismissWelcomeScreen() }
        }
        topBar.addView(stepLabel)
        topBar.addView(skipBtn)
        overlay.addView(topBar)

        // Center Feature Card
        val centerArea = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                0,
                1f
            )
        }

        val iconCircle = TextView(this).apply {
            textSize = 36f
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            background = GradientDrawable(
                GradientDrawable.Orientation.BL_TR,
                intArrayOf(Color.parseColor("#2563EB"), Color.parseColor("#4F46E5"))
            ).apply {
                shape = GradientDrawable.OVAL
            }
            layoutParams = LinearLayout.LayoutParams(dp(84f), dp(84f)).apply {
                bottomMargin = dp(24f)
            }
        }

        val slideTitle = TextView(this).apply {
            textSize = 24f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(pal.textPrimary))
            setLineSpacing(dp(4f).toFloat(), 1f)
        }

        val slideDesc = TextView(this).apply {
            textSize = 14f
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(pal.textSecondary))
            setLineSpacing(dp(5f).toFloat(), 1f)
            setPadding(dp(8f), dp(14f), dp(8f), 0)
        }

        val dotsRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.WRAP_CONTENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { topMargin = dp(28f) }
        }
        val dotViews = List(slides.size) {
            View(this).apply {
                layoutParams = LinearLayout.LayoutParams(dp(8f), dp(8f)).apply {
                    leftMargin = dp(4f)
                    rightMargin = dp(4f)
                }
            }.also { dotsRow.addView(it) }
        }

        centerArea.addView(iconCircle)
        centerArea.addView(slideTitle)
        centerArea.addView(slideDesc)
        centerArea.addView(dotsRow)
        overlay.addView(centerArea)

        // Bottom Controls
        val bottomArea = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
        }

        val primaryCta = TextView(this).apply {
            textSize = 14.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.WHITE)
            minimumHeight = dp(50f)
            background = GradientDrawable(
                GradientDrawable.Orientation.LEFT_RIGHT,
                intArrayOf(Color.parseColor("#2563EB"), Color.parseColor("#1D4ED8"))
            ).apply { cornerRadius = dp(14f).toFloat() }
            setPadding(dp(16f), dp(13f), dp(16f), dp(13f))
        }

        val secondaryCta = makeSecondaryButton("Tiếp tục đến màn hình Đăng nhập") {
            dismissWelcomeScreen()
        }.apply {
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                dp(46f)
            ).apply { topMargin = dp(10f) }
        }

        fun renderSlide() {
            val s = slides[currentIdx]
            stepLabel.text = s.step
            iconCircle.text = s.icon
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
                v.background = makeRoundedBg(
                    if (active) "#2563EB" else pal.cardBorder,
                    99f
                )
            }

            if (currentIdx < slides.lastIndex) {
                primaryCta.text = "Tiếp theo →"
                primaryCta.setOnClickListener {
                    currentIdx++
                    renderSlide()
                }
                secondaryCta.visibility = View.GONE
            } else {
                val alreadyUnlocked = QrAuthHelper.isLoggedIn(this@MainActivity) &&
                    Settings.canDrawOverlays(this@MainActivity) &&
                    isAccessibilityEnabled()
                if (alreadyUnlocked) {
                    primaryCta.text = "Quay lại ứng dụng"
                    primaryCta.setOnClickListener { dismissWelcomeScreen() }
                    secondaryCta.visibility = View.GONE
                } else {
                    primaryCta.text = "Đăng nhập bằng Mật khẩu / Google"
                    primaryCta.setOnClickListener {
                        dismissWelcomeScreen()
                    }
                    secondaryCta.text = "Đăng nhập nhanh bằng Google"
                    secondaryCta.setOnClickListener {
                        dismissWelcomeScreen()
                        launchGoogleSignIn()
                    }
                    secondaryCta.visibility = View.VISIBLE
                }
            }
        }

        bottomArea.addView(primaryCta)
        bottomArea.addView(secondaryCta)
        overlay.addView(bottomArea)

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

    private fun showHelpDialog() {
        AlertDialog.Builder(this)
            .setTitle("Hướng dẫn nhanh QRBatch")
            .setMessage(
                "1. Đăng nhập tài khoản bằng Email/Mật khẩu hoặc Google và bật đủ 2 quyền (Hiển thị trên ứng dụng khác + Trợ năng).\\n\\n" +
                    "2. Sau khi đăng nhập, bạn có thể bấm “Quét QR đăng nhập cho Web” để quét mã QR trên trình duyệt máy tính và đăng nhập Web tức thì.\\n\\n" +
                    "3. Bấm “Bật bảng điều khiển nổi”, kéo chấm xanh vào nút cần bấm rồi nhấn ▶ Chạy. Bấm “Ẩn” trên thanh nổi để thu gọn thành bong bóng."
            )
            .setPositiveButton("Đã hiểu", null)
            .setNegativeButton("Xem lại giới thiệu") { _, _ ->
                showWelcomeScreen()
            }
            .setNeutralButton("Thông tin ứng dụng") { _, _ ->
                startActivity(
                    Intent(
                        Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                        Uri.parse("package:\$packageName")
                    )
                )
            }
            .show()
    }

    private fun handleBottomCtaClick() {
        if (FloatingControlService.isOverlayActive) {
            AlertDialog.Builder(this)
                .setTitle("Tắt bảng điều khiển nổi?")
                .setMessage("Bảng điều khiển nổi và các điểm nhấp tự động trên màn hình sẽ tạm dừng hoạt động.")
                .setNegativeButton("Hủy bỏ", null)
                .setPositiveButton("Tắt ngay") { _, _ ->
                    stopService(Intent(this, FloatingControlService::class.java))
                    launchBtn.postDelayed({ refreshOverlayButtonState() }, 160)
                    Toast.makeText(this, "Đã tắt bảng điều khiển nổi.", Toast.LENGTH_SHORT).show()
                }
                .show()
            return
        }

        if (!Settings.canDrawOverlays(this)) {
            permExpanded = true
            applyPermExpandedState()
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
                pendingUpdate = info
                updateTitleText.text = "Có phiên bản mới v\${info.latestVersion} (hiện tại v\${AppUpdater.CURRENT_VERSION_NAME})"
                updateNotesText.text = info.releaseNotes.ifBlank {
                    "Đã có bản APK mới trên GitHub Releases. Bấm nút dưới để tải và cài đặt trực tiếp."
                }
                updateBannerCard.visibility = View.VISIBLE

                if (manual || promptedVersionName != info.latestVersion) {
                    promptedVersionName = info.latestVersion
                    AlertDialog.Builder(this)
                        .setTitle("Có bản cập nhật mới v\${info.latestVersion}")
                        .setMessage(updateNotesText.text)
                        .setPositiveButton("Cập nhật ngay") { _, _ ->
                            startApkUpdateDownload()
                        }
                        .setNegativeButton("Để sau", null)
                        .show()
                }
            } else if (manual) {
                Toast.makeText(this, info.statusMessage, Toast.LENGTH_SHORT).show()
            }
        }
    }

    private fun startApkUpdateDownload() {
        val info = pendingUpdate ?: return
        if (isDownloadingUpdate) return
        isDownloadingUpdate = true
        updateActionBtn.text = "Đang tải bản v\${info.latestVersion}..."

        AppUpdater.downloadAndInstallApk(
            activity = this,
            apkUrl = info.downloadUrl,
            onProgress = { pct ->
                updateActionBtn.text = "Đang tải bản cập nhật... \$pct%"
            },
            onFinished = { ok, msg ->
                isDownloadingUpdate = false
                updateActionBtn.text = if (ok) "Mở cài đặt lại" else "Thử tải lại"
                Toast.makeText(this, msg, Toast.LENGTH_LONG).show()
                if (!ok && !isFinishing) {
                    AlertDialog.Builder(this)
                        .setTitle("Cập nhật trong app gặp lỗi")
                        .setMessage(
                            "\$msg\\n\\nMẹo: Nếu bạn đang nâng cấp từ bản cũ (< v1.8.1) bị khác chữ ký APK, hãy gỡ bản cũ 1 lần rồi tải cài bản mới bằng trình duyệt. Từ v1.8.1 trở đi chữ ký đã được cố định."
                        )
                        .setPositiveButton("Tải bằng trình duyệt") { _, _ ->
                            try {
                                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(info.downloadUrl)))
                            } catch (_: Exception) {
                                Toast.makeText(this, "Không mở được trình duyệt.", Toast.LENGTH_SHORT).show()
                            }
                        }
                        .setNeutralButton("Thử lại") { _, _ ->
                            startApkUpdateDownload()
                        }
                        .setNegativeButton("Đóng", null)
                        .show()
                }
            }
        )
    }

    private fun triggerFirebaseSync(forceApply: Boolean, showToast: Boolean) {
        if (forceApply) {
            firebaseStatusText.text = "Đang lấy dữ liệu từ Firebase..."
            firebaseStatusText.setTextColor(Color.parseColor(pal.summaryAccent))
        }
        FirebaseSyncClient.fetchLatest(this, forceApply) { res ->
            if (res.success) {
                if (res.changed) {
                    applyConfigToInputs()
                }
                val prodInfo = if (res.productCount > 0) " · \${res.productCount} mã SP" else ""
                firebaseStatusText.text = "\${res.message}\$prodInfo"
                firebaseStatusText.setTextColor(Color.parseColor(pal.syncOkText))

                headerSyncBadge.text = "● Đã đồng bộ hóa"
                headerSyncBadge.setTextColor(Color.parseColor(pal.syncOkText))
                headerSyncBadge.background = makeRoundedBg(pal.syncOkBg, 99f, pal.syncOkBorder)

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
                        "Đã cập nhật: \${AutoClickConfig.current.intervalMs}ms · \${AutoClickConfig.current.totalCycles} lượt",
                        Toast.LENGTH_SHORT
                    ).show()
                }
            } else {
                firebaseStatusText.text = res.message
                firebaseStatusText.setTextColor(Color.parseColor(pal.warnTitle))

                headerSyncBadge.text = "● Chờ đồng bộ"
                headerSyncBadge.setTextColor(Color.parseColor(pal.textSecondary))
                headerSyncBadge.background = makeRoundedBg(pal.cardBg, 99f, pal.cardBorder)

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

    private fun applyPermExpandedState() {
        permDetailsContainer.visibility = if (permExpanded) View.VISIBLE else View.GONE
        permToggleText.text = if (permExpanded) "▴" else "▾"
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

    private fun refreshPermissionBadges() {
        val hasOverlay = Settings.canDrawOverlays(this)
        val hasAcc = isAccessibilityEnabled()
        val allGranted = hasOverlay && hasAcc

        overlayBadge.text = if (hasOverlay) "Đã bật" else "Chưa bật"
        overlayBadge.setTextColor(Color.parseColor(if (hasOverlay) pal.syncOkText else pal.warnTitle))

        accBadge.text = if (hasAcc) "Đã bật" else "Chưa bật"
        accBadge.setTextColor(Color.parseColor(if (hasAcc) pal.syncOkText else pal.warnTitle))

        if (allGranted) {
            permSummaryBadge.text = "Đã sẵn sàng"
            permSummaryBadge.setTextColor(Color.parseColor(pal.syncOkText))
            permSummaryBadge.background = makeRoundedBg(pal.syncOkBg, 99f, pal.syncOkBorder)
        } else {
            permSummaryBadge.text = "Cần cấp quyền"
            permSummaryBadge.setTextColor(Color.parseColor(pal.warnTitle))
            permSummaryBadge.background = makeRoundedBg(pal.warnBg, 99f, pal.warnBorder)
        }

        if (!userToggledPerm) {
            permExpanded = !allGranted
        }
        applyPermExpandedState()
    }

    private fun refreshOverlayButtonState() {
        val active = FloatingControlService.isOverlayActive
        launchBtn.text = if (active) "⏻  Tắt bảng điều khiển nổi" else "▶  Bật bảng điều khiển nổi"
        val colors = if (active) {
            intArrayOf(Color.parseColor("#DC2626"), Color.parseColor("#E11D48"))
        } else {
            intArrayOf(Color.parseColor("#2563EB"), Color.parseColor("#1D4ED8"))
        }
        launchBtn.background = GradientDrawable(GradientDrawable.Orientation.LEFT_RIGHT, colors).apply {
            cornerRadius = dp(16f).toFloat()
        }
    }

    private fun updateSummaryPreview() {
        val interval = intervalInput.text.toString().toLongOrNull()?.coerceAtLeast(200L) ?: AutoClickConfig.current.intervalMs
        val total = totalInput.text.toString().toIntOrNull()?.coerceAtLeast(1) ?: AutoClickConfig.current.totalCycles
        val delay = delayInput.text.toString().toLongOrNull()?.coerceAtLeast(0L) ?: AutoClickConfig.current.startDelayMs
        val estSec = (interval * total + delay) / 1000.0
        val ptCount = AutoClickConfig.current.points.size

        summaryTimeValue.text = String.format("%.1fs", estSec).replace('.', ',')
        summaryCountValue.text = "\$total lượt"
        summaryPointValue.text = "\$ptCount điểm"
        pointsCountNumber.text = ptCount.toString()
        refreshPresetStyles(interval)
    }

    private fun refreshPresetStyles(selectedMs: Long) {
        speedPresetViews.forEach { (ms, view) ->
            val isSelected = ms == selectedMs
            view.background = makeRoundedBg(
                colorHex = if (isSelected) pal.pillActiveBg else pal.pillIdleBg,
                radiusDp = 11f,
                strokeHex = if (isSelected) pal.pillActiveBorder else null,
                strokeWidthDp = if (isSelected) 1.5f else 1f
            )
            view.setTextColor(Color.parseColor(if (isSelected) "#FFFFFF" else pal.pillIdleText))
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

    private fun makeCardContainer(): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            background = makeRoundedBg(pal.cardBg, 16f, pal.cardBorder)
            setPadding(dp(16f), dp(15f), dp(16f), dp(16f))
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT,
                LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(14f) }
        }
    }

    private fun makeHeaderIconBtn(symbol: String, onClick: () -> Unit): TextView {
        return TextView(this).apply {
            text = symbol
            textSize = 15f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(pal.iconBtnText))
            background = makeRoundedBg(pal.iconBtnBg, 12f, pal.iconBtnBorder)
            layoutParams = LinearLayout.LayoutParams(dp(38f), dp(38f))
            setOnClickListener { onClick() }
        }
    }

    private fun makeSummaryMetricValue(initial: String): TextView {
        return TextView(this).apply {
            text = initial
            textSize = 13.5f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(pal.summaryAccent))
        }
    }

    private fun makeSummaryMetricCell(label: String, valueView: TextView): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            addView(TextView(this@MainActivity).apply {
                text = label
                textSize = 10.5f
                gravity = Gravity.CENTER
                setTextColor(Color.parseColor(pal.textSecondary))
                setPadding(0, 0, 0, dp(2f))
            })
            addView(valueView)
        }
    }

    private fun makeVerticalDivider(colorHex: String): View {
        return View(this).apply {
            setBackgroundColor(Color.parseColor(colorHex))
            layoutParams = LinearLayout.LayoutParams(dp(1f).coerceAtLeast(1), dp(26f))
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
            setPadding(0, dp(5f), 0, dp(5f))
        }
        val left = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            addView(TextView(this@MainActivity).apply {
                text = title
                textSize = 13f
                setTextColor(Color.parseColor(pal.textPrimary))
            })
            addView(badge)
        }
        val actionBtn = TextView(this).apply {
            text = actionLabel
            textSize = 12f
            typeface = Typeface.DEFAULT_BOLD
            setTextColor(Color.parseColor(pal.summaryAccent))
            background = makeRoundedBg(pal.summaryBg, 10f, pal.summaryBorder)
            setPadding(dp(12f), dp(7f), dp(12f), dp(7f))
            setOnClickListener { onClick() }
        }
        row.addView(left)
        row.addView(actionBtn)
        return row
    }

    private fun makeDivider(topDp: Float = 6f, bottomDp: Float = 6f): View {
        return View(this).apply {
            setBackgroundColor(Color.parseColor(pal.divider))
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
            textSize = if (large) 16f else 14f
            typeface = Typeface.create(Typeface.MONOSPACE, Typeface.BOLD)
            setTextColor(Color.parseColor(pal.textPrimary))
            gravity = Gravity.END or Gravity.CENTER_VERTICAL
            background = makeRoundedBg(pal.inputBg, 12f, pal.inputBorder)
            minimumHeight = dp(if (large) 48f else 42f)
            setPadding(dp(12f), dp(8f), dp(12f), dp(8f))
        }
    }

    private fun makeFieldColumn(label: String, input: EditText): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, LinearLayout.LayoutParams.WRAP_CONTENT, 1f)
            addView(TextView(this@MainActivity).apply {
                text = label
                textSize = 11.5f
                setTextColor(Color.parseColor(pal.textSecondary))
                setPadding(0, 0, 0, dp(5f))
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
            setTextColor(Color.parseColor(pal.btnSecText))
            background = makeRoundedBg(pal.btnSecBg, 12f, pal.btnSecBorder)
            layoutParams = LinearLayout.LayoutParams(dp(38f), dp(38f)).apply {
                leftMargin = dp(8f)
            }
            setOnClickListener { onClick() }
        }
    }

    private fun makeSecondaryButton(label: String, onClick: () -> Unit): TextView {
        return TextView(this).apply {
            text = label
            textSize = 12.5f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.parseColor(pal.btnSecText))
            background = makeRoundedBg(pal.btnSecBg, 12f, pal.btnSecBorder)
            setPadding(dp(12f), dp(10f), dp(12f), dp(10f))
            setOnClickListener { onClick() }
        }
    }

    private fun makeGoogleSignInButton(label: String, onClick: () -> Unit): LinearLayout {
        return LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            background = makeRoundedBg("#FFFFFF", 14f, "#CBD5E1", 1.2f)
            setPadding(dp(16f), dp(10f), dp(16f), dp(10f))
            isClickable = true
            isFocusable = true
            setOnClickListener { onClick() }

            addView(TextView(this@MainActivity).apply {
                text = "G"
                textSize = 15f
                typeface = Typeface.DEFAULT_BOLD
                gravity = Gravity.CENTER
                setTextColor(Color.WHITE)
                background = GradientDrawable().apply {
                    shape = GradientDrawable.OVAL
                    setColor(Color.parseColor("#4285F4"))
                }
                layoutParams = LinearLayout.LayoutParams(dp(26f), dp(26f)).apply {
                    rightMargin = dp(10f)
                }
            })

            addView(TextView(this@MainActivity).apply {
                text = label
                textSize = 14f
                typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor("#0F172A"))
            })
        }
    }
}
`;

  const githubWorkflowYml = `name: Build & Publish QRBatch AutoClick APK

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

      - name: Publish GitHub Release for Direct Download & Auto-Update
        env:
          GH_TOKEN: \${{ secrets.GITHUB_TOKEN }}
        run: |
          VERSION=\$(grep -oP 'versionName\\s*=\\s*"\\K[^"]+' app/build.gradle.kts || echo "${APK_TEMPLATE_VERSION_NAME}")
          TAG="v\$VERSION"
          if gh release view "\$TAG" >/dev/null 2>&1; then
            gh release upload "\$TAG" QRBatch-AutoClick.apk --clobber
            gh release edit "\$TAG" --latest
          else
            gh release create "\$TAG" QRBatch-AutoClick.apk \\
              --latest \\
              --title "QRBatch Auto Click \$TAG" \\
              --notes "Bản build tự động \$TAG hỗ trợ đồng bộ Firebase, chữ ký cố định và tự động cập nhật trong ứng dụng."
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
