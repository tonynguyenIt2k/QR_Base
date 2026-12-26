import JSZip from 'jszip';
import { FIREBASE_PUBLIC_CONFIG } from '../firebase';
import {
  APK_TEMPLATE_VERSION_CODE,
  APK_TEMPLATE_VERSION_NAME,
  DEFAULT_APK_GITHUB_REPO,
  getCurrentWebAppUrl,
} from './githubRelease';
import { IOS_APP_ICON_PNG_BASE64 } from './iosAppIconBase64';

export interface IosSourceFile {
  path: string;
  label: string;
  content: string;
  encoding?: 'utf-8' | 'base64';
}

function escapeSwiftString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"');
}

export function getIosProjectFiles(
  syncChannelId = '',
  githubRepo = DEFAULT_APK_GITHUB_REPO
): IosSourceFile[] {
  const safeChannelId = escapeSwiftString(syncChannelId.trim());
  const safeRepo = escapeSwiftString(githubRepo.trim() || DEFAULT_APK_GITHUB_REPO);
  const safeWebAppUrl = escapeSwiftString(getCurrentWebAppUrl());
  const safeProjectId = escapeSwiftString(FIREBASE_PUBLIC_CONFIG.projectId);
  const safeDatabaseId = escapeSwiftString(
    FIREBASE_PUBLIC_CONFIG.firestoreDatabaseId
  );
  const safeApiKey = escapeSwiftString(FIREBASE_PUBLIC_CONFIG.apiKey);

  const projectYml = `name: QRBatchKeyboard
options:
  bundleIdPrefix: com.qrbatch
  deploymentTarget:
    iOS: "15.0"
  createIntermediateGroups: true

settings:
  base:
    SWIFT_VERSION: "5.0"
    TARGETED_DEVICE_FAMILY: "1,2"
    SUPPORTS_MACCATALYST: NO
    GENERATE_INFOPLIST_FILE: NO
    MARKETING_VERSION: "${APK_TEMPLATE_VERSION_NAME}"
    CURRENT_PROJECT_VERSION: "${APK_TEMPLATE_VERSION_CODE}"
    ENABLE_BITCODE: NO

targets:
  QRBatchKeyboard:
    type: application
    platform: iOS
    deploymentTarget: "15.0"
    sources:
      - path: App
        excludes:
          - "Info.plist"
          - "*.entitlements"
      - path: Shared
    settings:
      base:
        PRODUCT_BUNDLE_IDENTIFIER: com.qrbatch.keyboard
        PRODUCT_NAME: QRBatchKeyboard
        INFOPLIST_FILE: App/Info.plist
        CODE_SIGN_ENTITLEMENTS: App/QRBatchKeyboard.entitlements
        ASSETCATALOG_COMPILER_APPICON_NAME: AppIcon
    dependencies:
      - target: QRBatchKeyboardExtension
        embed: true

  QRBatchKeyboardExtension:
    type: app-extension
    platform: iOS
    deploymentTarget: "15.0"
    sources:
      - path: KeyboardExtension
        excludes:
          - "Info.plist"
          - "*.entitlements"
      - path: Shared
    settings:
      base:
        PRODUCT_BUNDLE_IDENTIFIER: com.qrbatch.keyboard.ext
        PRODUCT_NAME: QRBatchKeyboardExtension
        INFOPLIST_FILE: KeyboardExtension/Info.plist
        CODE_SIGN_ENTITLEMENTS: KeyboardExtension/QRBatchKeyboardExtension.entitlements
        APPLICATION_EXTENSION_API_ONLY: YES
        SKIP_INSTALL: YES
`;

  const appInfoPlist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleDevelopmentRegion</key>
    <string>vi</string>
    <key>CFBundleDisplayName</key>
    <string>QRBatch Scanner</string>
    <key>CFBundleExecutable</key>
    <string>$(EXECUTABLE_NAME)</string>
    <key>CFBundleIconName</key>
    <string>AppIcon</string>
    <key>CFBundleIdentifier</key>
    <string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
    <key>CFBundleInfoDictionaryVersion</key>
    <string>6.0</string>
    <key>CFBundleName</key>
    <string>$(PRODUCT_NAME)</string>
    <key>CFBundlePackageType</key>
    <string>APPL</string>
    <key>CFBundleShortVersionString</key>
    <string>${APK_TEMPLATE_VERSION_NAME}</string>
    <key>CFBundleURLTypes</key>
    <array>
        <dict>
            <key>CFBundleTypeRole</key>
            <string>Editor</string>
            <key>CFBundleURLName</key>
            <string>com.qrbatch.keyboard.auth</string>
            <key>CFBundleURLSchemes</key>
            <array>
                <string>qrbatch</string>
            </array>
        </dict>
    </array>
    <key>CFBundleVersion</key>
    <string>${APK_TEMPLATE_VERSION_CODE}</string>
    <key>LSApplicationQueriesSchemes</key>
    <array>
        <string>altstore</string>
        <string>sidestore</string>
        <string>apple-magnifier</string>
    </array>
    <key>LSRequiresIPhoneOS</key>
    <true/>
    <key>NSCameraUsageDescription</key>
    <string>Quét mã QR ghép nối kênh đồng bộ và phê duyệt đăng nhập Web QRBatch.</string>
    <key>UILaunchScreen</key>
    <dict/>
    <key>UISupportedInterfaceOrientations</key>
    <array>
        <string>UIInterfaceOrientationPortrait</string>
        <string>UIInterfaceOrientationLandscapeLeft</string>
        <string>UIInterfaceOrientationLandscapeRight</string>
    </array>
</dict>
</plist>
`;

  const appEntitlements = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>com.apple.security.application-groups</key>
    <array>
        <string>group.com.qrbatch.keyboard</string>
    </array>
</dict>
</plist>
`;

  const extInfoPlist = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>CFBundleDevelopmentRegion</key>
    <string>vi</string>
    <key>CFBundleDisplayName</key>
    <string>QRBatch Máy bắn mã</string>
    <key>CFBundleExecutable</key>
    <string>$(EXECUTABLE_NAME)</string>
    <key>CFBundleIdentifier</key>
    <string>$(PRODUCT_BUNDLE_IDENTIFIER)</string>
    <key>CFBundleInfoDictionaryVersion</key>
    <string>6.0</string>
    <key>CFBundleName</key>
    <string>$(PRODUCT_NAME)</string>
    <key>CFBundlePackageType</key>
    <string>XPC!</string>
    <key>CFBundleShortVersionString</key>
    <string>${APK_TEMPLATE_VERSION_NAME}</string>
    <key>CFBundleVersion</key>
    <string>${APK_TEMPLATE_VERSION_CODE}</string>
    <key>NSExtension</key>
    <dict>
        <key>NSExtensionAttributes</key>
        <dict>
            <key>IsASCIICapable</key>
            <true/>
            <key>PrefersRightToLeft</key>
            <false/>
            <key>PrimaryLanguage</key>
            <string>vi-VN</string>
            <key>RequestsOpenAccess</key>
            <true/>
        </dict>
        <key>NSExtensionPointIdentifier</key>
        <string>com.apple.keyboard-service</string>
        <key>NSExtensionPrincipalClass</key>
        <string>$(PRODUCT_MODULE_NAME).KeyboardViewController</string>
    </dict>
</dict>
</plist>
`;

  const extEntitlements = `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
    <key>com.apple.security.application-groups</key>
    <array>
        <string>group.com.qrbatch.keyboard</string>
    </array>
</dict>
</plist>
`;

  const assetsContentsJson = `{
  "info" : {
    "author" : "xcode",
    "version" : 1
  }
}
`;

  const appIconContentsJson = `{
  "images" : [
    {
      "filename" : "AppIcon.png",
      "idiom" : "universal",
      "platform" : "ios",
      "size" : "1024x1024"
    }
  ],
  "info" : {
    "author" : "xcode",
    "version" : 1
  }
}
`;

  const barcodeSharedStoreSwift = `import Foundation
import Security

struct ProductBarcodeItem: Codable, Equatable {
    let code: String
    let quantity: Int
    let name: String
}

struct ScanStepEntry: Equatable {
    let code: String
    let rawCode: String
    let name: String
    let seq: Int
    let totalForProduct: Int
}

struct QrAccountPayload: Equatable {
    let channelId: String
    let githubRepo: String
    let accountLabel: String
    let provider: String
    let ownerSecret: String
}

struct SessionJoinPayload: Equatable {
    let channelId: String
    let sessionId: String
    let sessionName: String
    let ownerName: String
    let githubRepo: String
}

private struct SharedBridgeSnapshot: Codable {
    var updatedAt: Double
    var channelId: String
    var itemsJson: String
    var itemsTruncated: Bool
    var rowStep: Int
    var qtyStep: Int
    var repeatByQty: Bool
    var formatMode: String
    var delimiter: String
    var signature: String
    var cursor: Int
    var intervalMs: Int
    var submitMode: String
    var themeMode: String
    var lastSyncTime: String
    var loggedIn: Bool
    var accountLabel: String
    var authProvider: String
    var githubRepo: String
    var joinedSessionActive: Bool
    var joinedSessionId: String
    var joinedSessionName: String
    var joinedSessionOwner: String
    var autoFireResumeUntil: Double
}

enum BarcodeSubmitMode: String, CaseIterable {
    case enter = "enter"
    case tab = "tab"
    case none = "none"

    var shortLabel: String {
        switch self {
        case .enter: return "Enter"
        case .tab: return "Tab"
        case .none: return "Enter"
        }
    }

    var isActive: Bool {
        return self != .none
    }

    var descriptionText: String {
        switch self {
        case .enter: return "Chế độ gửi: Tự động kèm Enter (\\n)"
        case .tab: return "Chế độ gửi: Tự động kèm Tab (\\t)"
        case .none: return "Chế độ gửi: Chỉ dán mã (tắt Enter)"
        }
    }
}

enum KeyboardThemeMode: String, CaseIterable {
    case system = "system"
    case light = "light"
    case dark = "dark"

    var label: String {
        switch self {
        case .system: return "Hệ thống"
        case .light: return "Sáng"
        case .dark: return "Tối"
        }
    }

    var symbolName: String {
        switch self {
        case .system: return "circle.lefthalf.filled"
        case .light: return "sun.max.fill"
        case .dark: return "moon.fill"
        }
    }

    var statusLabel: String {
        switch self {
        case .system: return "Giao diện: Tự động theo hệ thống"
        case .light: return "Giao diện: Chế độ Sáng"
        case .dark: return "Giao diện: Chế độ Tối"
        }
    }

    func next() -> KeyboardThemeMode {
        switch self {
        case .system: return .light
        case .light: return .dark
        case .dark: return .system
        }
    }
}

final class BarcodeSharedStore {
    static let shared = BarcodeSharedStore()

    static let appGroupId = "group.com.qrbatch.keyboard"
    static let defaultChannelId = "${safeChannelId}"
    static let defaultGithubRepo = "${safeRepo}"
    static let defaultWebAppUrl = "${safeWebAppUrl}"
    static let currentVersionName = "${APK_TEMPLATE_VERSION_NAME}"

    private let keyChannelId = "qrbatch_channel_id"
    private let keyItemsJson = "qrbatch_items_json"
    private let keyRowStep = "qrbatch_row_step"
    private let keyQtyStep = "qrbatch_qty_step"
    private let keyRepeatByQty = "qrbatch_repeat_by_qty"
    private let keyFormatMode = "qrbatch_format_mode"
    private let keyDelimiter = "qrbatch_delimiter"
    private let keySignature = "qrbatch_queue_signature"
    private let keyCursor = "qrbatch_cursor_index"
    private let keyIntervalMs = "qrbatch_fire_interval_ms"
    private let keySubmitMode = "qrbatch_submit_mode"
    private let keyThemeMode = "qrbatch_theme_mode"
    private let keyLastSyncTime = "qrbatch_last_sync_time"
    private let keyBridgeUpdatedAt = "qrbatch_bridge_updated_at"

    // Account & onboarding keys
    private let keyLoggedIn = "qrbatch_logged_in"
    private let keyAccountLabel = "qrbatch_account_label"
    private let keyAuthProvider = "qrbatch_auth_provider"
    private let keyGithubRepo = "qrbatch_github_repo"
    private let keyHasSeenWelcome = "qrbatch_has_seen_welcome"
    private let keyOwnerSecret = "qrbatch_owner_secret"

    // Joined shared check session keys
    private let keyPersonalChannelId = "qrbatch_personal_channel_id"
    private let keyPersonalGithubRepo = "qrbatch_personal_github_repo"
    private let keyJoinedSessionActive = "qrbatch_joined_session_active"
    private let keyJoinedSessionId = "qrbatch_joined_session_id"
    private let keyJoinedSessionName = "qrbatch_joined_session_name"
    private let keyJoinedSessionOwner = "qrbatch_joined_session_owner"

    private let keyAutoFireResumeUntil = "qrbatch_autofire_resume_until"

    private let keychainService = "com.qrbatch.keyboard.bridge"
    private let keychainAccount = "shared_state_v1"
    private let bridgeFileName = "qrbatch_shared_bridge_v1.json"
    private let localItemsFileName = "qrbatch_local_items_v1.json"

    private let resolvedAppGroupId: String?
    private let resolvedContainerURL: URL?
    private let keychainAccessGroups: [String]
    private var keychainBridgeWorking: Bool = false
    private let itemsLock = NSLock()
    private var cachedItems: [ProductBarcodeItem]? = nil

    private init() {
        let entitlements = Self.parseEmbeddedProvisioningEntitlements()
        let baseBundleId = Self.resolveBaseBundleId()

        // Discover Team ID from embedded.mobileprovision OR via Keychain default access group probe
        var teamPrefix = ""
        if let teamId = entitlements?["com.apple.developer.team-identifier"] as? String, !teamId.isEmpty {
            teamPrefix = teamId + "."
        } else if let appId = entitlements?["application-identifier"] as? String,
                  let dotIdx = appId.firstIndex(of: ".") {
            teamPrefix = String(appId[...dotIdx])
        }
        if teamPrefix.isEmpty, let probedPrefix = Self.probeKeychainTeamPrefix() {
            teamPrefix = probedPrefix
        }
        let cleanTeamId = teamPrefix.hasSuffix(".") ? String(teamPrefix.dropLast()) : teamPrefix

        // 1. Discover valid App Group container dynamically (supports AltStore, SideStore, ESign, Sideloadly, Xcode)
        var groupCandidates: [String] = []
        if let profileGroups = entitlements?["com.apple.security.application-groups"] as? [String] {
            for g in profileGroups where !g.isEmpty && !groupCandidates.contains(g) {
                groupCandidates.append(g)
            }
        }
        let derivedGroup = "group." + baseBundleId
        if !groupCandidates.contains(derivedGroup) {
            groupCandidates.append(derivedGroup)
        }
        if !cleanTeamId.isEmpty {
            let altGroup1 = "group." + baseBundleId + "." + cleanTeamId
            let altGroup2 = Self.appGroupId + "." + cleanTeamId
            if !groupCandidates.contains(altGroup1) { groupCandidates.append(altGroup1) }
            if !groupCandidates.contains(altGroup2) { groupCandidates.append(altGroup2) }
        }
        if !groupCandidates.contains(Self.appGroupId) {
            groupCandidates.append(Self.appGroupId)
        }

        var foundGroupId: String? = nil
        var foundContainerURL: URL? = nil
        for candidate in groupCandidates {
            if let url = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: candidate) {
                foundGroupId = candidate
                foundContainerURL = url
                break
            }
        }
        self.resolvedAppGroupId = foundGroupId
        self.resolvedContainerURL = foundContainerURL

        // 2. Discover shared Keychain Access Groups (works on signers that strip App Groups)
        var kcCandidates: [String] = []
        if let kcGroups = entitlements?["keychain-access-groups"] as? [String] {
            for entry in kcGroups {
                let clean = entry.trimmingCharacters(in: .whitespacesAndNewlines)
                if clean.hasSuffix(".*") {
                    let prefix = String(clean.dropLast())
                    let shared1 = prefix + "qrbatch.shared"
                    let shared2 = prefix + baseBundleId
                    if !kcCandidates.contains(shared1) { kcCandidates.append(shared1) }
                    if !kcCandidates.contains(shared2) { kcCandidates.append(shared2) }
                } else if !clean.isEmpty && !kcCandidates.contains(clean) {
                    kcCandidates.append(clean)
                }
            }
        }
        if !teamPrefix.isEmpty {
            let fallback1 = teamPrefix + "qrbatch.shared"
            let fallback2 = teamPrefix + baseBundleId
            if !kcCandidates.contains(fallback1) { kcCandidates.append(fallback1) }
            if !kcCandidates.contains(fallback2) { kcCandidates.append(fallback2) }
        }
        self.keychainAccessGroups = kcCandidates

        pullSharedBridge()
    }

    private static func probeKeychainTeamPrefix() -> String? {
        let probeService = "com.qrbatch.keyboard.teamprobe"
        let probeAccount = "probe"
        let query: [String: Any] = [
            kSecClass as String: kSecClassGenericPassword,
            kSecAttrService as String: probeService,
            kSecAttrAccount as String: probeAccount,
            kSecReturnAttributes as String: true,
            kSecMatchLimit as String: kSecMatchLimitOne
        ]
        var result: CFTypeRef?
        var status = SecItemCopyMatching(query as CFDictionary, &result)
        if status == errSecItemNotFound {
            let addQuery: [String: Any] = [
                kSecClass as String: kSecClassGenericPassword,
                kSecAttrService as String: probeService,
                kSecAttrAccount as String: probeAccount,
                kSecValueData as String: Data("1".utf8),
                kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlock,
                kSecReturnAttributes as String: true
            ]
            status = SecItemAdd(addQuery as CFDictionary, &result)
        }
        guard status == errSecSuccess,
              let attrs = result as? [String: Any],
              let accessGroup = attrs[kSecAttrAccessGroup as String] as? String,
              let dotIdx = accessGroup.firstIndex(of: ".") else {
            return nil
        }
        let prefix = String(accessGroup[...dotIdx])
        return prefix.count >= 6 ? prefix : nil
    }

    private static func resolveBaseBundleId() -> String {
        let rawId = Bundle.main.bundleIdentifier ?? "com.qrbatch.keyboard"
        if Bundle.main.bundleURL.pathExtension.lowercased() == "appex" {
            let parts = rawId.split(separator: ".")
            if parts.count > 1 {
                return parts.dropLast().joined(separator: ".")
            }
        }
        return rawId
    }

    private static func parseEmbeddedProvisioningEntitlements() -> [String: Any]? {
        guard let url = Bundle.main.url(forResource: "embedded", withExtension: "mobileprovision"),
              let data = try? Data(contentsOf: url),
              let startToken = "<plist".data(using: .utf8),
              let endToken = "</plist>".data(using: .utf8),
              let startRange = data.range(of: startToken),
              let endRange = data.range(of: endToken, options: [], in: startRange.lowerBound..<data.endIndex) else {
            return nil
        }
        let plistData = data.subdata(in: startRange.lowerBound..<endRange.upperBound)
        guard let root = try? PropertyListSerialization.propertyList(from: plistData, options: [], format: nil) as? [String: Any],
              let entitlements = root["Entitlements"] as? [String: Any] else {
            return nil
        }
        return entitlements
    }

    private func localItemsFileURL() -> URL? {
        guard let dir = FileManager.default.urls(for: .cachesDirectory, in: .userDomainMask).first else {
            return nil
        }
        return dir.appendingPathComponent(localItemsFileName)
    }

    func hasSharedContainer() -> Bool {
        return resolvedContainerURL != nil
    }

    func hasSharedBridge() -> Bool {
        return resolvedContainerURL != nil || keychainBridgeWorking
    }

    private var stores: [UserDefaults] {
        var list: [UserDefaults] = []
        if let activeGroup = resolvedAppGroupId,
           resolvedContainerURL != nil,
           let groupDefaults = UserDefaults(suiteName: activeGroup) {
            list.append(groupDefaults)
        }
        list.append(UserDefaults.standard)
        return list
    }

    private func readString(_ key: String) -> String? {
        for store in stores {
            if let value = store.string(forKey: key), !value.isEmpty {
                return value
            }
        }
        return nil
    }

    private func readBool(_ key: String) -> Bool {
        for store in stores {
            if store.object(forKey: key) != nil {
                return store.bool(forKey: key)
            }
        }
        return false
    }

    private func readInt(_ key: String, defaultValue: Int) -> Int {
        for store in stores {
            if store.object(forKey: key) != nil {
                return store.integer(forKey: key)
            }
        }
        return defaultValue
    }

    private func readDouble(_ key: String) -> Double {
        for store in stores {
            if store.object(forKey: key) != nil {
                return store.double(forKey: key)
            }
        }
        return 0
    }

    private func writeToAll(syncBridge: Bool = true, _ block: (UserDefaults) -> Void) {
        let nowTs = Date().timeIntervalSince1970
        for store in stores {
            block(store)
            if syncBridge {
                store.set(nowTs, forKey: keyBridgeUpdatedAt)
            }
            store.synchronize()
        }
        if syncBridge {
            pushSharedBridge(timestamp: nowTs)
        }
    }

    private func buildSnapshot(timestamp: Double, forKeychain: Bool) -> SharedBridgeSnapshot {
        let rawItems = readString(keyItemsJson) ?? ""
        let truncate = forKeychain && rawItems.utf8.count > 42000
        return SharedBridgeSnapshot(
            updatedAt: timestamp,
            channelId: readString(keyChannelId) ?? "",
            itemsJson: truncate ? "" : rawItems,
            itemsTruncated: truncate,
            rowStep: max(1, readInt(keyRowStep, defaultValue: 1)),
            qtyStep: max(1, readInt(keyQtyStep, defaultValue: 1)),
            repeatByQty: stores.first?.object(forKey: keyRepeatByQty) as? Bool ?? true,
            formatMode: readString(keyFormatMode) ?? "code_only",
            delimiter: readString(keyDelimiter) ?? "|",
            signature: readString(keySignature) ?? "",
            cursor: max(0, readInt(keyCursor, defaultValue: 0)),
            intervalMs: getFireIntervalMs(),
            submitMode: getSubmitMode().rawValue,
            themeMode: getThemeMode().rawValue,
            lastSyncTime: readString(keyLastSyncTime) ?? "",
            loggedIn: readBool(keyLoggedIn),
            accountLabel: readString(keyAccountLabel) ?? "",
            authProvider: readString(keyAuthProvider) ?? "qr",
            githubRepo: readString(keyGithubRepo) ?? "",
            joinedSessionActive: readBool(keyJoinedSessionActive),
            joinedSessionId: readString(keyJoinedSessionId) ?? "",
            joinedSessionName: readString(keyJoinedSessionName) ?? "",
            joinedSessionOwner: readString(keyJoinedSessionOwner) ?? "",
            autoFireResumeUntil: readDouble(keyAutoFireResumeUntil)
        )
    }

    func pushSharedBridge(timestamp: Double = Date().timeIntervalSince1970) {
        if let container = resolvedContainerURL {
            let fullSnapshot = buildSnapshot(timestamp: timestamp, forKeychain: false)
            if let data = try? JSONEncoder().encode(fullSnapshot) {
                let fileUrl = container.appendingPathComponent(bridgeFileName)
                try? data.write(to: fileUrl, options: [.atomic])
            }
        }
        if !keychainAccessGroups.isEmpty {
            let kcSnapshot = buildSnapshot(timestamp: timestamp, forKeychain: true)
            if let data = try? JSONEncoder().encode(kcSnapshot) {
                writeKeychainBridge(data)
            }
        }
    }

    func pullSharedBridge() {
        var candidates: [SharedBridgeSnapshot] = []
        if let container = resolvedContainerURL {
            let fileUrl = container.appendingPathComponent(bridgeFileName)
            if let data = try? Data(contentsOf: fileUrl),
               let snap = try? JSONDecoder().decode(SharedBridgeSnapshot.self, from: data) {
                candidates.append(snap)
            }
        }
        if !keychainAccessGroups.isEmpty,
           let data = readKeychainBridge(),
           let snap = try? JSONDecoder().decode(SharedBridgeSnapshot.self, from: data) {
            candidates.append(snap)
        }
        guard let best = candidates.max(by: { $0.updatedAt < $1.updatedAt }) else {
            return
        }

        let localTs = readDouble(keyBridgeUpdatedAt)
        let localChannel = readString(keyChannelId) ?? ""
        let localItems = readString(keyItemsJson) ?? ""
        let localSig = readString(keySignature) ?? ""

        let shouldHydrate =
            best.updatedAt > localTs + 0.001 ||
            (localChannel.isEmpty && !best.channelId.isEmpty) ||
            (localItems.isEmpty && !best.itemsJson.isEmpty)

        guard shouldHydrate else { return }

        if !best.itemsTruncated {
            if !best.itemsJson.isEmpty,
               let rawData = best.itemsJson.data(using: .utf8),
               let decoded = try? JSONDecoder().decode([ProductBarcodeItem].self, from: rawData) {
                itemsLock.lock()
                cachedItems = decoded
                itemsLock.unlock()
                if let fileUrl = localItemsFileURL() {
                    try? rawData.write(to: fileUrl, options: [.atomic])
                }
            } else {
                itemsLock.lock()
                cachedItems = []
                itemsLock.unlock()
                if let fileUrl = localItemsFileURL() {
                    try? FileManager.default.removeItem(at: fileUrl)
                }
            }
        } else if best.channelId != localChannel || (!best.signature.isEmpty && best.signature != localSig) {
            itemsLock.lock()
            cachedItems = []
            itemsLock.unlock()
            if let fileUrl = localItemsFileURL() {
                try? FileManager.default.removeItem(at: fileUrl)
            }
        }

        writeToAll(syncBridge: false) { store in
            store.set(best.updatedAt, forKey: keyBridgeUpdatedAt)
            if !best.channelId.isEmpty {
                store.set(best.channelId, forKey: keyChannelId)
            } else if !best.loggedIn {
                store.removeObject(forKey: keyChannelId)
            }

            if !best.itemsTruncated {
                if !best.itemsJson.isEmpty {
                    store.set(best.itemsJson, forKey: keyItemsJson)
                } else {
                    store.removeObject(forKey: keyItemsJson)
                }
            } else if best.channelId != localChannel || (!best.signature.isEmpty && best.signature != localSig) {
                store.removeObject(forKey: keyItemsJson)
            }

            store.set(max(1, best.rowStep), forKey: keyRowStep)
            store.set(max(1, best.qtyStep), forKey: keyQtyStep)
            store.set(best.repeatByQty, forKey: keyRepeatByQty)
            store.set(best.formatMode.isEmpty ? "code_only" : best.formatMode, forKey: keyFormatMode)
            store.set(best.delimiter.isEmpty ? "|" : best.delimiter, forKey: keyDelimiter)
            if !best.signature.isEmpty {
                store.set(best.signature, forKey: keySignature)
            } else if !best.itemsTruncated {
                store.removeObject(forKey: keySignature)
            }
            store.set(max(0, best.cursor), forKey: keyCursor)
            if best.intervalMs >= 150 {
                store.set(min(10000, best.intervalMs), forKey: keyIntervalMs)
            }
            if !best.submitMode.isEmpty {
                store.set(best.submitMode, forKey: keySubmitMode)
            }
            if !best.themeMode.isEmpty {
                store.set(best.themeMode, forKey: keyThemeMode)
            }
            if !best.lastSyncTime.isEmpty {
                store.set(best.lastSyncTime, forKey: keyLastSyncTime)
            }
            store.set(best.loggedIn, forKey: keyLoggedIn)
            if !best.accountLabel.isEmpty {
                store.set(best.accountLabel, forKey: keyAccountLabel)
            } else if !best.loggedIn {
                store.removeObject(forKey: keyAccountLabel)
            }
            if !best.authProvider.isEmpty {
                store.set(best.authProvider, forKey: keyAuthProvider)
            }
            if best.githubRepo.contains("/") {
                store.set(best.githubRepo, forKey: keyGithubRepo)
            }
            store.set(best.joinedSessionActive, forKey: keyJoinedSessionActive)
            if !best.joinedSessionId.isEmpty {
                store.set(best.joinedSessionId, forKey: keyJoinedSessionId)
            } else {
                store.removeObject(forKey: keyJoinedSessionId)
            }
            if !best.joinedSessionName.isEmpty {
                store.set(best.joinedSessionName, forKey: keyJoinedSessionName)
            } else {
                store.removeObject(forKey: keyJoinedSessionName)
            }
            if !best.joinedSessionOwner.isEmpty {
                store.set(best.joinedSessionOwner, forKey: keyJoinedSessionOwner)
            } else {
                store.removeObject(forKey: keyJoinedSessionOwner)
            }
            store.set(best.autoFireResumeUntil, forKey: keyAutoFireResumeUntil)
        }
    }

    private func writeKeychainBridge(_ data: Data) {
        for group in keychainAccessGroups {
            let baseQuery: [String: Any] = [
                kSecClass as String: kSecClassGenericPassword,
                kSecAttrService as String: keychainService,
                kSecAttrAccount as String: keychainAccount,
                kSecAttrAccessGroup as String: group
            ]
            var addQuery = baseQuery
            addQuery[kSecValueData as String] = data
            addQuery[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlock

            var status = SecItemAdd(addQuery as CFDictionary, nil)
            if status == errSecDuplicateItem {
                let attrs: [String: Any] = [
                    kSecValueData as String: data,
                    kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlock
                ]
                status = SecItemUpdate(baseQuery as CFDictionary, attrs as CFDictionary)
            }
            if status == errSecSuccess {
                keychainBridgeWorking = true
                return
            }
        }
    }

    private func readKeychainBridge() -> Data? {
        for group in keychainAccessGroups {
            let query: [String: Any] = [
                kSecClass as String: kSecClassGenericPassword,
                kSecAttrService as String: keychainService,
                kSecAttrAccount as String: keychainAccount,
                kSecAttrAccessGroup as String: group,
                kSecReturnData as String: true,
                kSecMatchLimit as String: kSecMatchLimitOne
            ]
            var item: CFTypeRef?
            let status = SecItemCopyMatching(query as CFDictionary, &item)
            if status == errSecSuccess {
                keychainBridgeWorking = true
                if let data = item as? Data {
                    return data
                }
            } else if status == errSecItemNotFound {
                keychainBridgeWorking = true
            }
        }
        return nil
    }

    private func cleanQueryText(_ raw: String?) -> String {
        return (raw ?? "")
            .replacingOccurrences(of: "+", with: " ")
            .trimmingCharacters(in: .whitespacesAndNewlines)
    }

    func isValidChannelId(_ raw: String) -> Bool {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.count >= 16, trimmed.count <= 64 else { return false }
        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")
        return trimmed.unicodeScalars.allSatisfy { allowed.contains($0) }
    }

    func isValidWebSessionId(_ raw: String) -> Bool {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.hasPrefix("qrs_"), trimmed.count >= 24, trimmed.count <= 64 else { return false }
        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")
        return trimmed.unicodeScalars.allSatisfy { allowed.contains($0) }
    }

    func isValidOwnerSecret(_ raw: String) -> Bool {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.hasPrefix("own_"), trimmed.count >= 28, trimmed.count <= 64 else { return false }
        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")
        return trimmed.unicodeScalars.allSatisfy { allowed.contains($0) }
    }

    func isValidCheckSessionId(_ raw: String) -> Bool {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.hasPrefix("chk_"), trimmed.count >= 22, trimmed.count <= 52 else { return false }
        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")
        return trimmed.unicodeScalars.allSatisfy { allowed.contains($0) }
    }

    func generateOwnerSecret() -> String {
        let chars = Array("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")
        var out = "own_"
        for _ in 0..<32 {
            out.append(chars[Int.random(in: 0..<chars.count)])
        }
        return out
    }

    func getOwnerSecret() -> String {
        let saved = (readString(keyOwnerSecret) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return isValidOwnerSecret(saved) ? saved : ""
    }

    func getOrCreateOwnerSecret() -> String {
        let existing = getOwnerSecret()
        if isValidOwnerSecret(existing) { return existing }
        let fresh = generateOwnerSecret()
        writeToAll { $0.set(fresh, forKey: keyOwnerSecret) }
        return fresh
    }

    func getJoinedSessionId() -> String {
        let saved = (readString(keyJoinedSessionId) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        return isValidCheckSessionId(saved) ? saved : ""
    }

    func parseSessionJoinPayload(from raw: String) -> SessionJoinPayload? {
        let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty, text.lowercased().hasPrefix("qrbatch://join") else { return nil }
        guard let comps = URLComponents(string: text), let items = comps.queryItems else { return nil }
        var foundChannel: String?
        for name in ["c", "channel", "channelId"] {
            if let val = items.first(where: { $0.name == name })?.value?.trimmingCharacters(in: .whitespacesAndNewlines),
               isValidChannelId(val) {
                foundChannel = val
                break
            }
        }
        guard let ch = foundChannel else { return nil }
        let rawSid = items.first(where: { $0.name == "sid" })?.value?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        let sid = isValidCheckSessionId(rawSid) ? rawSid : ""
        let rawName = cleanQueryText(items.first(where: { $0.name == "s" })?.value)
        let sessionName = rawName.isEmpty ? "Phiên kiểm chung" : String(rawName.prefix(60))
        let ownerName = String(cleanQueryText(items.first(where: { $0.name == "o" })?.value).prefix(60))
        let repo = items.first(where: { $0.name == "r" })?.value?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
        return SessionJoinPayload(channelId: ch, sessionId: sid, sessionName: sessionName, ownerName: ownerName, githubRepo: repo)
    }

    func parseWebLoginSessionId(from raw: String) -> String? {
        let text = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !text.isEmpty else { return nil }
        if isValidWebSessionId(text) { return text }
        if text.hasPrefix("qrbatch://weblogin") || text.contains("weblogin") {
            if let comps = URLComponents(string: text), let items = comps.queryItems {
                for name in ["s", "session"] {
                    if let val = items.first(where: { $0.name == name })?.value?.trimmingCharacters(in: .whitespacesAndNewlines),
                       isValidWebSessionId(val) {
                        return val
                    }
                }
            }
        }
        return nil
    }

    func parseQrPayload(from raw: String) -> QrAccountPayload? {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }

        if isValidChannelId(trimmed) {
            return QrAccountPayload(channelId: trimmed, githubRepo: "", accountLabel: "", provider: "qr", ownerSecret: "")
        }

        if let comps = URLComponents(string: trimmed), let items = comps.queryItems {
            var foundChannel: String?
            for name in ["c", "channel", "channelId"] {
                if let val = items.first(where: { $0.name == name })?.value?.trimmingCharacters(in: .whitespacesAndNewlines),
                   isValidChannelId(val) {
                    foundChannel = val
                    break
                }
            }
            if let ch = foundChannel {
                let repo = items.first(where: { $0.name == "r" })?.value?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
                let label = cleanQueryText(items.first(where: { $0.name == "n" })?.value)
                let rawProv = (items.first(where: { $0.name == "provider" })?.value ?? "qr").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
                let prov = (rawProv == "google") ? "google" : "qr"
                let rawKey = (items.first(where: { $0.name == "k" })?.value ?? items.first(where: { $0.name == "ownerSecret" })?.value ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                let secret = isValidOwnerSecret(rawKey) ? rawKey : ""
                return QrAccountPayload(channelId: ch, githubRepo: repo, accountLabel: String(label.prefix(80)), provider: prov, ownerSecret: secret)
            }
        }

        if trimmed.hasPrefix("{"), let data = trimmed.data(using: .utf8),
           let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            var foundChannel: String?
            for key in ["c", "channelId", "syncChannelId"] {
                if let val = obj[key] as? String, isValidChannelId(val) {
                    foundChannel = val.trimmingCharacters(in: .whitespacesAndNewlines)
                    break
                }
            }
            if let ch = foundChannel {
                let repo = ((obj["r"] as? String) ?? (obj["apkRepo"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                let label = ((obj["n"] as? String) ?? (obj["accountLabel"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                let rawProv = ((obj["provider"] as? String) ?? "qr").trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
                let prov = (rawProv == "google") ? "google" : "qr"
                let rawKey = ((obj["k"] as? String) ?? (obj["ownerSecret"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
                let secret = isValidOwnerSecret(rawKey) ? rawKey : ""
                return QrAccountPayload(channelId: ch, githubRepo: repo, accountLabel: String(label.prefix(80)), provider: prov, ownerSecret: secret)
            }
        }

        if let range = trimmed.range(of: "qrb_[A-Za-z0-9_-]{12,60}", options: .regularExpression) {
            let match = String(trimmed[range])
            if isValidChannelId(match) {
                return QrAccountPayload(channelId: match, githubRepo: "", accountLabel: "", provider: "qr", ownerSecret: "")
            }
        }
        return nil
    }

    func extractChannelId(from raw: String) -> String? {
        if let join = parseSessionJoinPayload(from: raw) {
            return join.channelId
        }
        return parseQrPayload(from: raw)?.channelId
    }

    // MARK: Account & Onboarding State
    func hasSeenWelcome() -> Bool {
        return readBool(keyHasSeenWelcome)
    }

    func setHasSeenWelcome(_ seen: Bool) {
        writeToAll { $0.set(seen, forKey: keyHasSeenWelcome) }
    }

    func isLoggedIn() -> Bool {
        let flag = readBool(keyLoggedIn)
        let ch = getChannelId()
        return flag && isValidChannelId(ch)
    }

    func clearSyncedQueue(syncBridge: Bool = true) {
        itemsLock.lock()
        cachedItems = []
        itemsLock.unlock()
        if let url = localItemsFileURL() {
            try? FileManager.default.removeItem(at: url)
        }
        writeToAll(syncBridge: syncBridge) { store in
            store.removeObject(forKey: keyItemsJson)
            store.removeObject(forKey: keySignature)
            store.set(0, forKey: keyCursor)
            store.removeObject(forKey: keyLastSyncTime)
        }
    }

    func saveAccount(
        channelId: String,
        accountLabel: String,
        provider: String,
        githubRepo: String = "",
        ownerSecret: String = ""
    ) {
        let cleanCh = channelId.trimmingCharacters(in: .whitespacesAndNewlines)
        guard isValidChannelId(cleanCh) else { return }
        let previousCh = getChannelId().trimmingCharacters(in: .whitespacesAndNewlines)
        if previousCh != cleanCh {
            clearSyncedQueue(syncBridge: false)
        }
        let cleanLabel = accountLabel.trimmingCharacters(in: .whitespacesAndNewlines)
        let resolvedLabel = cleanLabel.isEmpty ? "Tài khoản QRBatch (\\(cleanCh.prefix(10)))" : String(cleanLabel.prefix(80))
        let normalizedProv: String
        switch provider.trimmingCharacters(in: .whitespacesAndNewlines).lowercased() {
        case "google": normalizedProv = "google"
        case "password": normalizedProv = "password"
        default: normalizedProv = "qr"
        }
        let cleanRepo = githubRepo.trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanSecret = ownerSecret.trimmingCharacters(in: .whitespacesAndNewlines)

        writeToAll { store in
            store.set(cleanCh, forKey: keyChannelId)
            store.set(true, forKey: keyLoggedIn)
            store.set(resolvedLabel, forKey: keyAccountLabel)
            store.set(normalizedProv, forKey: keyAuthProvider)
            store.set(true, forKey: keyHasSeenWelcome)
            store.set(false, forKey: keyJoinedSessionActive)
            store.removeObject(forKey: keyJoinedSessionId)
            store.removeObject(forKey: keyJoinedSessionName)
            store.removeObject(forKey: keyJoinedSessionOwner)
            store.removeObject(forKey: keyPersonalChannelId)
            store.removeObject(forKey: keyPersonalGithubRepo)
            if isValidOwnerSecret(cleanSecret) {
                store.set(cleanSecret, forKey: keyOwnerSecret)
            } else if previousCh != cleanCh {
                store.removeObject(forKey: keyOwnerSecret)
            }
            if cleanRepo.contains("/") {
                store.set(cleanRepo, forKey: keyGithubRepo)
            }
        }
    }

    func enterJoinedSession(_ payload: SessionJoinPayload) {
        let cleanCh = payload.channelId.trimmingCharacters(in: .whitespacesAndNewlines)
        guard isValidChannelId(cleanCh) else { return }
        let alreadyJoined = isInJoinedSession()
        let currentChannel = getChannelId().trimmingCharacters(in: .whitespacesAndNewlines)
        if currentChannel != cleanCh {
            clearSyncedQueue(syncBridge: false)
        }
        let currentRepo = getGithubRepo()
        let existingLabel = readString(keyAccountLabel) ?? ""
        let cleanRepo = payload.githubRepo.trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanSid = payload.sessionId.trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanName = cleanQueryText(payload.sessionName)
        let cleanOwner = cleanQueryText(payload.ownerName)

        writeToAll { store in
            if !alreadyJoined && isValidChannelId(currentChannel) && currentChannel != cleanCh {
                store.set(currentChannel, forKey: keyPersonalChannelId)
                store.set(currentRepo, forKey: keyPersonalGithubRepo)
            }
            if existingLabel.isEmpty {
                store.set("Thành viên (iPhone)", forKey: keyAccountLabel)
                store.set("qr", forKey: keyAuthProvider)
            }
            store.set(cleanCh, forKey: keyChannelId)
            store.set(true, forKey: keyLoggedIn)
            store.set(true, forKey: keyHasSeenWelcome)
            store.set(true, forKey: keyJoinedSessionActive)
            if isValidCheckSessionId(cleanSid) {
                store.set(cleanSid, forKey: keyJoinedSessionId)
            } else {
                store.removeObject(forKey: keyJoinedSessionId)
            }
            store.set(cleanName.isEmpty ? "Phiên kiểm chung" : cleanName, forKey: keyJoinedSessionName)
            store.set(cleanOwner, forKey: keyJoinedSessionOwner)
            if cleanRepo.contains("/") {
                store.set(cleanRepo, forKey: keyGithubRepo)
            }
        }
    }

    func leaveJoinedSession() -> Bool {
        clearSyncedQueue(syncBridge: false)
        let personalChannel = (readString(keyPersonalChannelId) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        let personalRepo = (readString(keyPersonalGithubRepo) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)

        if isValidChannelId(personalChannel) {
            writeToAll { store in
                store.set(personalChannel, forKey: keyChannelId)
                if personalRepo.contains("/") {
                    store.set(personalRepo, forKey: keyGithubRepo)
                }
                store.set(false, forKey: keyJoinedSessionActive)
                store.removeObject(forKey: keyJoinedSessionId)
                store.removeObject(forKey: keyJoinedSessionName)
                store.removeObject(forKey: keyJoinedSessionOwner)
                store.removeObject(forKey: keyPersonalChannelId)
                store.removeObject(forKey: keyPersonalGithubRepo)
            }
            return true
        } else {
            clearAccount()
            return false
        }
    }

    func isInJoinedSession() -> Bool {
        return readBool(keyJoinedSessionActive) && isValidChannelId(getChannelId())
    }

    func getPersonalChannelId() -> String {
        if isInJoinedSession() {
            let saved = (readString(keyPersonalChannelId) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            return isValidChannelId(saved) ? saved : ""
        }
        let ch = getChannelId()
        return isValidChannelId(ch) ? ch : ""
    }

    func getJoinedSessionName() -> String {
        let saved = cleanQueryText(readString(keyJoinedSessionName))
        return saved.isEmpty ? "Phiên kiểm chung" : saved
    }

    func getJoinedSessionOwner() -> String {
        return cleanQueryText(readString(keyJoinedSessionOwner))
    }

    func clearAccount() {
        clearSyncedQueue(syncBridge: false)
        writeToAll { store in
            store.set(false, forKey: keyLoggedIn)
            store.set(false, forKey: keyJoinedSessionActive)
            store.removeObject(forKey: keyAccountLabel)
            store.removeObject(forKey: keyAuthProvider)
            store.removeObject(forKey: keyChannelId)
            store.removeObject(forKey: keyOwnerSecret)
            store.removeObject(forKey: keyJoinedSessionId)
            store.removeObject(forKey: keyJoinedSessionName)
            store.removeObject(forKey: keyJoinedSessionOwner)
            store.removeObject(forKey: keyPersonalChannelId)
            store.removeObject(forKey: keyPersonalGithubRepo)
        }
    }

    func getAccountLabel() -> String {
        if let saved = readString(keyAccountLabel) {
            return saved
        }
        let ch = getChannelId()
        return isValidChannelId(ch) ? "Phiên đồng bộ (\\(ch.prefix(10)))" : "Chưa đăng nhập"
    }

    func getAuthProvider() -> String {
        return readString(keyAuthProvider) ?? "qr"
    }

    func getAuthProviderDisplay() -> String {
        switch getAuthProvider() {
        case "google": return "Google"
        case "password": return "Email / Mật khẩu"
        default: return "Ghép nối QR"
        }
    }

    func getGithubRepo() -> String {
        if let saved = readString(keyGithubRepo), saved.contains("/") {
            return saved
        }
        return Self.defaultGithubRepo
    }

    func saveGithubRepo(_ repo: String) {
        let clean = repo.trimmingCharacters(in: .whitespacesAndNewlines)
        if clean.contains("/") {
            writeToAll { $0.set(clean, forKey: keyGithubRepo) }
        }
    }

    func getChannelId() -> String {
        if let saved = readString(keyChannelId), isValidChannelId(saved) {
            return saved
        }
        if readBool(keyLoggedIn), isValidChannelId(Self.defaultChannelId) {
            return Self.defaultChannelId
        }
        return ""
    }

    func saveChannelId(_ raw: String) {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        let prev = getChannelId().trimmingCharacters(in: .whitespacesAndNewlines)
        if prev != trimmed {
            clearSyncedQueue(syncBridge: false)
        }
        writeToAll { $0.set(trimmed, forKey: keyChannelId) }
    }

    func getLastSyncLabel() -> String {
        return readString(keyLastSyncTime) ?? "Chưa đồng bộ"
    }

    func saveSyncedItems(
        items: [ProductBarcodeItem],
        rowStep: Int = 1,
        qtyStep: Int = 1,
        repeatByQuantity: Bool = true,
        formatMode: String = "code_only",
        delimiter: String = "|"
    ) {
        let cleaned = items.compactMap { item -> ProductBarcodeItem? in
            let code = item.code.trimmingCharacters(in: .whitespacesAndNewlines)
            guard !code.isEmpty else { return nil }
            return ProductBarcodeItem(
                code: code,
                quantity: max(1, item.quantity),
                name: item.name.trimmingCharacters(in: .whitespacesAndNewlines)
            )
        }
        guard let encoded = try? JSONEncoder().encode(cleaned),
              let jsonStr = String(data: encoded, encoding: .utf8) else {
            return
        }

        itemsLock.lock()
        cachedItems = cleaned
        itemsLock.unlock()
        if let fileUrl = localItemsFileURL() {
            try? encoded.write(to: fileUrl, options: [.atomic])
        }

        let safeRow = max(1, rowStep)
        let safeQty = max(1, qtyStep)
        let safeFormat = formatMode.isEmpty ? "code_only" : formatMode
        let safeDelim = delimiter.isEmpty ? "|" : delimiter
        let newSig = "\\(safeRow)|\\(safeQty)|\\(repeatByQuantity)|\\(safeFormat)|\\(safeDelim)|\\(jsonStr)"
        let prevSig = readString(keySignature) ?? ""

        let formatter = DateFormatter()
        formatter.dateFormat = "HH:mm:ss"
        let timeLabel = formatter.string(from: Date())

        writeToAll { store in
            store.set(jsonStr, forKey: keyItemsJson)
            store.set(safeRow, forKey: keyRowStep)
            store.set(safeQty, forKey: keyQtyStep)
            store.set(repeatByQuantity, forKey: keyRepeatByQty)
            store.set(safeFormat, forKey: keyFormatMode)
            store.set(safeDelim, forKey: keyDelimiter)
            store.set(newSig, forKey: keySignature)
            store.set(timeLabel, forKey: keyLastSyncTime)
            if prevSig != newSig {
                store.set(0, forKey: keyCursor)
            }
        }
    }

    func loadRawItems() -> [ProductBarcodeItem] {
        if let raw = readString(keyItemsJson),
           let data = raw.data(using: .utf8),
           let decoded = try? JSONDecoder().decode([ProductBarcodeItem].self, from: data) {
            itemsLock.lock()
            cachedItems = decoded
            itemsLock.unlock()
            return decoded
        }
        itemsLock.lock()
        let mem = cachedItems
        itemsLock.unlock()
        if let mem = mem, !mem.isEmpty {
            return mem
        }
        if let fileUrl = localItemsFileURL(),
           let data = try? Data(contentsOf: fileUrl),
           let decoded = try? JSONDecoder().decode([ProductBarcodeItem].self, from: data) {
            itemsLock.lock()
            cachedItems = decoded
            itemsLock.unlock()
            return decoded
        }
        return []
    }

    func getProductCount() -> Int {
        return loadRawItems().count
    }

    func loadExpandedQueue() -> [ScanStepEntry] {
        let items = loadRawItems()
        guard !items.isEmpty else { return [] }

        let primary = stores.first ?? UserDefaults.standard
        let rowStep = max(1, primary.integer(forKey: keyRowStep) == 0 ? 1 : primary.integer(forKey: keyRowStep))
        let qtyStep = max(1, primary.integer(forKey: keyQtyStep) == 0 ? 1 : primary.integer(forKey: keyQtyStep))
        let repeatByQty = primary.object(forKey: keyRepeatByQty) as? Bool ?? true
        let formatMode = readString(keyFormatMode) ?? "code_only"
        let delimiter = readString(keyDelimiter) ?? "|"

        var out: [ScanStepEntry] = []
        var idx = 0
        while idx < items.count {
            let item = items[idx]
            let ticks: Int
            if repeatByQty {
                ticks = max(1, Int(ceil(Double(item.quantity) / Double(qtyStep))))
            } else {
                ticks = 1
            }
            for t in 0..<ticks {
                let seq = t + 1
                let formatted: String
                switch formatMode {
                case "code_qty":
                    formatted = "\\(item.code)\\(delimiter)\\(item.quantity)"
                case "code_seq":
                    formatted = "\\(item.code)\\(delimiter)\\(seq)/\\(ticks)"
                default:
                    formatted = item.code
                }
                out.append(
                    ScanStepEntry(
                        code: formatted,
                        rawCode: item.code,
                        name: item.name,
                        seq: seq,
                        totalForProduct: ticks
                    )
                )
            }
            idx += rowStep
        }
        return out
    }

    func getCursor() -> Int {
        for store in stores {
            if store.object(forKey: keyCursor) != nil {
                return max(0, store.integer(forKey: keyCursor))
            }
        }
        return 0
    }

    func setCursor(_ index: Int) {
        let safe = max(0, index)
        writeToAll { $0.set(safe, forKey: keyCursor) }
    }

    func getFireIntervalMs() -> Int {
        for store in stores {
            let v = store.integer(forKey: keyIntervalMs)
            if v >= 150 {
                return min(10000, v)
            }
        }
        return 1000
    }

    func setFireIntervalMs(_ ms: Int) {
        let safe = max(150, min(10000, ms))
        writeToAll { $0.set(safe, forKey: keyIntervalMs) }
    }

    func getSubmitMode() -> BarcodeSubmitMode {
        if let raw = readString(keySubmitMode), let mode = BarcodeSubmitMode(rawValue: raw) {
            return mode
        }
        return .enter
    }

    func setSubmitMode(_ mode: BarcodeSubmitMode) {
        writeToAll { $0.set(mode.rawValue, forKey: keySubmitMode) }
    }

    func toggleEnterMode() -> BarcodeSubmitMode {
        let next: BarcodeSubmitMode = (getSubmitMode() == .none) ? .enter : .none
        setSubmitMode(next)
        return next
    }

    func getThemeMode() -> KeyboardThemeMode {
        if let raw = readString(keyThemeMode), let mode = KeyboardThemeMode(rawValue: raw) {
            return mode
        }
        return .system
    }

    func setThemeMode(_ mode: KeyboardThemeMode) {
        writeToAll { $0.set(mode.rawValue, forKey: keyThemeMode) }
    }

    func cycleThemeMode() -> KeyboardThemeMode {
        let next = getThemeMode().next()
        setThemeMode(next)
        return next
    }

    func setAutoFireResumeActive(_ active: Bool, windowSec: TimeInterval = 20.0) {
        let value = active ? (Date().timeIntervalSince1970 + windowSec) : 0
        writeToAll { $0.set(value, forKey: keyAutoFireResumeUntil) }
    }

    func shouldAutoResumeAutoFire() -> Bool {
        let now = Date().timeIntervalSince1970
        for store in stores {
            let until = store.double(forKey: keyAutoFireResumeUntil)
            if until > now {
                return true
            }
        }
        return false
    }
}
`;

  const firebaseSyncClientSwift = `import Foundation
import CryptoKit

struct FirebaseSyncResult {
    let success: Bool
    let productCount: Int
    let queueCount: Int
    let message: String
}

struct EmailAuthResult {
    let success: Bool
    let channelId: String
    let apkRepo: String
    let email: String
    let message: String
    let ownerSecret: String

    init(
        success: Bool,
        channelId: String,
        apkRepo: String,
        email: String,
        message: String,
        ownerSecret: String = ""
    ) {
        self.success = success
        self.channelId = channelId
        self.apkRepo = apkRepo
        self.email = email
        self.message = message
        self.ownerSecret = ownerSecret
    }
}

struct CheckSessionItem: Identifiable, Equatable {
    let id: String
    let channelId: String
    let name: String
    let description: String
    let status: String
    let createdByLabel: String
    let createdBySource: String
    let totalSteps: Int
    let completedSteps: Int
    let members: [String]
    let createdAtIso: String
    let updatedAtIso: String
    let endedAtIso: String
}

enum FirebaseSyncClient {
    private static let projectId = "${safeProjectId}"
    private static let databaseId = "${safeDatabaseId}"
    private static let apiKey = "${safeApiKey}"

    static func fetchLatest(channelId rawChannel: String? = nil, completion: @escaping (FirebaseSyncResult) -> Void) {
        let store = BarcodeSharedStore.shared
        let channel = (rawChannel ?? store.getChannelId()).trimmingCharacters(in: .whitespacesAndNewlines)
        guard store.isValidChannelId(channel) else {
            DispatchQueue.main.async {
                completion(
                    FirebaseSyncResult(
                        success: false,
                        productCount: store.getProductCount(),
                        queueCount: store.loadExpandedQueue().count,
                        message: "Chưa có mã kênh đồng bộ hợp lệ (qrb_...)."
                    )
                )
            }
            return
        }

        let encodedDb = databaseId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? databaseId
        let encodedCh = channel.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? channel
        let encodedKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? apiKey
        let urlString = "https://firestore.googleapis.com/v1/projects/\\(projectId)/databases/\\(encodedDb)/documents/syncChannels/\\(encodedCh)?key=\\(encodedKey)"

        guard let url = URL(string: urlString) else {
            DispatchQueue.main.async {
                completion(FirebaseSyncResult(success: false, productCount: 0, queueCount: 0, message: "URL Firebase không hợp lệ."))
            }
            return
        }

        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.cachePolicy = .reloadIgnoringLocalCacheData
        request.timeoutInterval = 10
        request.setValue("application/json", forHTTPHeaderField: "Accept")

        URLSession.shared.dataTask(with: request) { data, response, error in
            if let error = error {
                DispatchQueue.main.async {
                    completion(
                        FirebaseSyncResult(
                            success: false,
                            productCount: store.getProductCount(),
                            queueCount: store.loadExpandedQueue().count,
                            message: "Lỗi mạng: \\(error.localizedDescription)"
                        )
                    )
                }
                return
            }

            let statusCode = (response as? HTTPURLResponse)?.statusCode ?? 0
            if statusCode == 404 {
                DispatchQueue.main.async {
                    completion(
                        FirebaseSyncResult(
                            success: false,
                            productCount: store.getProductCount(),
                            queueCount: store.loadExpandedQueue().count,
                            message: "Chưa thấy kênh này trên Firebase. Hãy mở QRBatch Web và bấm đồng bộ."
                        )
                    )
                }
                return
            }
            guard (200...299).contains(statusCode),
                  let data = data,
                  let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let fields = root["fields"] as? [String: Any] else {
                DispatchQueue.main.async {
                    completion(
                        FirebaseSyncResult(
                            success: false,
                            productCount: store.getProductCount(),
                            queueCount: store.loadExpandedQueue().count,
                            message: "Không đọc được Firebase (HTTP \\(statusCode))."
                        )
                    )
                }
                return
            }

            var parsedItems: [ProductBarcodeItem] = []
            let itemsArrayObj = (fields["items"] as? [String: Any])?["arrayValue"] as? [String: Any]
            if let values = itemsArrayObj?["values"] as? [[String: Any]] {
                for entry in values {
                    guard let mapVal = entry["mapValue"] as? [String: Any],
                          let itemFields = mapVal["fields"] as? [String: Any] else { continue }
                    let code = readString(itemFields, "code", "").trimmingCharacters(in: .whitespacesAndNewlines)
                    guard !code.isEmpty else { continue }
                    let qty = max(1, readInt(itemFields, "quantity", 1))
                    let name = readString(itemFields, "name", "").trimmingCharacters(in: .whitespacesAndNewlines)
                    parsedItems.append(ProductBarcodeItem(code: code, quantity: qty, name: name))
                }
            }

            let rowStep = max(1, readInt(fields, "rowStep", 1))
            let qtyStep = max(1, readInt(fields, "qtyStep", 1))
            let repeatByQty = readBool(fields, "repeatByQuantity", true)

            let runnerFields = ((fields["runnerConfig"] as? [String: Any])?["mapValue"] as? [String: Any])?["fields"] as? [String: Any]
            let formatMode = runnerFields.map { readString($0, "formatMode", "code_only") } ?? "code_only"
            let delimiter = runnerFields.map { readString($0, "delimiter", "|") } ?? "|"

            store.saveChannelId(channel)
            if !parsedItems.isEmpty || itemsArrayObj != nil {
                store.saveSyncedItems(
                    items: parsedItems,
                    rowStep: rowStep,
                    qtyStep: qtyStep,
                    repeatByQuantity: repeatByQty,
                    formatMode: formatMode,
                    delimiter: delimiter
                )
            }

            let queueCount = store.loadExpandedQueue().count
            let prodCount = store.getProductCount()
            let shortCh = String(channel.prefix(12))
            let resultMsg = prodCount > 0
                ? "Đã đồng bộ \\(prodCount) sản phẩm · \\(queueCount) lượt bắn"
                : "Kênh \\(shortCh)... có 0 SP — bấm 'Chép kênh' trong app rồi bấm 'Đồng bộ'"
            DispatchQueue.main.async {
                completion(
                    FirebaseSyncResult(
                        success: true,
                        productCount: prodCount,
                        queueCount: queueCount,
                        message: resultMsg
                    )
                )
            }
        }.resume()
    }

    // MARK: Email / Password Firebase Auth + Workspace Sync Channel
    static func authenticateWithEmailPassword(
        email: String,
        password: String,
        isSignUp: Bool,
        completion: @escaping (EmailAuthResult) -> Void
    ) {
        let cleanEmail = email.trimmingCharacters(in: .whitespacesAndNewlines)
        let encodedKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? apiKey
        let endpoint = isSignUp ? "signUp" : "signInWithPassword"
        let urlStr = "https://identitytoolkit.googleapis.com/v1/accounts:\\(endpoint)?key=\\(encodedKey)"

        guard let url = URL(string: urlStr) else {
            DispatchQueue.main.async {
                completion(EmailAuthResult(success: false, channelId: "", apkRepo: "", email: cleanEmail, message: "URL xác thực không hợp lệ."))
            }
            return
        }

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 10
        req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
        req.setValue("application/json", forHTTPHeaderField: "Accept")
        let payload: [String: Any] = [
            "email": cleanEmail,
            "password": password,
            "returnSecureToken": true,
        ]
        req.httpBody = try? JSONSerialization.data(withJSONObject: payload)

        URLSession.shared.dataTask(with: req) { data, response, error in
            if let error = error {
                DispatchQueue.main.async {
                    completion(EmailAuthResult(success: false, channelId: "", apkRepo: "", email: cleanEmail, message: "Lỗi kết nối mạng: \\(error.localizedDescription)"))
                }
                return
            }

            let statusCode = (response as? HTTPURLResponse)?.statusCode ?? 0
            let json = data.flatMap { try? JSONSerialization.jsonObject(with: $0) as? [String: Any] } ?? [:]

            guard (200...299).contains(statusCode) else {
                let rawErr = ((json["error"] as? [String: Any])?["message"] as? String) ?? ""
                DispatchQueue.main.async {
                    completion(EmailAuthResult(success: false, channelId: "", apkRepo: "", email: cleanEmail, message: mapFirebaseAuthError(rawErr, isSignUp: isSignUp)))
                }
                return
            }

            let idToken = (json["idToken"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            let uid = (json["localId"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            let signedEmail = ((json["email"] as? String)?.trimmingCharacters(in: .whitespacesAndNewlines)).flatMap { $0.isEmpty ? nil : $0 } ?? cleanEmail

            guard !idToken.isEmpty, !uid.isEmpty else {
                DispatchQueue.main.async {
                    completion(EmailAuthResult(success: false, channelId: "", apkRepo: "", email: signedEmail, message: "Không nhận được phiên xác thực từ Firebase."))
                }
                return
            }

            fetchOrCreateWorkspaceChannel(uid: uid, idToken: idToken, email: signedEmail, completion: completion)
        }.resume()
    }

    private static func fetchOrCreateWorkspaceChannel(
        uid: String,
        idToken: String,
        email: String,
        completion: @escaping (EmailAuthResult) -> Void
    ) {
        let store = BarcodeSharedStore.shared
        let defaultRepo = store.getGithubRepo()
        let encodedDb = databaseId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? databaseId
        let encodedUid = uid.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? uid
        let encodedKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? apiKey
        let getUrlStr = "https://firestore.googleapis.com/v1/projects/\\(projectId)/databases/\\(encodedDb)/documents/workspaces/\\(encodedUid)?key=\\(encodedKey)"

        guard let getUrl = URL(string: getUrlStr) else {
            DispatchQueue.main.async {
                completion(EmailAuthResult(success: false, channelId: "", apkRepo: defaultRepo, email: email, message: "URL workspace không hợp lệ."))
            }
            return
        }

        var req = URLRequest(url: getUrl)
        req.httpMethod = "GET"
        req.timeoutInterval = 10
        req.setValue("Bearer \\(idToken)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json", forHTTPHeaderField: "Accept")

        URLSession.shared.dataTask(with: req) { data, response, error in
            if let error = error {
                DispatchQueue.main.async {
                    completion(EmailAuthResult(success: false, channelId: "", apkRepo: defaultRepo, email: email, message: "Lỗi tải dữ liệu tài khoản: \\(error.localizedDescription)"))
                }
                return
            }

            let statusCode = (response as? HTTPURLResponse)?.statusCode ?? 0
            if statusCode == 200,
               let data = data,
               let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
               let fields = root["fields"] as? [String: Any] {
                let existingChannel = readString(fields, "syncChannelId", "")
                let existingRepo = readString(fields, "apkRepo", defaultRepo)
                let existingSecret = readString(fields, "ownerSecret", "")
                if store.isValidChannelId(existingChannel) {
                    let resolvedSecret: String
                    if store.isValidOwnerSecret(existingSecret) {
                        resolvedSecret = existingSecret
                    } else {
                        let freshSecret = store.generateOwnerSecret()
                        resolvedSecret = freshSecret
                        patchWorkspaceOwnerSecret(uid: uid, idToken: idToken, ownerSecret: freshSecret)
                    }
                    DispatchQueue.main.async {
                        completion(
                            EmailAuthResult(
                                success: true,
                                channelId: existingChannel,
                                apkRepo: existingRepo,
                                email: email,
                                message: "Đăng nhập thành công!",
                                ownerSecret: resolvedSecret
                            )
                        )
                    }
                    return
                }
            } else if statusCode != 404 {
                DispatchQueue.main.async {
                    completion(EmailAuthResult(success: false, channelId: "", apkRepo: defaultRepo, email: email, message: "Không thể tải không gian đồng bộ (HTTP \\(statusCode))."))
                }
                return
            }

            // Brand-new account: create /workspaces/{uid} and /syncChannels/{newChannelId}
            let newChannel = generateRandomChannelId()
            createInitialWorkspaceAndChannel(uid: uid, idToken: idToken, email: email, channelId: newChannel, apkRepo: defaultRepo, completion: completion)
        }.resume()
    }

    private static func patchWorkspaceOwnerSecret(uid: String, idToken: String, ownerSecret: String) {
        let encodedDb = databaseId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? databaseId
        let encodedKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? apiKey
        let commitUrlStr = "https://firestore.googleapis.com/v1/projects/\\(projectId)/databases/\\(encodedDb)/documents:commit?key=\\(encodedKey)"
        guard let commitUrl = URL(string: commitUrlStr) else { return }

        let writeObj: [String: Any] = [
            "update": [
                "name": "projects/\\(projectId)/databases/\\(databaseId)/documents/workspaces/\\(uid)",
                "fields": [
                    "ownerSecret": ["stringValue": ownerSecret],
                ],
            ],
            "updateMask": ["fieldPaths": ["ownerSecret"]],
            "updateTransforms": [
                ["fieldPath": "updatedAt", "setToServerValue": "REQUEST_TIME"]
            ],
        ]
        var req = URLRequest(url: commitUrl)
        req.httpMethod = "POST"
        req.timeoutInterval = 8
        req.setValue("Bearer \\(idToken)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["writes": [writeObj]])
        URLSession.shared.dataTask(with: req) { _, _, _ in }.resume()
    }

    private static func createInitialWorkspaceAndChannel(
        uid: String,
        idToken: String,
        email: String,
        channelId: String,
        apkRepo: String,
        completion: @escaping (EmailAuthResult) -> Void
    ) {
        let newOwnerSecret = BarcodeSharedStore.shared.generateOwnerSecret()
        let encodedDb = databaseId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? databaseId
        let encodedKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? apiKey
        let commitUrlStr = "https://firestore.googleapis.com/v1/projects/\\(projectId)/databases/\\(encodedDb)/documents:commit?key=\\(encodedKey)"

        guard let commitUrl = URL(string: commitUrlStr) else {
            DispatchQueue.main.async {
                completion(EmailAuthResult(success: false, channelId: "", apkRepo: apkRepo, email: email, message: "URL khởi tạo không hợp lệ."))
            }
            return
        }

        let defaultPoint: [String: Any] = [
            "mapValue": [
                "fields": [
                    "id": ["stringValue": "tap-default-1"],
                    "label": ["stringValue": "Nút Xác nhận"],
                    "xPercent": ["doubleValue": 50.0],
                    "yPercent": ["doubleValue": 86.0],
                    "holdMs": ["integerValue": "60"],
                    "afterDelayMs": ["integerValue": "0"],
                ]
            ]
        ]

        let runnerConfig: [String: Any] = [
            "mapValue": [
                "fields": [
                    "intervalMs": ["integerValue": "1200"],
                    "rowStep": ["integerValue": "1"],
                    "repeatByQuantity": ["booleanValue": true],
                    "qtyStep": ["integerValue": "1"],
                    "blankFlashMs": ["integerValue": "0"],
                    "formatMode": ["stringValue": "code_only"],
                    "delimiter": ["stringValue": "|"],
                    "loop": ["booleanValue": false],
                    "beepEnabled": ["booleanValue": false],
                    "qrSize": ["integerValue": "280"],
                    "errorCorrection": ["stringValue": "M"],
                ]
            ]
        ]

        let autoClickProfile: [String: Any] = [
            "mapValue": [
                "fields": [
                    "screenWidth": ["integerValue": "1080"],
                    "screenHeight": ["integerValue": "2400"],
                    "syncWithQr": ["booleanValue": true],
                    "customIntervalMs": ["integerValue": "1200"],
                    "customTotalClicks": ["integerValue": "10"],
                    "startDelayMs": ["integerValue": "3000"],
                    "offsetAfterQrMs": ["integerValue": "200"],
                    "randomJitterPx": ["integerValue": "0"],
                    "points": ["arrayValue": ["values": [defaultPoint]]],
                ]
            ]
        ]

        let workspaceFields: [String: Any] = [
            "ownerId": ["stringValue": uid],
            "syncChannelId": ["stringValue": channelId],
            "ownerSecret": ["stringValue": newOwnerSecret],
            "apkRepo": ["stringValue": apkRepo],
            "items": ["arrayValue": ["values": []]],
            "runnerConfig": runnerConfig,
            "autoClickProfile": autoClickProfile,
        ]

        let channelFields: [String: Any] = [
            "ownerId": ["stringValue": uid],
            "intervalMs": ["integerValue": "1200"],
            "totalClicks": ["integerValue": "10"],
            "startDelayMs": ["integerValue": "3000"],
            "offsetAfterQrMs": ["integerValue": "200"],
            "randomJitterPx": ["integerValue": "0"],
            "screenWidth": ["integerValue": "1080"],
            "screenHeight": ["integerValue": "2400"],
            "productCount": ["integerValue": "0"],
            "rowStep": ["integerValue": "1"],
            "qtyStep": ["integerValue": "1"],
            "repeatByQuantity": ["booleanValue": true],
            "points": ["arrayValue": ["values": [defaultPoint]]],
            "apkRepo": ["stringValue": apkRepo],
            "items": ["arrayValue": ["values": []]],
            "runnerConfig": runnerConfig,
            "autoClickProfile": autoClickProfile,
        ]

        let timeTransform: [[String: Any]] = [
            ["fieldPath": "createdAt", "setToServerValue": "REQUEST_TIME"],
            ["fieldPath": "updatedAt", "setToServerValue": "REQUEST_TIME"],
        ]

        let writes: [[String: Any]] = [
            [
                "update": [
                    "name": "projects/\\(projectId)/databases/\\(databaseId)/documents/workspaces/\\(uid)",
                    "fields": workspaceFields,
                ],
                "updateTransforms": timeTransform,
            ],
            [
                "update": [
                    "name": "projects/\\(projectId)/databases/\\(databaseId)/documents/syncChannels/\\(channelId)",
                    "fields": channelFields,
                ],
                "updateTransforms": timeTransform,
            ],
        ]

        var req = URLRequest(url: commitUrl)
        req.httpMethod = "POST"
        req.timeoutInterval = 10
        req.setValue("Bearer \\(idToken)", forHTTPHeaderField: "Authorization")
        req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["writes": writes])

        URLSession.shared.dataTask(with: req) { _, response, error in
            if let error = error {
                DispatchQueue.main.async {
                    completion(EmailAuthResult(success: false, channelId: "", apkRepo: apkRepo, email: email, message: "Lỗi tạo kênh đồng bộ: \\(error.localizedDescription)"))
                }
                return
            }
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            if (200...299).contains(code) {
                DispatchQueue.main.async {
                    completion(
                        EmailAuthResult(
                            success: true,
                            channelId: channelId,
                            apkRepo: apkRepo,
                            email: email,
                            message: "Tạo tài khoản và kênh đồng bộ thành công!",
                            ownerSecret: newOwnerSecret
                        )
                    )
                }
            } else {
                DispatchQueue.main.async {
                    completion(EmailAuthResult(success: false, channelId: "", apkRepo: apkRepo, email: email, message: "Không thể khởi tạo kênh đồng bộ (HTTP \\(code))."))
                }
            }
        }.resume()
    }

    // MARK: Approve Web QR Login Session
    static func approveWebQrLogin(
        sessionId: String,
        accountLabel: String,
        apkRepo: String,
        completion: @escaping (Bool, String) -> Void
    ) {
        let store = BarcodeSharedStore.shared
        let channelId = store.getPersonalChannelId()
        guard store.isValidChannelId(channelId) else {
            DispatchQueue.main.async {
                completion(false, "Bạn đang ở chế độ khách tham gia phiên kiểm hoặc chưa đăng nhập tài khoản cá nhân.")
            }
            return
        }
        let ownerSecret = store.getOrCreateOwnerSecret()

        let encodedDb = databaseId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? databaseId
        let encodedKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? apiKey
        let urlStr = "https://firestore.googleapis.com/v1/projects/\\(projectId)/databases/\\(encodedDb)/documents:commit?key=\\(encodedKey)"

        guard let url = URL(string: urlStr) else {
            DispatchQueue.main.async { completion(false, "URL không hợp lệ.") }
            return
        }

        let cleanLabel = accountLabel.trimmingCharacters(in: .whitespacesAndNewlines)
        let safeLabel = cleanLabel.isEmpty ? "QRBatch iPhone" : String(cleanLabel.prefix(80))
        let safeRepo = String(apkRepo.trimmingCharacters(in: .whitespacesAndNewlines).prefix(120))

        var fields: [String: Any] = [
            "channelId": ["stringValue": channelId],
            "accountLabel": ["stringValue": safeLabel],
            "apkRepo": ["stringValue": safeRepo],
            "status": ["stringValue": "approved"],
        ]
        if store.isValidOwnerSecret(ownerSecret) {
            fields["ownerSecret"] = ["stringValue": ownerSecret]
        }

        let writeObj: [String: Any] = [
            "update": [
                "name": "projects/\\(projectId)/databases/\\(databaseId)/documents/qrLoginSessions/\\(sessionId)",
                "fields": fields,
            ],
            "updateTransforms": [
                ["fieldPath": "createdAt", "setToServerValue": "REQUEST_TIME"]
            ],
            "currentDocument": ["exists": false],
        ]

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 10
        req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["writes": [writeObj]])

        URLSession.shared.dataTask(with: req) { _, response, error in
            if let error = error {
                DispatchQueue.main.async {
                    completion(false, "Lỗi kết nối mạng: \\(error.localizedDescription)")
                }
                return
            }
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            DispatchQueue.main.async {
                if (200...299).contains(code) {
                    completion(true, "Đã xác nhận đăng nhập trên Web QRBatch thành công!")
                } else if code == 400 || code == 409 {
                    completion(false, "Mã QR trên Web đã được dùng hoặc hết hạn. Hãy tạo mã mới trên Web.")
                } else if code == 403 {
                    completion(false, "Kênh đồng bộ chưa tồn tại trên Firebase.")
                } else {
                    completion(false, "Không thể phê duyệt đăng nhập Web (HTTP \\(code)).")
                }
            }
        }.resume()
    }

    // MARK: Cross-Device Live Check Progress (/syncChannels/{channelId}/live/progress)
    struct RemoteCheckProgress {
        let cursorIndex: Int
        let totalSteps: Int
        let status: String
        let lastCode: String
        let updatedByLabel: String
        let updatedBySource: String
    }

    static func pushCheckProgress(
        cursorIndex: Int,
        totalSteps: Int,
        status: String,
        lastCode: String = ""
    ) {
        let store = BarcodeSharedStore.shared
        let channelId = store.getChannelId().trimmingCharacters(in: .whitespacesAndNewlines)
        guard store.isValidChannelId(channelId) else { return }

        let encodedDb = databaseId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? databaseId
        let encodedKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? apiKey
        let urlStr = "https://firestore.googleapis.com/v1/projects/\\(projectId)/databases/\\(encodedDb)/documents:commit?key=\\(encodedKey)"
        guard let url = URL(string: urlStr) else { return }

        let rawLabel = store.getAccountLabel().trimmingCharacters(in: .whitespacesAndNewlines)
        let safeLabel = rawLabel.isEmpty ? "iPhone" : String(rawLabel.prefix(80))
        let safeStatus: String
        switch status {
        case "idle", "running", "paused", "completed":
            safeStatus = status
        default:
            safeStatus = "paused"
        }
        let safeCursor = min(max(0, cursorIndex), 100000)
        let safeTotal = min(max(0, totalSteps), 100000)
        let safeCode = String(lastCode.trimmingCharacters(in: .whitespacesAndNewlines).prefix(200))

        let writeObj: [String: Any] = [
            "update": [
                "name": "projects/\\(projectId)/databases/\\(databaseId)/documents/syncChannels/\\(channelId)/live/progress",
                "fields": [
                    "cursorIndex": ["integerValue": String(safeCursor)],
                    "totalSteps": ["integerValue": String(safeTotal)],
                    "status": ["stringValue": safeStatus],
                    "lastCode": ["stringValue": safeCode],
                    "updatedByLabel": ["stringValue": safeLabel],
                    "updatedBySource": ["stringValue": "ios"],
                ],
            ],
            "updateTransforms": [
                ["fieldPath": "updatedAt", "setToServerValue": "REQUEST_TIME"]
            ],
        ]

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 4
        req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["writes": [writeObj]])
        URLSession.shared.dataTask(with: req) { _, _, _ in }.resume()
    }

    static func fetchCheckProgress(completion: @escaping (RemoteCheckProgress?) -> Void) {
        let store = BarcodeSharedStore.shared
        let channelId = store.getChannelId().trimmingCharacters(in: .whitespacesAndNewlines)
        guard store.isValidChannelId(channelId) else {
            DispatchQueue.main.async { completion(nil) }
            return
        }

        let encodedDb = databaseId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? databaseId
        let encodedCh = channelId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? channelId
        let encodedKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? apiKey
        let urlStr = "https://firestore.googleapis.com/v1/projects/\\(projectId)/databases/\\(encodedDb)/documents/syncChannels/\\(encodedCh)/live/progress?key=\\(encodedKey)"
        guard let url = URL(string: urlStr) else {
            DispatchQueue.main.async { completion(nil) }
            return
        }

        var req = URLRequest(url: url)
        req.httpMethod = "GET"
        req.timeoutInterval = 4
        req.setValue("application/json", forHTTPHeaderField: "Accept")

        URLSession.shared.dataTask(with: req) { data, response, _ in
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            guard (200...299).contains(code),
                  let data = data,
                  let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let fields = root["fields"] as? [String: Any] else {
                DispatchQueue.main.async { completion(nil) }
                return
            }
            let progress = RemoteCheckProgress(
                cursorIndex: max(0, readInt(fields, "cursorIndex", 0)),
                totalSteps: max(0, readInt(fields, "totalSteps", 0)),
                status: readString(fields, "status", "paused"),
                lastCode: readString(fields, "lastCode", ""),
                updatedByLabel: readString(fields, "updatedByLabel", "Thiết bị khác"),
                updatedBySource: readString(fields, "updatedBySource", "web")
            )
            DispatchQueue.main.async { completion(progress) }
        }.resume()
    }

    private static func randomSessionSuffix(_ length: Int) -> String {
        let chars = Array("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")
        var out = ""
        for _ in 0..<length {
            out.append(chars[Int.random(in: 0..<chars.count)])
        }
        return out
    }

    private static func readStringArray(_ fields: [String: Any], _ key: String) -> [String] {
        guard let obj = fields[key] as? [String: Any],
              let arrObj = obj["arrayValue"] as? [String: Any],
              let values = arrObj["values"] as? [[String: Any]] else {
            return []
        }
        return values.compactMap { item in
            let s = (item["stringValue"] as? String ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
            return s.isEmpty ? nil : s
        }
    }

    private static func readTimestampIso(_ fields: [String: Any], _ key: String) -> String {
        guard let obj = fields[key] as? [String: Any],
              let val = obj["timestampValue"] as? String else {
            return ""
        }
        return val
    }

    private static func sha256Hex(_ input: String) -> String {
        let digest = SHA256.hash(data: Data(input.utf8))
        return digest.map { String(format: "%02x", $0) }.joined()
    }

    private static func computeEndProof(ownerSecret: String, sessionId: String) -> String {
        return sha256Hex(ownerSecret + ":" + sessionId)
    }

    private static func computeEndKeyHash(ownerSecret: String, sessionId: String) -> String {
        return sha256Hex(computeEndProof(ownerSecret: ownerSecret, sessionId: sessionId))
    }

    private static func parseCheckSessionDocument(docObj: [String: Any], fallbackChannelId: String) -> CheckSessionItem? {
        guard let fullName = docObj["name"] as? String,
              let fields = docObj["fields"] as? [String: Any] else { return nil }
        let docId = fullName.components(separatedBy: "/").last ?? ""
        let sessionName = readString(fields, "name", "").trimmingCharacters(in: .whitespacesAndNewlines)
        if docId.isEmpty || sessionName.isEmpty { return nil }
        let creator = readString(fields, "createdByLabel", "Chủ phiên")
        let rawMembers = readStringArray(fields, "members")
        let statusVal = readString(fields, "status", "active") == "completed" ? "completed" : "active"
        return CheckSessionItem(
            id: docId,
            channelId: readString(fields, "channelId", fallbackChannelId),
            name: sessionName,
            description: readString(fields, "description", ""),
            status: statusVal,
            createdByLabel: creator,
            createdBySource: readString(fields, "createdBySource", "web"),
            totalSteps: max(0, readInt(fields, "totalSteps", 0)),
            completedSteps: max(0, readInt(fields, "completedSteps", 0)),
            members: rawMembers.isEmpty ? [creator] : rawMembers,
            createdAtIso: readTimestampIso(fields, "createdAt"),
            updatedAtIso: readTimestampIso(fields, "updatedAt"),
            endedAtIso: readTimestampIso(fields, "endedAt")
        )
    }

    private static func fetchSingleCheckSession(
        channelId: String,
        sessionId: String,
        completion: @escaping (CheckSessionItem?, String?) -> Void
    ) {
        let encodedDb = databaseId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? databaseId
        let encodedCh = channelId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? channelId
        let encodedSid = sessionId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? sessionId
        let encodedKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? apiKey
        let urlStr = "https://firestore.googleapis.com/v1/projects/\\(projectId)/databases/\\(encodedDb)/documents/syncChannels/\\(encodedCh)/sessions/\\(encodedSid)?key=\\(encodedKey)"
        guard let url = URL(string: urlStr) else {
            completion(nil, "URL phiên kiểm không hợp lệ.")
            return
        }

        var req = URLRequest(url: url)
        req.httpMethod = "GET"
        req.timeoutInterval = 8
        req.setValue("application/json", forHTTPHeaderField: "Accept")

        URLSession.shared.dataTask(with: req) { data, response, err in
            if let err = err {
                completion(nil, "Lỗi mạng: " + err.localizedDescription)
                return
            }
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            if code == 404 {
                completion(nil, nil)
                return
            }
            guard (200...299).contains(code),
                  let data = data,
                  let docObj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
                completion(nil, "Không thể tải phiên kiểm (HTTP \\(code)).")
                return
            }
            completion(parseCheckSessionDocument(docObj: docObj, fallbackChannelId: channelId), nil)
        }.resume()
    }

    private static func fetchSessionRegistryIds(
        ownerSecret: String,
        completion: @escaping ([String], String?) -> Void
    ) {
        let store = BarcodeSharedStore.shared
        let encodedDb = databaseId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? databaseId
        let encodedSecret = ownerSecret.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? ownerSecret
        let encodedKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? apiKey
        let urlStr = "https://firestore.googleapis.com/v1/projects/\\(projectId)/databases/\\(encodedDb)/documents/sessionRegistries/\\(encodedSecret)?key=\\(encodedKey)"
        guard let url = URL(string: urlStr) else {
            completion([], "URL danh mục phiên không hợp lệ.")
            return
        }

        var req = URLRequest(url: url)
        req.httpMethod = "GET"
        req.timeoutInterval = 8
        req.setValue("application/json", forHTTPHeaderField: "Accept")

        URLSession.shared.dataTask(with: req) { data, response, err in
            if let err = err {
                completion([], "Lỗi mạng: " + err.localizedDescription)
                return
            }
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            if code == 404 {
                completion([], nil)
                return
            }
            guard (200...299).contains(code),
                  let data = data,
                  let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any],
                  let fields = root["fields"] as? [String: Any] else {
                completion([], "Không thể đọc danh mục phiên (HTTP \\(code)).")
                return
            }
            let ids = readStringArray(fields, "sessionIds").filter { store.isValidCheckSessionId($0) }
            completion(ids, nil)
        }.resume()
    }

    private static func syncSessionRegistry(
        ownerSecret: String,
        channelId: String,
        addingSessionId: String
    ) {
        let store = BarcodeSharedStore.shared
        guard store.isValidOwnerSecret(ownerSecret),
              store.isValidChannelId(channelId),
              store.isValidCheckSessionId(addingSessionId) else { return }

        fetchSessionRegistryIds(ownerSecret: ownerSecret) { existingIds, _ in
            var merged: [String] = [addingSessionId]
            for id in existingIds where id != addingSessionId && merged.count < 50 {
                merged.append(id)
            }
            let encodedDb = databaseId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? databaseId
            let encodedKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? apiKey
            let urlStr = "https://firestore.googleapis.com/v1/projects/\\(projectId)/databases/\\(encodedDb)/documents:commit?key=\\(encodedKey)"
            guard let url = URL(string: urlStr) else { return }

            let docName = "projects/\\(projectId)/databases/\\(databaseId)/documents/sessionRegistries/\\(ownerSecret)"
            let idVals = merged.map { ["stringValue": $0] }
            let writeObj: [String: Any] = [
                "update": [
                    "name": docName,
                    "fields": [
                        "channelId": ["stringValue": channelId],
                        "sessionIds": ["arrayValue": ["values": idVals]]
                    ]
                ],
                "updateTransforms": [
                    ["fieldPath": "updatedAt", "setToServerValue": "REQUEST_TIME"]
                ]
            ]

            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.timeoutInterval = 8
            req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
            req.httpBody = try? JSONSerialization.data(withJSONObject: ["writes": [writeObj]])
            URLSession.shared.dataTask(with: req) { _, _, _ in }.resume()
        }
    }

    private static func fetchOpenerCheckSessions(
        channelId: String,
        ownerSecret: String,
        completion: @escaping ([CheckSessionItem], String?) -> Void
    ) {
        fetchSessionRegistryIds(ownerSecret: ownerSecret) { sessionIds, err in
            if let err = err {
                DispatchQueue.main.async { completion([], err) }
                return
            }
            guard !sessionIds.isEmpty else {
                DispatchQueue.main.async { completion([], nil) }
                return
            }

            let encodedDb = databaseId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? databaseId
            let encodedKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? apiKey
            let urlStr = "https://firestore.googleapis.com/v1/projects/\\(projectId)/databases/\\(encodedDb)/documents:batchGet?key=\\(encodedKey)"
            guard let url = URL(string: urlStr) else {
                DispatchQueue.main.async { completion([], "URL batchGet không hợp lệ.") }
                return
            }

            let docPaths = sessionIds.prefix(50).map {
                "projects/\\(projectId)/databases/\\(databaseId)/documents/syncChannels/\\(channelId)/sessions/\\($0)"
            }
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.timeoutInterval = 8
            req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
            req.setValue("application/json", forHTTPHeaderField: "Accept")
            req.httpBody = try? JSONSerialization.data(withJSONObject: ["documents": docPaths])

            URLSession.shared.dataTask(with: req) { data, response, err in
                if let err = err {
                    DispatchQueue.main.async { completion([], "Lỗi mạng: " + err.localizedDescription) }
                    return
                }
                let code = (response as? HTTPURLResponse)?.statusCode ?? 0
                if (200...299).contains(code),
                   let data = data,
                   let rows = try? JSONSerialization.jsonObject(with: data) as? [[String: Any]] {
                    var items: [CheckSessionItem] = []
                    for row in rows {
                        if let docObj = row["found"] as? [String: Any],
                           let parsed = parseCheckSessionDocument(docObj: docObj, fallbackChannelId: channelId) {
                            items.append(parsed)
                        }
                    }
                    items.sort { a, b in
                        if a.status != b.status {
                            return a.status == "active"
                        }
                        let aKey = a.updatedAtIso.isEmpty ? a.createdAtIso : a.updatedAtIso
                        let bKey = b.updatedAtIso.isEmpty ? b.createdAtIso : b.updatedAtIso
                        return aKey > bKey
                    }
                    DispatchQueue.main.async { completion(items, nil) }
                    return
                }

                // Fallback: fetch each session individually so one missing/stale ID never fails the whole list
                let targetIds = Array(sessionIds.prefix(50))
                let group = DispatchGroup()
                let collectLock = NSLock()
                var collected: [CheckSessionItem] = []
                for sid in targetIds {
                    group.enter()
                    fetchSingleCheckSession(channelId: channelId, sessionId: sid) { item, _ in
                        if let item = item {
                            collectLock.lock()
                            collected.append(item)
                            collectLock.unlock()
                        }
                        group.leave()
                    }
                }
                group.notify(queue: .main) {
                    collected.sort { a, b in
                        if a.status != b.status {
                            return a.status == "active"
                        }
                        let aKey = a.updatedAtIso.isEmpty ? a.createdAtIso : a.updatedAtIso
                        let bKey = b.updatedAtIso.isEmpty ? b.createdAtIso : b.updatedAtIso
                        return aKey > bKey
                    }
                    completion(collected, nil)
                }
            }.resume()
        }
    }

    static func fetchCheckSessions(completion: @escaping ([CheckSessionItem], String?) -> Void) {
        let store = BarcodeSharedStore.shared
        let channelId = store.getChannelId().trimmingCharacters(in: .whitespacesAndNewlines)
        guard store.isValidChannelId(channelId) else {
            DispatchQueue.main.async { completion([], "Chưa có mã kênh phiên kiểm.") }
            return
        }

        // Added member mode: can ONLY view the specific check session they were invited to via QR
        if store.isInJoinedSession() {
            let joinedSid = store.getJoinedSessionId()
            guard store.isValidCheckSessionId(joinedSid) else {
                DispatchQueue.main.async { completion([], nil) }
                return
            }
            fetchSingleCheckSession(channelId: channelId, sessionId: joinedSid) { item, err in
                DispatchQueue.main.async {
                    if let item = item {
                        completion([item], nil)
                    } else {
                        completion([], err)
                    }
                }
            }
            return
        }

        // Opener mode: load only sessions registered under this account's private ownerSecret
        let ownerSecret = store.getOwnerSecret()
        guard store.isValidOwnerSecret(ownerSecret) else {
            DispatchQueue.main.async { completion([], nil) }
            return
        }
        fetchOpenerCheckSessions(channelId: channelId, ownerSecret: ownerSecret, completion: completion)
    }

    static func createCheckSession(
        name: String,
        description: String,
        totalSteps: Int,
        allowedEmailsRaw: String = "",
        completion: @escaping (Bool, String) -> Void
    ) {
        let store = BarcodeSharedStore.shared
        guard !store.isInJoinedSession() else {
            DispatchQueue.main.async { completion(false, "Chỉ người mở phiên (tài khoản chủ) mới có thể tạo phiên kiểm mới.") }
            return
        }

        let channelId = store.getChannelId().trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanName = String(name.trimmingCharacters(in: .whitespacesAndNewlines).prefix(80))
        let cleanDesc = String(description.trimmingCharacters(in: .whitespacesAndNewlines).prefix(300))

        guard store.isValidChannelId(channelId) else {
            DispatchQueue.main.async { completion(false, "Chưa đăng nhập hoặc chưa có mã kênh đồng bộ.") }
            return
        }
        guard !cleanName.isEmpty else {
            DispatchQueue.main.async { completion(false, "Vui lòng nhập tên phiên kiểm.") }
            return
        }

        let ownerSecret = store.getOrCreateOwnerSecret()
        let rawLabel = store.getAccountLabel().trimmingCharacters(in: .whitespacesAndNewlines)
        let creator = String((rawLabel.isEmpty ? "iPhone" : rawLabel).prefix(80))
        let safeTotal = max(0, min(100000, totalSteps))
        let tsHex = String(Int(Date().timeIntervalSince1970), radix: 36)
        let sessionId = "chk_" + tsHex + "_" + randomSessionSuffix(16)
        let endKeyHash = computeEndKeyHash(ownerSecret: ownerSecret, sessionId: sessionId)

        var allowedEmails: [String] = []
        let emailTokens = allowedEmailsRaw.components(separatedBy: CharacterSet(charactersIn: ",;\\n "))
        for rawToken in emailTokens {
            let cleanEmail = rawToken.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
            if cleanEmail.count >= 5, cleanEmail.count <= 120,
               cleanEmail.contains("@"), cleanEmail.contains("."),
               !allowedEmails.contains(cleanEmail), allowedEmails.count < 30 {
                allowedEmails.append(cleanEmail)
            }
        }
        let emailVals = allowedEmails.map { ["stringValue": $0] }

        let encodedDb = databaseId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? databaseId
        let encodedKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? apiKey
        let urlStr = "https://firestore.googleapis.com/v1/projects/\\(projectId)/databases/\\(encodedDb)/documents:commit?key=\\(encodedKey)"
        guard let url = URL(string: urlStr) else {
            DispatchQueue.main.async { completion(false, "URL không hợp lệ.") }
            return
        }

        let docName = "projects/\\(projectId)/databases/\\(databaseId)/documents/syncChannels/\\(channelId)/sessions/\\(sessionId)"
        let fields: [String: Any] = [
            "channelId": ["stringValue": channelId],
            "name": ["stringValue": cleanName],
            "description": ["stringValue": cleanDesc],
            "status": ["stringValue": "active"],
            "createdByLabel": ["stringValue": creator],
            "createdBySource": ["stringValue": "ios"],
            "totalSteps": ["integerValue": String(safeTotal)],
            "completedSteps": ["integerValue": "0"],
            "members": ["arrayValue": ["values": [["stringValue": creator]]]],
            "allowedEmails": ["arrayValue": ["values": emailVals]],
            "endKeyHash": ["stringValue": endKeyHash]
        ]
        let writeObj: [String: Any] = [
            "update": ["name": docName, "fields": fields],
            "updateTransforms": [
                ["fieldPath": "createdAt", "setToServerValue": "REQUEST_TIME"],
                ["fieldPath": "updatedAt", "setToServerValue": "REQUEST_TIME"]
            ]
        ]

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 8
        req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["writes": [writeObj]])

        URLSession.shared.dataTask(with: req) { _, response, err in
            if let err = err {
                DispatchQueue.main.async { completion(false, "Lỗi mạng: " + err.localizedDescription) }
                return
            }
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            if (200...299).contains(code) {
                syncSessionRegistry(ownerSecret: ownerSecret, channelId: channelId, addingSessionId: sessionId)
                DispatchQueue.main.async { completion(true, "Đã tạo phiên kiểm: " + cleanName) }
            } else {
                DispatchQueue.main.async { completion(false, "Không thể tạo phiên kiểm (HTTP \\(code)). Hãy đảm bảo tài khoản đã đồng bộ ít nhất 1 lần.") }
            }
        }.resume()
    }

    static func endCheckSession(
        sessionId: String,
        completedSteps: Int,
        totalSteps: Int,
        completion: @escaping (Bool, String) -> Void
    ) {
        let store = BarcodeSharedStore.shared
        guard !store.isInJoinedSession() else {
            DispatchQueue.main.async { completion(false, "Chỉ người mở phiên mới có thể kết thúc phiên kiểm này.") }
            return
        }

        let channelId = store.getChannelId().trimmingCharacters(in: .whitespacesAndNewlines)
        guard store.isValidChannelId(channelId), !sessionId.isEmpty else {
            DispatchQueue.main.async { completion(false, "Thiếu thông tin phiên kiểm.") }
            return
        }

        let ownerSecret = store.getOwnerSecret()
        guard store.isValidOwnerSecret(ownerSecret) else {
            DispatchQueue.main.async { completion(false, "Thiếu khóa xác thực người mở phiên. Hãy quét lại mã QR ghép nối tài khoản từ Web hoặc đăng nhập lại.") }
            return
        }

        let endProof = computeEndProof(ownerSecret: ownerSecret, sessionId: sessionId)
        let safeDone = max(0, min(100000, completedSteps))
        let safeTotal = max(0, min(100000, totalSteps))
        let encodedDb = databaseId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? databaseId
        let encodedKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? apiKey
        let urlStr = "https://firestore.googleapis.com/v1/projects/\\(projectId)/databases/\\(encodedDb)/documents:commit?key=\\(encodedKey)"
        guard let url = URL(string: urlStr) else {
            DispatchQueue.main.async { completion(false, "URL không hợp lệ.") }
            return
        }

        let docName = "projects/\\(projectId)/databases/\\(databaseId)/documents/syncChannels/\\(channelId)/sessions/\\(sessionId)"
        let fields: [String: Any] = [
            "status": ["stringValue": "completed"],
            "completedSteps": ["integerValue": String(safeDone)],
            "totalSteps": ["integerValue": String(safeTotal)],
            "endProof": ["stringValue": endProof]
        ]
        let writeObj: [String: Any] = [
            "update": ["name": docName, "fields": fields],
            "updateMask": ["fieldPaths": ["status", "completedSteps", "totalSteps", "endProof"]],
            "updateTransforms": [
                ["fieldPath": "endedAt", "setToServerValue": "REQUEST_TIME"],
                ["fieldPath": "updatedAt", "setToServerValue": "REQUEST_TIME"]
            ]
        ]

        var req = URLRequest(url: url)
        req.httpMethod = "POST"
        req.timeoutInterval = 8
        req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
        req.httpBody = try? JSONSerialization.data(withJSONObject: ["writes": [writeObj]])

        URLSession.shared.dataTask(with: req) { _, response, err in
            if let err = err {
                DispatchQueue.main.async { completion(false, "Lỗi mạng: " + err.localizedDescription) }
                return
            }
            let code = (response as? HTTPURLResponse)?.statusCode ?? 0
            if (200...299).contains(code) {
                DispatchQueue.main.async { completion(true, "Đã kết thúc phiên kiểm.") }
            } else if code == 403 {
                DispatchQueue.main.async { completion(false, "Chỉ người mở phiên mới có thể kết thúc phiên kiểm này.") }
            } else {
                DispatchQueue.main.async { completion(false, "Không thể kết thúc phiên kiểm (HTTP \\(code)).") }
            }
        }.resume()
    }

    static func appendMemberToSpecificSession(sessionId: String, memberLabel rawLabel: String) {
        let store = BarcodeSharedStore.shared
        let channelId = store.getChannelId().trimmingCharacters(in: .whitespacesAndNewlines)
        let cleanLabel = String(rawLabel.trimmingCharacters(in: .whitespacesAndNewlines).prefix(80))
        guard store.isValidChannelId(channelId),
              store.isValidCheckSessionId(sessionId),
              !cleanLabel.isEmpty else { return }

        fetchSingleCheckSession(channelId: channelId, sessionId: sessionId) { sess, _ in
            guard let sess = sess, sess.status == "active" else { return }
            let exists = sess.members.contains { $0.lowercased() == cleanLabel.lowercased() }
            if exists || sess.members.count >= 30 { return }

            let encodedDb = databaseId.addingPercentEncoding(withAllowedCharacters: .urlPathAllowed) ?? databaseId
            let encodedKey = apiKey.addingPercentEncoding(withAllowedCharacters: .urlQueryAllowed) ?? apiKey
            let urlStr = "https://firestore.googleapis.com/v1/projects/\\(projectId)/databases/\\(encodedDb)/documents:commit?key=\\(encodedKey)"
            guard let url = URL(string: urlStr) else { return }

            let updatedMembers = Array((sess.members + [cleanLabel]).prefix(30))
            let memberVals = updatedMembers.map { ["stringValue": $0] }
            let docName = "projects/\\(projectId)/databases/\\(databaseId)/documents/syncChannels/\\(channelId)/sessions/\\(sess.id)"
            let writeObj: [String: Any] = [
                "update": [
                    "name": docName,
                    "fields": ["members": ["arrayValue": ["values": memberVals]]]
                ],
                "updateMask": ["fieldPaths": ["members"]],
                "updateTransforms": [
                    ["fieldPath": "updatedAt", "setToServerValue": "REQUEST_TIME"]
                ]
            ]
            var req = URLRequest(url: url)
            req.httpMethod = "POST"
            req.timeoutInterval = 5
            req.setValue("application/json; charset=utf-8", forHTTPHeaderField: "Content-Type")
            req.httpBody = try? JSONSerialization.data(withJSONObject: ["writes": [writeObj]])
            URLSession.shared.dataTask(with: req) { _, _, _ in }.resume()
        }
    }

    private static func generateRandomChannelId() -> String {
        let chars = Array("abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789")
        var result = "qrb_"
        for _ in 0..<24 {
            result.append(chars[Int.random(in: 0..<chars.count)])
        }
        return result
    }

    private static func mapFirebaseAuthError(_ rawCode: String, isSignUp: Bool) -> String {
        let code = rawCode.uppercased()
        if code.contains("INVALID_LOGIN_CREDENTIALS") || code.contains("EMAIL_NOT_FOUND") || code.contains("INVALID_PASSWORD") {
            return "Email hoặc mật khẩu không chính xác."
        }
        if code.contains("EMAIL_EXISTS") {
            return "Email này đã được đăng ký. Hãy chuyển sang tab Đăng nhập."
        }
        if code.contains("WEAK_PASSWORD") {
            return "Mật khẩu quá yếu. Vui lòng nhập tối thiểu 6 ký tự."
        }
        if code.contains("INVALID_EMAIL") {
            return "Địa chỉ email không hợp lệ."
        }
        if code.contains("TOO_MANY_ATTEMPTS") {
            return "Thử quá nhiều lần. Vui lòng đợi ít phút rồi thử lại."
        }
        if code.contains("USER_DISABLED") {
            return "Tài khoản này đã bị vô hiệu hóa."
        }
        if !rawCode.isEmpty {
            return (isSignUp ? "Đăng ký thất bại: " : "Đăng nhập thất bại: ") + rawCode
        }
        return isSignUp ? "Không thể tạo tài khoản. Vui lòng thử lại." : "Không thể đăng nhập. Vui lòng thử lại."
    }

    private static func readString(_ fields: [String: Any], _ key: String, _ fallback: String) -> String {
        guard let obj = fields[key] as? [String: Any],
              let val = obj["stringValue"] as? String, !val.isEmpty else {
            return fallback
        }
        return val
    }

    private static func readInt(_ fields: [String: Any], _ key: String, _ fallback: Int) -> Int {
        guard let obj = fields[key] as? [String: Any] else { return fallback }
        if let str = obj["integerValue"] as? String, let parsed = Int(str) {
            return parsed
        }
        if let num = obj["integerValue"] as? Int {
            return num
        }
        if let dbl = obj["doubleValue"] as? Double {
            return Int(dbl)
        }
        return fallback
    }

    private static func readBool(_ fields: [String: Any], _ key: String, _ fallback: Bool) -> Bool {
        guard let obj = fields[key] as? [String: Any],
              let val = obj["booleanValue"] as? Bool else {
            return fallback
        }
        return val
    }
}
`;

  const iosAppUpdaterSwift = `import Foundation
import UIKit

struct IosReleaseUpdateInfo: Equatable {
    let tagName: String
    let versionName: String
    let ipaDownloadUrl: String
    let assetName: String
    let assetSizeBytes: Int64
    let releaseNotes: String
    let htmlUrl: String
    let isNewer: Bool
}

enum IosAppUpdater {
    static func checkForUpdate(completion: @escaping (Result<IosReleaseUpdateInfo, Error>) -> Void) {
        let repo = BarcodeSharedStore.shared.getGithubRepo()
        guard let url = URL(string: "https://api.github.com/repos/\\(repo)/releases/latest") else {
            DispatchQueue.main.async {
                completion(.failure(NSError(domain: "QRBatchUpdater", code: 1, userInfo: [NSLocalizedDescriptionKey: "Tên kho GitHub không hợp lệ."])))
            }
            return
        }

        var req = URLRequest(url: url)
        req.httpMethod = "GET"
        req.timeoutInterval = 10
        req.setValue("application/vnd.github+json", forHTTPHeaderField: "Accept")
        req.setValue("QRBatch-iOS-App", forHTTPHeaderField: "User-Agent")

        URLSession.shared.dataTask(with: req) { data, response, error in
            if let error = error {
                DispatchQueue.main.async { completion(.failure(error)) }
                return
            }

            let statusCode = (response as? HTTPURLResponse)?.statusCode ?? 0
            guard (200...299).contains(statusCode),
                  let data = data,
                  let root = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else {
                let err = NSError(domain: "QRBatchUpdater", code: statusCode, userInfo: [NSLocalizedDescriptionKey: "Không thể kiểm tra bản phát hành mới (HTTP \\(statusCode))."])
                DispatchQueue.main.async { completion(.failure(err)) }
                return
            }

            let tagName = (root["tag_name"] as? String) ?? "v\\(BarcodeSharedStore.currentVersionName)"
            let versionName = cleanVersion(tagName)
            let htmlUrl = (root["html_url"] as? String) ?? "https://github.com/\\(repo)/releases/latest"
            let releaseNotes = ((root["body"] as? String) ?? "").trimmingCharacters(in: .whitespacesAndNewlines)

            let assets = (root["assets"] as? [[String: Any]]) ?? []
            let ipaAsset = assets.first { asset in
                guard let name = asset["name"] as? String,
                      let dl = asset["browser_download_url"] as? String else { return false }
                let size = (asset["size"] as? NSNumber)?.int64Value ?? 0
                return name.lowercased().hasSuffix(".ipa") && dl.hasPrefix("https://") && size > 10_000
            }

            let isNewer = compareSemver(versionName, BarcodeSharedStore.currentVersionName) > 0
            guard let validIpaAsset = ipaAsset,
                  let ipaUrl = validIpaAsset["browser_download_url"] as? String else {
                let msg = isNewer
                    ? "Bản \\(tagName) đang được GitHub Actions biên dịch file .IPA (~2-3 phút). Vui lòng bấm kiểm tra lại sau ít phút."
                    : "Bản phát hành \\(tagName) chưa có file .IPA."
                let err = NSError(domain: "QRBatchUpdater", code: 202, userInfo: [NSLocalizedDescriptionKey: msg])
                DispatchQueue.main.async { completion(.failure(err)) }
                return
            }

            let assetName = (validIpaAsset["name"] as? String) ?? "QRBatch-iOS-Keyboard.ipa"
            let sizeBytes = (validIpaAsset["size"] as? NSNumber)?.int64Value ?? 0

            let info = IosReleaseUpdateInfo(
                tagName: tagName,
                versionName: versionName,
                ipaDownloadUrl: ipaUrl,
                assetName: assetName,
                assetSizeBytes: sizeBytes,
                releaseNotes: releaseNotes,
                htmlUrl: htmlUrl,
                isNewer: isNewer
            )
            DispatchQueue.main.async { completion(.success(info)) }
        }.resume()
    }

    static func cleanVersion(_ raw: String) -> String {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        if trimmed.lowercased().hasPrefix("v") {
            return String(trimmed.dropFirst())
        }
        return trimmed
    }

    static func compareSemver(_ a: String, _ b: String) -> Int {
        let pa = cleanVersion(a).split(separator: ".").map { Int($0.filter { $0.isNumber }) ?? 0 }
        let pb = cleanVersion(b).split(separator: ".").map { Int($0.filter { $0.isNumber }) ?? 0 }
        let count = max(pa.count, pb.count, 3)
        for i in 0..<count {
            let va = i < pa.count ? pa[i] : 0
            let vb = i < pb.count ? pb[i] : 0
            if va > vb { return 1 }
            if va < vb { return -1 }
        }
        return 0
    }

    static func formatBytes(_ bytes: Int64) -> String {
        guard bytes > 0 else { return "" }
        let mb = Double(bytes) / (1024.0 * 1024.0)
        if mb >= 1.0 {
            return String(format: "%.1f MB", mb)
        }
        return "\\(max(1, bytes / 1024)) KB"
    }

    static func isInstalledViaTrollStore() -> Bool {
        let containerUrl = Bundle.main.bundleURL.deletingLastPathComponent()
        let markers = ["_TrollStore", "_TrollStoreLite"]
        for marker in markers {
            if FileManager.default.fileExists(atPath: containerUrl.appendingPathComponent(marker).path) {
                return true
            }
        }
        return false
    }

    static func preferredOneTapInstaller(for ipaUrl: String) -> (name: String, url: URL, isTrollStore: Bool)? {
        var allowed = CharacterSet.urlQueryAllowed
        allowed.remove(charactersIn: "&=?+#%")
        guard let encoded = ipaUrl.addingPercentEncoding(withAllowedCharacters: allowed) else {
            return nil
        }

        // Only offer TrollStore's apple-magnifier:// scheme when this app was genuinely installed via TrollStore.
        // On stock iOS, Apple's built-in Magnifier ("Kính lúp") always registers apple-magnifier:// and would open instead!
        if isInstalledViaTrollStore(),
           let tsUrl = URL(string: "apple-magnifier://install?url=\\(encoded)"),
           UIApplication.shared.canOpenURL(tsUrl) {
            return ("TrollStore", tsUrl, true)
        }

        let candidates: [(String, String)] = [
            ("SideStore", "sidestore://install?url=\\(encoded)"),
            ("AltStore", "altstore://install?url=\\(encoded)"),
        ]
        for (name, str) in candidates {
            if let url = URL(string: str), UIApplication.shared.canOpenURL(url) {
                return (name, url, false)
            }
        }
        return nil
    }

    static func downloadIpaToTemp(from ipaUrl: String, fileName: String, completion: @escaping (Result<URL, Error>) -> Void) {
        guard let url = URL(string: ipaUrl) else {
            DispatchQueue.main.async {
                completion(.failure(NSError(domain: "QRBatchUpdater", code: 10, userInfo: [NSLocalizedDescriptionKey: "Liên kết file .IPA không hợp lệ."])))
            }
            return
        }

        var req = URLRequest(url: url)
        req.httpMethod = "GET"
        req.timeoutInterval = 60
        req.cachePolicy = .reloadIgnoringLocalCacheData
        req.setValue("QRBatch-iOS-App", forHTTPHeaderField: "User-Agent")

        URLSession.shared.downloadTask(with: req) { tempUrl, response, error in
            if let error = error {
                DispatchQueue.main.async { completion(.failure(error)) }
                return
            }
            let statusCode = (response as? HTTPURLResponse)?.statusCode ?? 0
            guard (200...299).contains(statusCode), let tempUrl = tempUrl else {
                let err = NSError(domain: "QRBatchUpdater", code: statusCode, userInfo: [NSLocalizedDescriptionKey: "Không tải được file .IPA (HTTP \\(statusCode))."])
                DispatchQueue.main.async { completion(.failure(err)) }
                return
            }

            let trimmed = fileName.trimmingCharacters(in: .whitespacesAndNewlines)
            let safeName = trimmed.isEmpty ? "QRBatch-iOS-Keyboard.ipa" : trimmed
            let destUrl = FileManager.default.temporaryDirectory.appendingPathComponent(safeName)
            do {
                if FileManager.default.fileExists(atPath: destUrl.path) {
                    try FileManager.default.removeItem(at: destUrl)
                }
                try FileManager.default.copyItem(at: tempUrl, to: destUrl)
                DispatchQueue.main.async { completion(.success(destUrl)) }
            } catch {
                DispatchQueue.main.async { completion(.failure(error)) }
            }
        }.resume()
    }
}
`;

  const googleWebAuthManagerSwift = `import AuthenticationServices
import UIKit

final class GoogleWebAuthManager: NSObject, ASWebAuthenticationPresentationContextProviding {
    static let shared = GoogleWebAuthManager()
    private var activeSession: ASWebAuthenticationSession?

    func startGoogleSignIn(completion: @escaping (Result<QrAccountPayload, Error>) -> Void) {
        let base = BarcodeSharedStore.defaultWebAppUrl.trimmingCharacters(in: CharacterSet(charactersIn: "/ "))
        guard let authUrl = URL(string: "\\(base)/?mobile_auth=google") else {
            completion(.failure(NSError(domain: "QRBatchAuth", code: 1, userInfo: [NSLocalizedDescriptionKey: "Liên kết đăng nhập Google không hợp lệ."])))
            return
        }

        let session = ASWebAuthenticationSession(url: authUrl, callbackURLScheme: "qrbatch") { [weak self] callbackURL, error in
            self?.activeSession = nil
            if let error = error {
                let nsErr = error as NSError
                if nsErr.domain == ASWebAuthenticationSessionErrorDomain && nsErr.code == ASWebAuthenticationSessionError.canceledLogin.rawValue {
                    completion(.failure(NSError(domain: "QRBatchAuth", code: 0, userInfo: [NSLocalizedDescriptionKey: "Đã hủy đăng nhập Google."])))
                } else {
                    completion(.failure(error))
                }
                return
            }

            guard let callbackURL = callbackURL,
                  let payload = BarcodeSharedStore.shared.parseQrPayload(from: callbackURL.absoluteString) else {
                completion(.failure(NSError(domain: "QRBatchAuth", code: 2, userInfo: [NSLocalizedDescriptionKey: "Không nhận được mã kênh đồng bộ từ Google."])))
                return
            }

            completion(.success(payload))
        }

        session.presentationContextProvider = self
        session.prefersEphemeralWebBrowserSession = false
        activeSession = session
        session.start()
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        let scenes = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }
        if let keyWindow = scenes.flatMap({ $0.windows }).first(where: { $0.isKeyWindow }) {
            return keyWindow
        }
        if let firstWindow = scenes.first?.windows.first {
            return firstWindow
        }
        return ASPresentationAnchor()
    }
}
`;

  const keyboardViewControllerSwift = `import UIKit

private struct AppleDeckPalette {
    let background: UIColor
    let surfaceVariant: UIColor
    let skuBoxBg: UIColor
    let onSurface: UIColor
    let onSurfaceVariant: UIColor
    let outlineVariant: UIColor
    let primary: UIColor
    let primaryContainer: UIColor
    let onPrimaryContainer: UIColor
    let skuCodeColor: UIColor
    let cobalt: UIColor
    let syncGreen: UIColor
    let darkOnPrimary: UIColor
    let pinAmber: UIColor
    let deleteRed: UIColor

    static func resolve(isDark: Bool) -> AppleDeckPalette {
        if isDark {
            return AppleDeckPalette(
                background: Self.hex("#0F1117"),
                surfaceVariant: Self.hex("#181B24"),
                skuBoxBg: Self.hex("#181B24"),
                onSurface: Self.hex("#F9FAFB"),
                onSurfaceVariant: Self.hex("#9CA3AF"),
                outlineVariant: Self.hex("#2D3240"),
                primary: Self.hex("#60A5FA"),
                primaryContainer: Self.hex("#1E3A8A"),
                onPrimaryContainer: Self.hex("#DBEAFE"),
                skuCodeColor: Self.hex("#10B981"),
                cobalt: Self.hex("#1D4ED8"),
                syncGreen: Self.hex("#10B981"),
                darkOnPrimary: Self.hex("#0F172A"),
                pinAmber: Self.hex("#B45309"),
                deleteRed: Self.hex("#DC2626")
            )
        } else {
            return AppleDeckPalette(
                background: Self.hex("#FFFFFF"),
                surfaceVariant: Self.hex("#F3F4F6"),
                skuBoxBg: Self.hex("#F8F9FB"),
                onSurface: Self.hex("#111827"),
                onSurfaceVariant: Self.hex("#6A707E"),
                outlineVariant: Self.hex("#E5E7EB"),
                primary: Self.hex("#1D4ED8"),
                primaryContainer: Self.hex("#EFF6FF"),
                onPrimaryContainer: Self.hex("#1E40AF"),
                skuCodeColor: Self.hex("#1D4ED8"),
                cobalt: Self.hex("#1D4ED8"),
                syncGreen: Self.hex("#10B981"),
                darkOnPrimary: Self.hex("#0F172A"),
                pinAmber: Self.hex("#B45309"),
                deleteRed: Self.hex("#DC2626")
            )
        }
    }

    static func hex(_ hex: String) -> UIColor {
        let clean = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var rgb: UInt64 = 0
        Scanner(string: clean).scanHexInt64(&rgb)
        let r = CGFloat((rgb & 0xFF0000) >> 16) / 255.0
        let g = CGFloat((rgb & 0x00FF00) >> 8) / 255.0
        let b = CGFloat(rgb & 0x0000FF) / 255.0
        return UIColor(red: r, green: g, blue: b, alpha: 1.0)
    }
}

final class KeyboardViewController: UIInputViewController {

    private let delayOptions: [(ms: Int, shortLabel: String, fullLabel: String)] = [
        (150, "0.15s", "0.15s / mã"),
        (250, "0.25s", "0.25s / mã"),
        (400, "0.4s", "0.4s / mã"),
        (600, "0.6s", "0.6s / mã"),
        (1000, "1.0s", "1.0s / mã"),
        (1500, "1.5s", "1.5s / mã"),
        (2000, "2.0s", "2.0s / mã"),
        (3000, "3.0s", "3.0s / mã"),
        (5000, "5.0s", "5.0s / mã"),
    ]

    private let store = BarcodeSharedStore.shared
    private var queue: [ScanStepEntry] = []
    private var cursorIndex: Int = 0
    private var isAutoFiring: Bool = false
    private var isSyncing: Bool = false
    private var statusMessage: String = ""
    private var lastSyncedChannelId: String = ""
    private var autoFireWorkItem: DispatchWorkItem?
    private var heightConstraint: NSLayoutConstraint?

    // Row 1
    private let statusDot = UIView()
    private let progressLabel = UILabel()
    private let globeButton = UIButton(type: .system)
    private let syncPillButton = UIButton(type: .system)
    private let resetPillButton = UIButton(type: .system)
    private let themePillButton = UIButton(type: .system)

    // Row 2
    private let skuBox = UIView()
    private let skuCodeLabel = UILabel()
    private let skuSeqLabel = UILabel()
    private let statusSubLabel = UILabel()

    // Row 3
    private let prevButton = UIButton(type: .system)
    private let playPauseButton = UIButton(type: .system)
    private let stepOneButton = UIButton(type: .system)
    private let nextButton = UIButton(type: .system)

    // Row 4
    private let delaySelectContainer = UIControl()
    private let delayClockIcon = UIImageView()
    private let delayValueLabel = UILabel()
    private let delayChevronIcon = UIImageView()
    private let enterToggleButton = UIButton(type: .system)
    private let backspaceButton = UIButton(type: .system)
    private let returnKeyButton = UIButton(type: .system)

    // In-keyboard Apple-style Delay Picker Overlay
    private let delayOverlayBackdrop = UIView()
    private let delayOverlayCard = UIView()
    private let delayOverlayTitle = UILabel()
    private let delayOverlayCloseBtn = UIButton(type: .system)
    private var delayOptionButtons: [(ms: Int, button: UIButton)] = []

    override func viewDidLoad() {
        super.viewDidLoad()
        buildAppleScannerDeck()
        buildDelayPickerOverlay()
        reloadFromStore()
        refreshUI()
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        globeButton.isHidden = !needsInputModeSwitchKey
        let prevChannel = lastSyncedChannelId
        reloadFromStore()
        let activeChannel = store.getChannelId()
        let channelChanged = !activeChannel.isEmpty && !prevChannel.isEmpty && activeChannel != prevChannel
        if !activeChannel.isEmpty && !queue.isEmpty {
            lastSyncedChannelId = activeChannel
        }
        if !isAutoFiring && store.shouldAutoResumeAutoFire() && !queue.isEmpty && cursorIndex < queue.count {
            isAutoFiring = true
            statusMessage = "Đang tự động nhập tiếp lượt \\(cursorIndex + 1)/\\(queue.count)..."
            refreshUI()
            scheduleNextAutoFire(delaySec: max(0.25, Double(store.getFireIntervalMs()) / 1000.0))
        } else {
            refreshUI()
            if !queue.isEmpty && !channelChanged && !isSyncing && hasFullAccess && !activeChannel.isEmpty {
                pullRemoteProgress(silent: true)
            }
        }
        if (queue.isEmpty || channelChanged) && !isSyncing && hasFullAccess && !activeChannel.isEmpty {
            triggerKeyboardSync(silent: true)
        }
    }

    override func viewWillDisappear(_ animated: Bool) {
        if isAutoFiring && cursorIndex < queue.count {
            store.setAutoFireResumeActive(true, windowSec: 20.0)
            stopAutoFire(clearResume: false)
            pushProgressToCloud(status: "paused")
        } else {
            stopAutoFire(clearResume: true)
        }
        hideDelayPicker()
        super.viewWillDisappear(animated)
    }

    override func traitCollectionDidChange(_ previousTraitCollection: UITraitCollection?) {
        super.traitCollectionDidChange(previousTraitCollection)
        if store.getThemeMode() == .system {
            applyTheme()
        }
    }

    private func isDarkActive() -> Bool {
        switch store.getThemeMode() {
        case .dark: return true
        case .light: return false
        case .system: return traitCollection.userInterfaceStyle == .dark
        }
    }

    private func buildAppleScannerDeck() {
        let rootStack = UIStackView()
        rootStack.axis = .vertical
        rootStack.spacing = 12
        rootStack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(rootStack)

        let hc = view.heightAnchor.constraint(equalToConstant: 244)
        hc.priority = UILayoutPriority(999)
        hc.isActive = true
        heightConstraint = hc

        NSLayoutConstraint.activate([
            rootStack.topAnchor.constraint(equalTo: view.topAnchor, constant: 14),
            rootStack.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 14),
            rootStack.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -14),
            rootStack.bottomAnchor.constraint(lessThanOrEqualTo: view.bottomAnchor, constant: -14),
        ])

        // MARK: Row 1 — Top Status & Utility Bar
        let topRow = UIStackView()
        topRow.axis = .horizontal
        topRow.alignment = .center
        topRow.spacing = 6

        statusDot.translatesAutoresizingMaskIntoConstraints = false
        statusDot.layer.cornerRadius = 4
        NSLayoutConstraint.activate([
            statusDot.widthAnchor.constraint(equalToConstant: 8),
            statusDot.heightAnchor.constraint(equalToConstant: 8),
        ])

        progressLabel.font = UIFont.monospacedDigitSystemFont(ofSize: 15, weight: .semibold)
        progressLabel.setContentHuggingPriority(.required, for: .horizontal)

        configureCompactSymbolButton(globeButton, symbol: "globe", size: 13)
        globeButton.layer.cornerRadius = 14
        globeButton.layer.borderWidth = 1
        globeButton.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            globeButton.widthAnchor.constraint(equalToConstant: 28),
            globeButton.heightAnchor.constraint(equalToConstant: 28),
        ])
        globeButton.addTarget(self, action: #selector(handleSwitchKeyboard), for: .touchUpInside)
        globeButton.isHidden = !needsInputModeSwitchKey

        let topSpacer = UIView()
        topSpacer.setContentHuggingPriority(.defaultLow, for: .horizontal)

        configureTopPill(syncPillButton, symbol: "arrow.triangle.2.circlepath", title: "Đồng bộ", action: #selector(handleSyncTap))
        configureTopPill(resetPillButton, symbol: "arrow.counterclockwise", title: "0", action: #selector(handleResetTap))
        configureTopPill(themePillButton, symbol: "circle.lefthalf.filled", title: "Hệ thống", action: #selector(handleCycleThemeTap))

        let pillsStack = UIStackView(arrangedSubviews: [syncPillButton, resetPillButton, themePillButton])
        pillsStack.axis = .horizontal
        pillsStack.alignment = .center
        pillsStack.spacing = 4

        topRow.addArrangedSubview(statusDot)
        topRow.addArrangedSubview(progressLabel)
        topRow.addArrangedSubview(globeButton)
        topRow.addArrangedSubview(topSpacer)
        topRow.addArrangedSubview(pillsStack)
        rootStack.addArrangedSubview(topRow)

        // MARK: Row 2 — Active SKU Display Box
        skuBox.layer.cornerRadius = 14
        skuBox.layer.borderWidth = 1
        skuBox.translatesAutoresizingMaskIntoConstraints = false

        let skuVStack = UIStackView()
        skuVStack.axis = .vertical
        skuVStack.spacing = 4
        skuVStack.translatesAutoresizingMaskIntoConstraints = false
        skuBox.addSubview(skuVStack)

        NSLayoutConstraint.activate([
            skuVStack.topAnchor.constraint(equalTo: skuBox.topAnchor, constant: 10),
            skuVStack.bottomAnchor.constraint(equalTo: skuBox.bottomAnchor, constant: -10),
            skuVStack.leadingAnchor.constraint(equalTo: skuBox.leadingAnchor, constant: 12),
            skuVStack.trailingAnchor.constraint(equalTo: skuBox.trailingAnchor, constant: -12),
        ])

        let skuTopLine = UIStackView()
        skuTopLine.axis = .horizontal
        skuTopLine.alignment = .center
        skuTopLine.spacing = 8

        skuCodeLabel.font = UIFont.monospacedSystemFont(ofSize: 12.5, weight: .semibold)
        skuCodeLabel.lineBreakMode = .byTruncatingMiddle
        skuCodeLabel.setContentCompressionResistancePriority(.defaultLow, for: .horizontal)

        skuSeqLabel.font = UIFont.monospacedSystemFont(ofSize: 11, weight: .medium)
        skuSeqLabel.setContentHuggingPriority(.required, for: .horizontal)
        skuSeqLabel.setContentCompressionResistancePriority(.required, for: .horizontal)

        skuTopLine.addArrangedSubview(skuCodeLabel)
        skuTopLine.addArrangedSubview(skuSeqLabel)

        statusSubLabel.font = UIFont.monospacedDigitSystemFont(ofSize: 12, weight: .regular)
        statusSubLabel.lineBreakMode = .byTruncatingTail

        skuVStack.addArrangedSubview(skuTopLine)
        skuVStack.addArrangedSubview(statusSubLabel)
        rootStack.addArrangedSubview(skuBox)

        // MARK: Row 3 — Primary Transport & Action Row (44pt | 1fr | 1fr | 44pt)
        let actionRow = UIStackView()
        actionRow.axis = .horizontal
        actionRow.alignment = .fill
        actionRow.spacing = 8

        configureSquareNavButton(prevButton, symbol: "chevron.left", action: #selector(handlePrevTap))
        configureSquareNavButton(nextButton, symbol: "chevron.right", action: #selector(handleNextTap))

        playPauseButton.layer.cornerRadius = 12
        playPauseButton.titleLabel?.font = UIFont.systemFont(ofSize: 13.5, weight: .semibold)
        playPauseButton.heightAnchor.constraint(equalToConstant: 44).isActive = true
        playPauseButton.imageEdgeInsets = UIEdgeInsets(top: 0, left: 0, bottom: 0, right: 5)
        playPauseButton.titleEdgeInsets = UIEdgeInsets(top: 0, left: 3, bottom: 0, right: 0)
        playPauseButton.addTarget(self, action: #selector(handleToggleAutoFire), for: .touchUpInside)

        stepOneButton.layer.cornerRadius = 12
        stepOneButton.titleLabel?.font = UIFont.systemFont(ofSize: 13.5, weight: .semibold)
        stepOneButton.setTitle("+1 Mã", for: .normal)
        let retImg = UIImage(systemName: "return", withConfiguration: UIImage.SymbolConfiguration(pointSize: 13, weight: .semibold))
        stepOneButton.setImage(retImg, for: .normal)
        stepOneButton.semanticContentAttribute = .forceRightToLeft
        stepOneButton.imageEdgeInsets = UIEdgeInsets(top: 0, left: 5, bottom: 0, right: 0)
        stepOneButton.heightAnchor.constraint(equalToConstant: 44).isActive = true
        stepOneButton.addTarget(self, action: #selector(handleStepOneTap), for: .touchUpInside)

        actionRow.addArrangedSubview(prevButton)
        actionRow.addArrangedSubview(playPauseButton)
        actionRow.addArrangedSubview(stepOneButton)
        actionRow.addArrangedSubview(nextButton)
        playPauseButton.widthAnchor.constraint(equalTo: stepOneButton.widthAnchor).isActive = true
        rootStack.addArrangedSubview(actionRow)

        // MARK: Row 4 — Bottom Controls: Seconds Select + Compact Keycaps
        let bottomRow = UIStackView()
        bottomRow.axis = .horizontal
        bottomRow.alignment = .center
        bottomRow.spacing = 8

        delaySelectContainer.layer.cornerRadius = 12
        delaySelectContainer.layer.borderWidth = 1
        delaySelectContainer.translatesAutoresizingMaskIntoConstraints = false
        delaySelectContainer.heightAnchor.constraint(equalToConstant: 36).isActive = true
        delaySelectContainer.setContentHuggingPriority(.defaultLow, for: .horizontal)
        delaySelectContainer.setContentCompressionResistancePriority(.defaultHigh, for: .horizontal)
        delaySelectContainer.addTarget(self, action: #selector(handleToggleDelayPicker), for: .touchUpInside)

        delayClockIcon.image = UIImage(systemName: "clock", withConfiguration: UIImage.SymbolConfiguration(pointSize: 14, weight: .medium))
        delayClockIcon.contentMode = .scaleAspectFit
        delayClockIcon.translatesAutoresizingMaskIntoConstraints = false
        delayClockIcon.widthAnchor.constraint(equalToConstant: 16).isActive = true
        delayClockIcon.heightAnchor.constraint(equalToConstant: 16).isActive = true

        delayValueLabel.font = UIFont.monospacedSystemFont(ofSize: 12, weight: .semibold)
        delayValueLabel.adjustsFontSizeToFitWidth = true
        delayValueLabel.minimumScaleFactor = 0.85
        delayValueLabel.setContentHuggingPriority(.defaultLow, for: .horizontal)
        delayValueLabel.setContentCompressionResistancePriority(.required, for: .horizontal)
        delayValueLabel.translatesAutoresizingMaskIntoConstraints = false

        delayChevronIcon.image = UIImage(systemName: "chevron.up.chevron.down", withConfiguration: UIImage.SymbolConfiguration(pointSize: 11, weight: .semibold))
        delayChevronIcon.contentMode = .scaleAspectFit
        delayChevronIcon.translatesAutoresizingMaskIntoConstraints = false
        delayChevronIcon.widthAnchor.constraint(equalToConstant: 12).isActive = true
        delayChevronIcon.heightAnchor.constraint(equalToConstant: 14).isActive = true

        let delayInner = UIStackView(arrangedSubviews: [delayClockIcon, delayValueLabel, delayChevronIcon])
        delayInner.axis = .horizontal
        delayInner.alignment = .center
        delayInner.spacing = 6
        delayInner.isUserInteractionEnabled = false
        delayInner.translatesAutoresizingMaskIntoConstraints = false
        delaySelectContainer.addSubview(delayInner)

        NSLayoutConstraint.activate([
            delayInner.leadingAnchor.constraint(equalTo: delaySelectContainer.leadingAnchor, constant: 10),
            delayInner.trailingAnchor.constraint(equalTo: delaySelectContainer.trailingAnchor, constant: -10),
            delayInner.centerYAnchor.constraint(equalTo: delaySelectContainer.centerYAnchor),
        ])

        // Compact Keycaps on right
        let enterImg = UIImage(systemName: "return", withConfiguration: UIImage.SymbolConfiguration(pointSize: 11.5, weight: .semibold))
        enterToggleButton.setImage(enterImg, for: .normal)
        enterToggleButton.setTitle(" Enter", for: .normal)
        enterToggleButton.titleLabel?.font = UIFont.systemFont(ofSize: 11.5, weight: .semibold)
        enterToggleButton.layer.cornerRadius = 8
        enterToggleButton.layer.borderWidth = 1
        enterToggleButton.contentEdgeInsets = UIEdgeInsets(top: 0, left: 9, bottom: 0, right: 9)
        enterToggleButton.heightAnchor.constraint(equalToConstant: 36).isActive = true
        enterToggleButton.setContentHuggingPriority(.required, for: .horizontal)
        enterToggleButton.addTarget(self, action: #selector(handleEnterToggleTap), for: .touchUpInside)

        configureCompactKeycap(backspaceButton, symbol: "delete.left", action: #selector(handleClearTap))
        configureCompactKeycap(returnKeyButton, symbol: "return.left", action: #selector(handleManualEnterTap))

        let keycapsStack = UIStackView(arrangedSubviews: [enterToggleButton, backspaceButton, returnKeyButton])
        keycapsStack.axis = .horizontal
        keycapsStack.alignment = .center
        keycapsStack.spacing = 4
        keycapsStack.setContentHuggingPriority(.required, for: .horizontal)

        bottomRow.addArrangedSubview(delaySelectContainer)
        bottomRow.addArrangedSubview(keycapsStack)
        rootStack.addArrangedSubview(bottomRow)
    }

    private func buildDelayPickerOverlay() {
        delayOverlayBackdrop.translatesAutoresizingMaskIntoConstraints = false
        delayOverlayBackdrop.isHidden = true
        view.addSubview(delayOverlayBackdrop)

        NSLayoutConstraint.activate([
            delayOverlayBackdrop.topAnchor.constraint(equalTo: view.topAnchor),
            delayOverlayBackdrop.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            delayOverlayBackdrop.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            delayOverlayBackdrop.trailingAnchor.constraint(equalTo: view.trailingAnchor),
        ])

        delayOverlayCard.translatesAutoresizingMaskIntoConstraints = false
        delayOverlayCard.layer.cornerRadius = 16
        delayOverlayCard.layer.borderWidth = 1
        delayOverlayBackdrop.addSubview(delayOverlayCard)

        NSLayoutConstraint.activate([
            delayOverlayCard.topAnchor.constraint(equalTo: delayOverlayBackdrop.topAnchor, constant: 10),
            delayOverlayCard.bottomAnchor.constraint(equalTo: delayOverlayBackdrop.bottomAnchor, constant: -10),
            delayOverlayCard.leadingAnchor.constraint(equalTo: delayOverlayBackdrop.leadingAnchor, constant: 12),
            delayOverlayCard.trailingAnchor.constraint(equalTo: delayOverlayBackdrop.trailingAnchor, constant: -12),
        ])

        let header = UIStackView()
        header.axis = .horizontal
        header.alignment = .center

        delayOverlayTitle.text = "Chọn độ trễ nhập (giây / mã)"
        delayOverlayTitle.font = UIFont.systemFont(ofSize: 13, weight: .semibold)

        delayOverlayCloseBtn.setTitle("Đóng", for: .normal)
        delayOverlayCloseBtn.titleLabel?.font = UIFont.systemFont(ofSize: 12, weight: .semibold)
        delayOverlayCloseBtn.addTarget(self, action: #selector(handleCloseDelayPicker), for: .touchUpInside)

        header.addArrangedSubview(delayOverlayTitle)
        header.addArrangedSubview(delayOverlayCloseBtn)

        let gridVStack = UIStackView()
        gridVStack.axis = .vertical
        gridVStack.spacing = 6
        gridVStack.distribution = .fillEqually

        delayOptionButtons.removeAll()
        for rowIdx in 0..<3 {
            let rowStack = UIStackView()
            rowStack.axis = .horizontal
            rowStack.spacing = 6
            rowStack.distribution = .fillEqually
            for colIdx in 0..<3 {
                let optIdx = rowIdx * 3 + colIdx
                guard optIdx < delayOptions.count else { continue }
                let opt = delayOptions[optIdx]
                let btn = UIButton(type: .system)
                btn.setTitle(opt.fullLabel, for: .normal)
                btn.titleLabel?.font = UIFont.monospacedSystemFont(ofSize: 12, weight: .semibold)
                btn.layer.cornerRadius = 10
                btn.layer.borderWidth = 1
                btn.tag = opt.ms
                btn.addTarget(self, action: #selector(handleSelectDelayOption(_:)), for: .touchUpInside)
                delayOptionButtons.append((ms: opt.ms, button: btn))
                rowStack.addArrangedSubview(btn)
            }
            gridVStack.addArrangedSubview(rowStack)
        }

        let overlayStack = UIStackView(arrangedSubviews: [header, gridVStack])
        overlayStack.axis = .vertical
        overlayStack.spacing = 10
        overlayStack.translatesAutoresizingMaskIntoConstraints = false
        delayOverlayCard.addSubview(overlayStack)

        NSLayoutConstraint.activate([
            overlayStack.topAnchor.constraint(equalTo: delayOverlayCard.topAnchor, constant: 12),
            overlayStack.bottomAnchor.constraint(equalTo: delayOverlayCard.bottomAnchor, constant: -12),
            overlayStack.leadingAnchor.constraint(equalTo: delayOverlayCard.leadingAnchor, constant: 12),
            overlayStack.trailingAnchor.constraint(equalTo: delayOverlayCard.trailingAnchor, constant: -12),
        ])
    }

    private func configureTopPill(_ btn: UIButton, symbol: String, title: String, action: Selector) {
        let img = UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 11.5, weight: .medium))
        btn.setImage(img, for: .normal)
        btn.setTitle(" \\(title)", for: .normal)
        btn.titleLabel?.font = UIFont.systemFont(ofSize: 11, weight: .medium)
        btn.layer.cornerRadius = 14
        btn.layer.borderWidth = 1
        btn.contentEdgeInsets = UIEdgeInsets(top: 0, left: 8, bottom: 0, right: 8)
        btn.heightAnchor.constraint(equalToConstant: 28).isActive = true
        btn.addTarget(self, action: action, for: .touchUpInside)
    }

    private func configureCompactSymbolButton(_ btn: UIButton, symbol: String, size: CGFloat) {
        let img = UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: size, weight: .medium))
        btn.setImage(img, for: .normal)
    }

    private func configureSquareNavButton(_ btn: UIButton, symbol: String, action: Selector) {
        let img = UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 16, weight: .semibold))
        btn.setImage(img, for: .normal)
        btn.layer.cornerRadius = 12
        btn.layer.borderWidth = 1
        btn.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            btn.widthAnchor.constraint(equalToConstant: 44),
            btn.heightAnchor.constraint(equalToConstant: 44),
        ])
        btn.addTarget(self, action: action, for: .touchUpInside)
    }

    private func configureCompactKeycap(_ btn: UIButton, symbol: String, action: Selector) {
        let img = UIImage(systemName: symbol, withConfiguration: UIImage.SymbolConfiguration(pointSize: 14, weight: .medium))
        btn.setImage(img, for: .normal)
        btn.layer.cornerRadius = 8
        btn.layer.borderWidth = 1
        btn.translatesAutoresizingMaskIntoConstraints = false
        NSLayoutConstraint.activate([
            btn.widthAnchor.constraint(equalToConstant: 36),
            btn.heightAnchor.constraint(equalToConstant: 36),
        ])
        btn.addTarget(self, action: action, for: .touchUpInside)
    }

    private func applyTheme() {
        let dark = isDarkActive()
        let p = AppleDeckPalette.resolve(isDark: dark)
        let themeMode = store.getThemeMode()

        view.backgroundColor = p.background
        progressLabel.textColor = p.onSurface

        for pill in [globeButton, syncPillButton, resetPillButton, themePillButton] {
            pill.backgroundColor = p.surfaceVariant
            pill.layer.borderColor = p.outlineVariant.cgColor
            pill.setTitleColor(p.onSurface, for: .normal)
            pill.tintColor = (pill === themePillButton) ? p.primary : p.onSurfaceVariant
        }

        let themeImg = UIImage(systemName: themeMode.symbolName, withConfiguration: UIImage.SymbolConfiguration(pointSize: 11.5, weight: .medium))
        themePillButton.setImage(themeImg, for: .normal)
        themePillButton.setTitle(" \\(themeMode.label)", for: .normal)

        skuBox.backgroundColor = p.skuBoxBg
        skuBox.layer.borderColor = p.outlineVariant.cgColor
        skuCodeLabel.textColor = queue.isEmpty ? p.onSurfaceVariant : p.skuCodeColor
        skuSeqLabel.textColor = p.skuCodeColor
        statusSubLabel.textColor = p.onSurfaceVariant

        for nav in [prevButton, nextButton] {
            nav.backgroundColor = p.surfaceVariant
            nav.layer.borderColor = p.outlineVariant.cgColor
            nav.tintColor = p.onSurface
        }

        playPauseButton.backgroundColor = p.cobalt
        playPauseButton.setTitleColor(.white, for: .normal)
        playPauseButton.tintColor = .white

        stepOneButton.backgroundColor = p.syncGreen
        stepOneButton.setTitleColor(p.darkOnPrimary, for: .normal)
        stepOneButton.tintColor = p.darkOnPrimary

        delaySelectContainer.backgroundColor = p.surfaceVariant
        delaySelectContainer.layer.borderColor = p.outlineVariant.cgColor
        delayClockIcon.tintColor = p.primary
        delayValueLabel.textColor = p.onSurface
        delayChevronIcon.tintColor = p.onSurfaceVariant

        let enterActive = store.getSubmitMode().isActive
        if enterActive {
            enterToggleButton.backgroundColor = p.primaryContainer
            enterToggleButton.layer.borderColor = p.primary.cgColor
            enterToggleButton.setTitleColor(p.onPrimaryContainer, for: .normal)
            enterToggleButton.tintColor = p.onPrimaryContainer
        } else {
            enterToggleButton.backgroundColor = p.surfaceVariant
            enterToggleButton.layer.borderColor = p.outlineVariant.cgColor
            enterToggleButton.setTitleColor(p.onSurfaceVariant, for: .normal)
            enterToggleButton.tintColor = p.onSurfaceVariant
        }

        backspaceButton.backgroundColor = p.surfaceVariant
        backspaceButton.layer.borderColor = p.outlineVariant.cgColor
        backspaceButton.tintColor = p.deleteRed

        returnKeyButton.backgroundColor = p.surfaceVariant
        returnKeyButton.layer.borderColor = p.outlineVariant.cgColor
        returnKeyButton.tintColor = p.onSurfaceVariant

        delayOverlayBackdrop.backgroundColor = dark ? UIColor.black.withAlphaComponent(0.55) : UIColor.black.withAlphaComponent(0.22)
        delayOverlayCard.backgroundColor = p.background
        delayOverlayCard.layer.borderColor = p.outlineVariant.cgColor
        delayOverlayTitle.textColor = p.onSurface
        delayOverlayCloseBtn.setTitleColor(p.primary, for: .normal)
        refreshDelayOptionButtons(palette: p)
    }

    private func refreshDelayOptionButtons(palette p: AppleDeckPalette) {
        let activeMs = store.getFireIntervalMs()
        for (ms, btn) in delayOptionButtons {
            let selected = (ms == activeMs)
            if selected {
                btn.backgroundColor = p.primaryContainer
                btn.layer.borderColor = p.primary.cgColor
                btn.setTitleColor(p.onPrimaryContainer, for: .normal)
            } else {
                btn.backgroundColor = p.surfaceVariant
                btn.layer.borderColor = p.outlineVariant.cgColor
                btn.setTitleColor(p.onSurface, for: .normal)
            }
        }
    }

    private func formattedDelayLabel(_ ms: Int) -> String {
        if let match = delayOptions.first(where: { $0.ms == ms }) {
            return match.fullLabel
        }
        let sec = Double(ms) / 1000.0
        return String(format: "%.2gs / mã", sec)
    }

    private func reloadFromStore() {
        store.pullSharedBridge()
        queue = store.loadExpandedQueue()
        cursorIndex = min(max(0, store.getCursor()), queue.count)
    }

    @objc private func handleSyncTap() {
        triggerKeyboardSync(silent: false)
    }

    private func triggerKeyboardSync(silent: Bool) {
        if isSyncing { return }
        stopAutoFire()

        if !hasFullAccess {
            statusMessage = "Bật 'Cho phép truy cập đầy đủ' trong Cài đặt → Bàn phím"
            refreshUI()
            return
        }

        store.pullSharedBridge()

        if !silent, let clip = UIPasteboard.general.string,
           let extracted = store.extractChannelId(from: clip) {
            if extracted != store.getChannelId() {
                store.saveChannelId(extracted)
            }
        }

        let channel = store.getChannelId()
        if channel.isEmpty {
            statusMessage = store.hasSharedBridge()
                ? "Mở app QRBatch đăng nhập hoặc sao chép mã kênh qrb_..."
                : "Bấm 'Chép kênh' trong app QRBatch rồi bấm 'Đồng bộ' ở trên"
            refreshUI()
            return
        }

        isSyncing = true
        statusMessage = "Đang đồng bộ danh sách mã từ Firebase..."
        refreshUI()

        FirebaseSyncClient.fetchLatest(channelId: channel) { [weak self] res in
            guard let self = self else { return }
            self.isSyncing = false
            self.reloadFromStore()
            if res.success {
                self.lastSyncedChannelId = channel
            }
            self.statusMessage = res.success
                ? (res.productCount > 0 ? "Đã đồng bộ \\(res.queueCount) mã bắn (\\(res.productCount) SP)" : res.message)
                : res.message
            self.refreshUI()
            if res.success {
                self.pullRemoteProgress(silent: silent)
            }
        }
    }

    @objc private func handleResetTap() {
        stopAutoFire()
        cursorIndex = 0
        store.setCursor(0)
        pushProgressToCloud(status: "idle")
        statusMessage = "Đã đặt lại về lượt 0/\\(queue.count)"
        refreshUI()
    }

    @objc private func handleCycleThemeTap() {
        let next = store.cycleThemeMode()
        statusMessage = next.statusLabel
        refreshUI()
    }

    @objc private func handleSwitchKeyboard() {
        stopAutoFire()
        advanceToNextInputMode()
    }

    @objc private func handlePrevTap() {
        stopAutoFire()
        guard !queue.isEmpty else { return }
        cursorIndex = max(0, cursorIndex - 1)
        store.setCursor(cursorIndex)
        pushProgressToCloud(status: "paused")
        statusMessage = "Đã chuyển đến lượt \\(cursorIndex)/\\(queue.count)"
        refreshUI()
    }

    @objc private func handleNextTap() {
        stopAutoFire()
        guard !queue.isEmpty else { return }
        cursorIndex = min(queue.count, cursorIndex + 1)
        store.setCursor(cursorIndex)
        pushProgressToCloud(status: cursorIndex >= queue.count ? "completed" : "paused")
        statusMessage = "Đã chuyển đến lượt \\(cursorIndex)/\\(queue.count)"
        refreshUI()
    }

    @objc private func handleToggleAutoFire() {
        if isAutoFiring {
            stopAutoFire()
            pushProgressToCloud(status: "paused")
            statusMessage = "Đã tạm dừng ở lượt \\(cursorIndex)/\\(queue.count) (đã đồng bộ)"
            refreshUI()
        } else {
            startAutoFire()
        }
    }

    @objc private func handleStepOneTap() {
        stopAutoFire()
        reloadFromStore()
        guard !queue.isEmpty else {
            statusMessage = "Chưa có mã sản phẩm — bấm Đồng bộ"
            refreshUI()
            return
        }
        if cursorIndex >= queue.count {
            cursorIndex = 0
        }
        fireNextEntry(fromAutoLoop: false)
    }

    @objc private func handleToggleDelayPicker() {
        if delayOverlayBackdrop.isHidden {
            let p = AppleDeckPalette.resolve(isDark: isDarkActive())
            refreshDelayOptionButtons(palette: p)
            view.bringSubviewToFront(delayOverlayBackdrop)
            delayOverlayBackdrop.isHidden = false
            delayOverlayBackdrop.alpha = 0
            UIView.animate(withDuration: 0.14) {
                self.delayOverlayBackdrop.alpha = 1
            }
        } else {
            hideDelayPicker()
        }
    }

    @objc private func handleCloseDelayPicker() {
        hideDelayPicker()
    }

    private func hideDelayPicker() {
        guard !delayOverlayBackdrop.isHidden else { return }
        delayOverlayBackdrop.isHidden = true
    }

    @objc private func handleSelectDelayOption(_ sender: UIButton) {
        let ms = sender.tag
        store.setFireIntervalMs(ms)
        hideDelayPicker()
        statusMessage = "Độ trễ nhập: \\(formattedDelayLabel(ms))"
        refreshUI()
    }

    @objc private func handleEnterToggleTap() {
        let next = store.toggleEnterMode()
        statusMessage = next.descriptionText
        refreshUI()
    }

    @objc private func handleClearTap() {
        if let before = textDocumentProxy.documentContextBeforeInput, !before.isEmpty {
            for _ in 0..<min(before.count, 120) {
                textDocumentProxy.deleteBackward()
            }
        } else {
            textDocumentProxy.deleteBackward()
        }
        statusMessage = "Đã gửi phím Backspace"
        refreshUI()
    }

    @objc private func handleManualEnterTap() {
        textDocumentProxy.insertText("\\n")
        statusMessage = "Đã gửi phím Xuống dòng"
        refreshUI()
    }

    private func startAutoFire() {
        reloadFromStore()
        guard !queue.isEmpty else {
            statusMessage = "Chưa có mã sản phẩm — bấm Đồng bộ"
            refreshUI()
            return
        }
        if cursorIndex >= queue.count {
            cursorIndex = 0
            store.setCursor(0)
        }
        isAutoFiring = true
        store.setAutoFireResumeActive(true, windowSec: 20.0)
        statusMessage = "Đang tự động nhập ở lượt \\(cursorIndex + 1)/\\(queue.count)..."
        refreshUI()
        fireNextEntry(fromAutoLoop: true)
    }

    private func stopAutoFire(clearResume: Bool = true) {
        isAutoFiring = false
        autoFireWorkItem?.cancel()
        autoFireWorkItem = nil
        if clearResume {
            store.setAutoFireResumeActive(false)
        }
    }

    private func scheduleNextAutoFire(delaySec: TimeInterval) {
        autoFireWorkItem?.cancel()
        let work = DispatchWorkItem { [weak self] in
            guard let self = self, self.isAutoFiring else { return }
            self.fireNextEntry(fromAutoLoop: true)
        }
        autoFireWorkItem = work
        DispatchQueue.main.asyncAfter(deadline: .now() + delaySec, execute: work)
    }

    private func fireNextEntry(fromAutoLoop: Bool) {
        guard !queue.isEmpty else {
            stopAutoFire(clearResume: true)
            refreshUI()
            return
        }
        if cursorIndex >= queue.count {
            stopAutoFire(clearResume: true)
            statusMessage = "✓ Đã nhập xong toàn bộ \\(queue.count)/\\(queue.count) mã"
            refreshUI()
            return
        }

        let entry = queue[cursorIndex]
        textDocumentProxy.insertText(entry.code)

        cursorIndex += 1
        store.setCursor(cursorIndex)

        let mode = store.getSubmitMode()
        let isFinished = cursorIndex >= queue.count
        let submitDelay: TimeInterval = (mode != .none) ? 0.04 : 0.0

        if mode != .none {
            DispatchQueue.main.asyncAfter(deadline: .now() + submitDelay) { [weak self] in
                self?.dispatchSubmit(mode: mode)
            }
        }

        if isFinished {
            stopAutoFire(clearResume: true)
            pushProgressToCloud(status: "completed", lastCode: entry.code)
            statusMessage = "✓ Đã nhập xong toàn bộ \\(queue.count)/\\(queue.count) mã"
            refreshUI()
            return
        }

        if !fromAutoLoop {
            pushProgressToCloud(status: "paused", lastCode: entry.code)
        } else if cursorIndex % 5 == 0 {
            pushProgressToCloud(status: "running", lastCode: entry.code)
        }

        statusMessage = fromAutoLoop
            ? "Đang tự động nhập ở lượt \\(cursorIndex)/\\(queue.count)..."
            : "Đã nhập +1 mã (\\(cursorIndex)/\\(queue.count))"
        refreshUI()

        if fromAutoLoop && isAutoFiring {
            store.setAutoFireResumeActive(true, windowSec: 20.0)
            let intervalSec = Double(store.getFireIntervalMs()) / 1000.0
            scheduleNextAutoFire(delaySec: submitDelay + intervalSec)
        }
    }

    private func pushProgressToCloud(status: String, lastCode: String = "") {
        guard hasFullAccess else { return }
        let codeToSend: String
        if !lastCode.isEmpty {
            codeToSend = lastCode
        } else if !queue.isEmpty && cursorIndex < queue.count {
            codeToSend = queue[cursorIndex].code
        } else {
            codeToSend = ""
        }
        FirebaseSyncClient.pushCheckProgress(
            cursorIndex: cursorIndex,
            totalSteps: queue.count,
            status: status,
            lastCode: codeToSend
        )
    }

    private func pullRemoteProgress(silent: Bool) {
        guard hasFullAccess else { return }
        FirebaseSyncClient.fetchCheckProgress { [weak self] remote in
            guard let self = self, let remote = remote else { return }
            guard !self.isAutoFiring, !self.queue.isEmpty else { return }
            if remote.totalSteps > 0 && remote.totalSteps != self.queue.count && remote.cursorIndex > self.queue.count {
                return
            }
            let clamped = min(max(0, remote.cursorIndex), self.queue.count)
            if clamped != self.cursorIndex {
                self.cursorIndex = clamped
                self.store.setCursor(clamped)
                if clamped >= self.queue.count {
                    self.statusMessage = "Đã hoàn tất \\(self.queue.count)/\\(self.queue.count) (\\(remote.updatedByLabel))"
                } else {
                    self.statusMessage = "Tiếp từ lượt \\(clamped + 1)/\\(self.queue.count) (\\(remote.updatedByLabel))"
                }
                self.refreshUI()
            } else if !silent && remote.status == "paused" && self.cursorIndex > 0 {
                self.statusMessage = "Đang tạm dừng lượt \\(self.cursorIndex)/\\(self.queue.count) (\\(remote.updatedByLabel))"
                self.refreshUI()
            }
        }
    }

    private func dispatchSubmit(mode: BarcodeSubmitMode) {
        switch mode {
        case .enter:
            textDocumentProxy.insertText("\\n")
        case .tab:
            textDocumentProxy.insertText("\\t")
        case .none:
            break
        }
    }

    private func refreshUI() {
        let total = queue.count
        let clamped = min(max(0, cursorIndex), total)
        let isPausedMid = !isAutoFiring && clamped > 0 && clamped < total
        let p = AppleDeckPalette.resolve(isDark: isDarkActive())

        progressLabel.text = "\\(clamped)/\\(total)"
        if isAutoFiring {
            statusDot.backgroundColor = p.syncGreen
        } else if isPausedMid {
            statusDot.backgroundColor = p.pinAmber
        } else {
            statusDot.backgroundColor = p.onSurfaceVariant
        }

        if total == 0 {
            skuCodeLabel.text = "Chưa có danh sách mã sản phẩm"
            skuSeqLabel.text = ""
            let emptyHint = (!store.hasSharedBridge() && store.getChannelId().isEmpty)
                ? "Bấm 'Chép kênh' trong app rồi bấm 'Đồng bộ' ở trên"
                : "Mở app QRBatch đồng bộ rồi bấm Đồng bộ"
            statusSubLabel.text = statusMessage.isEmpty ? emptyHint : statusMessage
        } else if clamped >= total {
            skuCodeLabel.text = "✓ Hoàn tất \\(total)/\\(total) mã"
            skuSeqLabel.text = ""
            statusSubLabel.text = statusMessage.isEmpty
                ? "Bấm Tự bắn để chạy lại từ đầu hoặc đặt lại 0"
                : statusMessage
        } else {
            let nextEntry = queue[clamped]
            skuCodeLabel.text = nextEntry.code
            skuSeqLabel.text = nextEntry.totalForProduct > 1
                ? "(\\(nextEntry.seq)/\\(nextEntry.totalForProduct))"
                : ""
            let fallbackSub = isPausedMid
                ? "Đã tạm dừng ở lượt \\(clamped)/\\(total)"
                : (nextEntry.name.isEmpty ? "Sẵn sàng nhập mã #\\(clamped + 1)/\\(total)" : nextEntry.name)
            statusSubLabel.text = statusMessage.isEmpty ? fallbackSub : statusMessage
        }

        let symbolConfig = UIImage.SymbolConfiguration(pointSize: 13, weight: .semibold)
        if isAutoFiring {
            playPauseButton.setImage(UIImage(systemName: "pause.fill", withConfiguration: symbolConfig), for: .normal)
            playPauseButton.setTitle("Tạm dừng", for: .normal)
        } else if isPausedMid {
            playPauseButton.setImage(UIImage(systemName: "play.fill", withConfiguration: symbolConfig), for: .normal)
            playPauseButton.setTitle("Tiếp", for: .normal)
        } else {
            playPauseButton.setImage(UIImage(systemName: "play.fill", withConfiguration: symbolConfig), for: .normal)
            playPauseButton.setTitle("Tự bắn", for: .normal)
        }

        delayValueLabel.text = formattedDelayLabel(store.getFireIntervalMs())
        applyTheme()
    }
}
`;

  const qrBatchAppSwift = `import AVFoundation
import CoreImage
import SwiftUI
import UIKit

@main
struct QRBatchKeyboardApp: App {
    @StateObject private var model = AppViewModel()

    var body: some Scene {
        WindowGroup {
            RootContainerView(model: model)
                .preferredColorScheme(model.preferredColorScheme)
                .onOpenURL { url in
                    model.handleIncomingUrl(url)
                }
        }
    }
}

final class AppViewModel: ObservableObject {
    private let store = BarcodeSharedStore.shared

    @Published var showWelcome: Bool
    @Published var isLoggedIn: Bool
    @Published var accountLabel: String
    @Published var authProviderDisplay: String
    @Published var channelId: String
    @Published var productCount: Int
    @Published var queueCount: Int
    @Published var currentCursorIndex: Int
    @Published var lastSyncLabel: String
    @Published var syncStatusText: String = "Sẵn sàng đồng bộ danh sách từ QRBatch Web"
    @Published var isSyncing: Bool = false
    @Published var themeMode: KeyboardThemeMode
    @Published var fireIntervalMs: Int
    @Published var autoEnterEnabled: Bool

    // Joined shared check session state
    @Published var isInJoinedSession: Bool
    @Published var joinedSessionName: String
    @Published var joinedSessionOwner: String

    // Update checker state
    @Published var checkingUpdate: Bool = false
    @Published var updateInfo: IosReleaseUpdateInfo?
    @Published var showUpdateSheet: Bool = false
    @Published var updateStatusMessage: String?

    // Check Sessions tab state
    @Published var checkSessions: [CheckSessionItem] = []
    @Published var isLoadingSessions: Bool = false
    @Published var sessionsErrorMessage: String? = nil

    // Toast / Alert feedback
    @Published var alertTitle: String = ""
    @Published var alertMessage: String = ""
    @Published var showAlert: Bool = false

    var preferredColorScheme: ColorScheme? {
        switch themeMode {
        case .system: return nil
        case .light: return .light
        case .dark: return .dark
        }
    }

    init() {
        store.pullSharedBridge()
        if !store.getChannelId().isEmpty {
            store.pushSharedBridge()
        }
        let loggedIn = store.isLoggedIn()
        let seenWelcome = store.hasSeenWelcome()
        let qCount = store.loadExpandedQueue().count
        self.isLoggedIn = loggedIn
        self.showWelcome = !seenWelcome && !loggedIn
        self.accountLabel = store.getAccountLabel()
        self.authProviderDisplay = store.getAuthProviderDisplay()
        self.channelId = store.getChannelId()
        self.productCount = store.getProductCount()
        self.queueCount = qCount
        self.currentCursorIndex = min(store.getCursor(), qCount)
        self.lastSyncLabel = store.getLastSyncLabel()
        self.themeMode = store.getThemeMode()
        self.fireIntervalMs = store.getFireIntervalMs()
        self.autoEnterEnabled = store.getSubmitMode().isActive
        self.isInJoinedSession = store.isInJoinedSession()
        self.joinedSessionName = store.getJoinedSessionName()
        self.joinedSessionOwner = store.getJoinedSessionOwner()
    }

    func refreshFromStore() {
        store.pullSharedBridge()
        let qCount = store.loadExpandedQueue().count
        isLoggedIn = store.isLoggedIn()
        accountLabel = store.getAccountLabel()
        authProviderDisplay = store.getAuthProviderDisplay()
        channelId = store.getChannelId()
        productCount = store.getProductCount()
        queueCount = qCount
        currentCursorIndex = min(store.getCursor(), qCount)
        lastSyncLabel = store.getLastSyncLabel()
        themeMode = store.getThemeMode()
        fireIntervalMs = store.getFireIntervalMs()
        autoEnterEnabled = store.getSubmitMode().isActive
        isInJoinedSession = store.isInJoinedSession()
        joinedSessionName = store.getJoinedSessionName()
        joinedSessionOwner = store.getJoinedSessionOwner()
    }

    func setThemeMode(_ mode: KeyboardThemeMode) {
        store.setThemeMode(mode)
        themeMode = mode
    }

    func setFireIntervalMs(_ ms: Int) {
        let clamped = max(150, min(10000, ms))
        store.setFireIntervalMs(clamped)
        fireIntervalMs = clamped
    }

    func setAutoEnterEnabled(_ enabled: Bool) {
        store.setSubmitMode(enabled ? .enter : .none)
        autoEnterEnabled = enabled
    }

    var formattedDelayLabel: String {
        let sec = Double(fireIntervalMs) / 1000.0
        if fireIntervalMs % 100 == 0 {
            return String(format: "%.1fs / mã", sec)
        }
        return String(format: "%.2fs / mã", sec)
    }

    func completeWelcome() {
        store.setHasSeenWelcome(true)
        withAnimation(.easeInOut(duration: 0.2)) {
            showWelcome = false
        }
    }

    func reopenWelcome() {
        withAnimation(.easeInOut(duration: 0.2)) {
            showWelcome = true
        }
    }

    func completeSignIn(
        channelId: String,
        accountLabel: String,
        provider: String,
        githubRepo: String = "",
        ownerSecret: String = ""
    ) {
        store.saveAccount(
            channelId: channelId,
            accountLabel: accountLabel,
            provider: provider,
            githubRepo: githubRepo,
            ownerSecret: ownerSecret
        )
        refreshFromStore()
        showWelcome = false
        syncNow()
        refreshCheckSessions()
    }

    func signOut() {
        store.clearAccount()
        checkSessions = []
        sessionsErrorMessage = nil
        refreshFromStore()
    }

    func refreshCheckSessions() {
        guard isLoggedIn else {
            checkSessions = []
            isLoadingSessions = false
            sessionsErrorMessage = nil
            return
        }
        isLoadingSessions = true
        sessionsErrorMessage = nil
        FirebaseSyncClient.fetchCheckSessions { [weak self] items, err in
            guard let self = self else { return }
            self.isLoadingSessions = false
            if let err = err {
                self.sessionsErrorMessage = err
            } else {
                self.checkSessions = items
            }
        }
    }

    func createCheckSession(
        name: String,
        description: String,
        allowedEmailsRaw: String = "",
        completion: @escaping (Bool, String) -> Void
    ) {
        let total = store.loadExpandedQueue().count
        FirebaseSyncClient.createCheckSession(
            name: name,
            description: description,
            totalSteps: total,
            allowedEmailsRaw: allowedEmailsRaw
        ) { [weak self] ok, msg in
            if ok {
                self?.refreshCheckSessions()
            }
            completion(ok, msg)
        }
    }

    func endCheckSession(_ session: CheckSessionItem) {
        guard !isInJoinedSession else {
            presentAlert(title: "Kết thúc phiên kiểm", message: "Chỉ người mở phiên mới có thể kết thúc phiên kiểm này.")
            return
        }
        let qCount = store.loadExpandedQueue().count
        let cursorNow = store.getCursor()
        let finalDone = max(session.completedSteps, cursorNow)
        let finalTotal = max(session.totalSteps, qCount)
        FirebaseSyncClient.endCheckSession(sessionId: session.id, completedSteps: finalDone, totalSteps: finalTotal) { [weak self] ok, msg in
            guard let self = self else { return }
            if ok {
                self.refreshCheckSessions()
            } else {
                self.presentAlert(title: "Kết thúc phiên kiểm", message: msg)
            }
        }
    }

    func syncNow() {
        let ch = store.getChannelId()
        guard store.isValidChannelId(ch) else {
            syncStatusText = "Chưa có mã kênh đồng bộ hợp lệ."
            return
        }
        isSyncing = true
        syncStatusText = "Đang đồng bộ danh sách mã từ Firebase..."
        FirebaseSyncClient.fetchLatest(channelId: ch) { [weak self] res in
            guard let self = self else { return }
            if res.success {
                FirebaseSyncClient.fetchCheckProgress { [weak self] remote in
                    guard let self = self else { return }
                    let qCount = self.store.loadExpandedQueue().count
                    if let remote = remote, qCount > 0 {
                        let clamped = max(0, min(qCount, remote.cursorIndex))
                        self.store.setCursor(clamped)
                    }
                    self.isSyncing = false
                    self.refreshFromStore()
                    self.syncStatusText = res.message
                }
            } else {
                self.isSyncing = false
                self.refreshFromStore()
                self.syncStatusText = res.message
            }
        }
    }

    func joinCheckSession(_ payload: SessionJoinPayload) {
        let myLabelRaw = store.getAccountLabel().trimmingCharacters(in: .whitespacesAndNewlines)
        let myLabel = myLabelRaw.isEmpty ? "iPhone" : myLabelRaw
        store.enterJoinedSession(payload)
        refreshFromStore()
        showWelcome = false
        isSyncing = true
        syncStatusText = "Đang tải phiên kiểm \\(payload.sessionName)..."
        if store.isValidCheckSessionId(payload.sessionId) {
            FirebaseSyncClient.appendMemberToSpecificSession(sessionId: payload.sessionId, memberLabel: myLabel)
        }

        FirebaseSyncClient.fetchLatest(channelId: payload.channelId) { [weak self] res in
            guard let self = self else { return }
            if res.success {
                FirebaseSyncClient.fetchCheckProgress { [weak self] remote in
                    guard let self = self else { return }
                    let qCount = self.store.loadExpandedQueue().count
                    if let remote = remote, qCount > 0 {
                        let clamped = max(0, min(qCount, remote.cursorIndex))
                        self.store.setCursor(clamped)
                    }
                    self.isSyncing = false
                    self.refreshFromStore()
                    self.refreshCheckSessions()
                    let progressPart = qCount > 0 ? "\\nTiến độ đồng bộ: \\(self.currentCursorIndex)/\\(qCount) lượt." : ""
                    let ownerPart = payload.ownerName.isEmpty ? "" : "\\nChủ phiên: \\(payload.ownerName)"
                    self.syncStatusText = "Đã tham gia phiên: \\(payload.sessionName)"
                    self.presentAlert(
                        title: "Đã tham gia phiên kiểm",
                        message: "Phiên: \\(payload.sessionName)\\(ownerPart)\\(progressPart)\\nMở bàn phím QRBatch và bấm Tự bắn để tiếp tục ngay."
                    )
                }
            } else {
                self.isSyncing = false
                self.refreshFromStore()
                self.syncStatusText = res.message
                self.presentAlert(title: "Không thể tải phiên kiểm", message: res.message)
            }
        }
    }

    func leaveJoinedSession() {
        let stayedLoggedIn = store.leaveJoinedSession()
        refreshFromStore()
        refreshCheckSessions()
        if stayedLoggedIn {
            syncStatusText = "Đã quay về tài khoản cá nhân."
            syncNow()
        } else {
            syncStatusText = "Đã rời phiên kiểm."
        }
    }

    func launchGoogleSignIn(onError: ((String) -> Void)? = nil) {
        GoogleWebAuthManager.shared.startGoogleSignIn { [weak self] result in
            guard let self = self else { return }
            switch result {
            case .success(let payload):
                self.completeSignIn(
                    channelId: payload.channelId,
                    accountLabel: payload.accountLabel.isEmpty ? "Tài khoản Google" : payload.accountLabel,
                    provider: "google",
                    githubRepo: payload.githubRepo,
                    ownerSecret: payload.ownerSecret
                )
            case .failure(let err):
                let msg = err.localizedDescription
                if let onError = onError {
                    onError(msg)
                } else if !msg.contains("Đã hủy") {
                    self.presentAlert(title: "Đăng nhập Google", message: msg)
                }
            }
        }
    }

    func handleIncomingUrl(_ url: URL) {
        let raw = url.absoluteString
        if let joinPayload = store.parseSessionJoinPayload(from: raw) {
            joinCheckSession(joinPayload)
            return
        }
        if let payload = store.parseQrPayload(from: raw) {
            completeSignIn(
                channelId: payload.channelId,
                accountLabel: payload.accountLabel,
                provider: payload.provider,
                githubRepo: payload.githubRepo,
                ownerSecret: payload.ownerSecret
            )
            return
        }
        if let webSessionId = store.parseWebLoginSessionId(from: raw) {
            approveWebQrLogin(sessionId: webSessionId)
        }
    }

    func handleScannedQr(_ raw: String) -> String? {
        if let joinPayload = store.parseSessionJoinPayload(from: raw) {
            joinCheckSession(joinPayload)
            return nil
        }

        if let webSessionId = store.parseWebLoginSessionId(from: raw) {
            if !isLoggedIn {
                return "Vui lòng đăng nhập trên iPhone trước khi quét QR phê duyệt cho Web."
            }
            approveWebQrLogin(sessionId: webSessionId)
            return nil
        }

        if let payload = store.parseQrPayload(from: raw) {
            completeSignIn(
                channelId: payload.channelId,
                accountLabel: payload.accountLabel,
                provider: payload.provider,
                githubRepo: payload.githubRepo,
                ownerSecret: payload.ownerSecret
            )
            return nil
        }
        return "Mã QR không phải mã tham gia phiên kiểm, mã ghép nối kênh hoặc mã đăng nhập Web hợp lệ."
    }

    func approveWebQrLogin(sessionId: String) {
        FirebaseSyncClient.approveWebQrLogin(
            sessionId: sessionId,
            accountLabel: store.getAccountLabel(),
            apkRepo: store.getGithubRepo()
        ) { [weak self] ok, msg in
            self?.presentAlert(
                title: ok ? "Phê duyệt Web thành công" : "Không thể phê duyệt Web",
                message: msg
            )
        }
    }

    func checkForUpdates(manual: Bool) {
        if checkingUpdate { return }
        checkingUpdate = true
        updateStatusMessage = nil

        IosAppUpdater.checkForUpdate { [weak self] result in
            guard let self = self else { return }
            self.checkingUpdate = false
            switch result {
            case .success(let info):
                self.updateInfo = info
                if info.isNewer {
                    self.updateStatusMessage = "Đã có phiên bản mới \\(info.tagName)"
                    if manual {
                        self.showUpdateSheet = true
                    }
                } else {
                    self.updateStatusMessage = "Bạn đang dùng bản mới nhất (v\\(BarcodeSharedStore.currentVersionName))"
                    if manual {
                        self.presentAlert(
                            title: "Đã là bản mới nhất",
                            message: "QRBatch iOS v\\(BarcodeSharedStore.currentVersionName) hiện đã là phiên bản mới nhất trên GitHub."
                        )
                    }
                }
            case .failure(let err):
                self.updateStatusMessage = err.localizedDescription
                if manual {
                    self.presentAlert(title: "Kiểm tra cập nhật", message: err.localizedDescription)
                }
            }
        }
    }

    func presentAlert(title: String, message: String) {
        alertTitle = title
        alertMessage = message
        showAlert = true
    }
}

struct RootContainerView: View {
    @ObservedObject var model: AppViewModel
    @State private var selectedTab: Int = 0

    var body: some View {
        ZStack {
            if model.showWelcome {
                WelcomeSlidesView(model: model)
                    .transition(.opacity)
            } else if !model.isLoggedIn {
                AuthGateView(model: model)
                    .transition(.opacity)
            } else {
                TabView(selection: $selectedTab) {
                    DashboardTabView(model: model)
                        .tabItem {
                            Label("Điều khiển", systemImage: "keyboard")
                        }
                        .tag(0)

                    SessionsTabView(model: model)
                        .tabItem {
                            Label("Phiên kiểm", systemImage: "list.bullet.rectangle")
                        }
                        .tag(1)

                    AccountQrTabView(model: model)
                        .tabItem {
                            Label("Tài khoản & QR", systemImage: "person.crop.circle")
                        }
                        .tag(2)
                }
                .accentColor(Color(red: 0.114, green: 0.306, blue: 0.847))
                .onChange(of: selectedTab) { newTab in
                    if newTab == 1 {
                        model.refreshCheckSessions()
                    }
                }
            }
        }
        .onAppear {
            model.checkForUpdates(manual: false)
            if model.isLoggedIn && model.queueCount == 0 {
                model.syncNow()
            }
            if model.isLoggedIn {
                model.refreshCheckSessions()
            }
        }
        .sheet(isPresented: $model.showUpdateSheet) {
            if let info = model.updateInfo {
                UpdateSheetView(info: info, onDismiss: { model.showUpdateSheet = false })
            }
        }
        .alert(model.alertTitle, isPresented: $model.showAlert) {
            Button("Đóng", role: .cancel) {}
        } message: {
            Text(model.alertMessage)
        }
    }
}

// MARK: - 1. Welcome / Onboarding Slides (Matching Android 3-step intro)
struct WelcomeSlidesView: View {
    @ObservedObject var model: AppViewModel
    @State private var currentSlide: Int = 0

    private let slides: [(step: String, icon: String, title: String, desc: String)] = [
        (
            "01 / 03",
            "qrcode",
            "Chào mừng đến với\\nQRBatch iOS",
            "Bàn phím bắn mã vạch chuẩn 100% kèm Enter, đồng bộ trực tiếp danh sách sản phẩm và số lượng từ QRBatch Web."
        ),
        (
            "02 / 03",
            "qrcode.viewfinder",
            "Đăng nhập linh hoạt &\\nQuét QR phê duyệt Web",
            "Đăng nhập nhanh bằng Google, Email/Mật khẩu hoặc quét mã QR. Bạn còn có thể dùng iPhone quét QR để đăng nhập Web trên máy tính tức thì."
        ),
        (
            "03 / 03",
            "arrow.down.circle",
            "Bàn phím Apple Style &\\nCập nhật bản mới",
            "Hỗ trợ chế độ Sáng / Tối theo hệ thống, tùy chỉnh tốc độ 0.15s–5.0s và tự kiểm tra bản cập nhật .IPA mới ngay trong ứng dụng."
        ),
    ]

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Text(slides[currentSlide].step)
                    .font(.system(.caption, design: .monospaced).bold())
                    .foregroundColor(Color(red: 0.114, green: 0.306, blue: 0.847))
                Spacer()
                Button("Bỏ qua") {
                    model.completeWelcome()
                }
                .font(.subheadline.weight(.semibold))
                .foregroundColor(.secondary)
            }
            .padding(.horizontal, 22)
            .padding(.top, 16)

            TabView(selection: $currentSlide) {
                ForEach(0..<slides.count, id: \\.self) { idx in
                    VStack(spacing: 18) {
                        Spacer()
                        ZStack {
                            RoundedRectangle(cornerRadius: 24, style: .continuous)
                                .fill(
                                    LinearGradient(
                                        colors: [
                                            Color(red: 0.145, green: 0.388, blue: 0.922),
                                            Color(red: 0.114, green: 0.306, blue: 0.847),
                                        ],
                                        startPoint: .topLeading,
                                        endPoint: .bottomTrailing
                                    )
                                )
                                .frame(width: 84, height: 84)
                                .shadow(color: Color.blue.opacity(0.28), radius: 14, y: 6)

                            Image(systemName: slides[idx].icon)
                                .font(.system(size: 38, weight: .bold))
                                .foregroundColor(.white)
                        }
                        .padding(.bottom, 8)

                        Text(slides[idx].title)
                            .font(.system(size: 24, weight: .bold))
                            .multilineTextAlignment(.center)

                        Text(slides[idx].desc)
                            .font(.subheadline)
                            .foregroundColor(.secondary)
                            .multilineTextAlignment(.center)
                            .lineSpacing(4)
                            .padding(.horizontal, 16)

                        Spacer()
                    }
                    .padding(.horizontal, 12)
                    .tag(idx)
                }
            }
            .tabViewStyle(.page(indexDisplayMode: .never))

            // Custom Cobalt Progress Dots
            HStack(spacing: 8) {
                ForEach(0..<slides.count, id: \\.self) { idx in
                    Capsule()
                        .fill(idx == currentSlide ? Color(red: 0.114, green: 0.306, blue: 0.847) : Color.secondary.opacity(0.3))
                        .frame(width: idx == currentSlide ? 26 : 8, height: 8)
                        .animation(.easeInOut(duration: 0.2), value: currentSlide)
                }
            }
            .padding(.bottom, 22)

            Button {
                if currentSlide < slides.count - 1 {
                    withAnimation { currentSlide += 1 }
                } else {
                    model.completeWelcome()
                }
            } label: {
                Text(currentSlide < slides.count - 1 ? "Tiếp theo →" : "Bắt đầu ngay")
                    .font(.headline)
                    .frame(maxWidth: .infinity)
                    .padding(.vertical, 14)
                    .background(Color(red: 0.114, green: 0.306, blue: 0.847))
                    .foregroundColor(.white)
                    .cornerRadius(14)
            }
            .padding(.horizontal, 22)
            .padding(.bottom, 26)
        }
        .background(Color(UIColor.systemBackground).ignoresSafeArea())
    }
}

// MARK: - 2. Auth Gate (Google + Email/Password + QR Pairing + Manual Channel)
struct AuthGateView: View {
    @ObservedObject var model: AppViewModel

    @State private var isSignUp: Bool = false
    @State private var email: String = ""
    @State private var password: String = ""
    @State private var showPassword: Bool = false
    @State private var isSubmitting: Bool = false
    @State private var errorMessage: String?

    @State private var showScanner: Bool = false
    @State private var showManualChannel: Bool = false
    @State private var manualChannelInput: String = BarcodeSharedStore.shared.getChannelId()

    var body: some View {
        NavigationView {
            ScrollView {
                VStack(spacing: 18) {
                    // Header Brand
                    VStack(spacing: 10) {
                        ZStack {
                            RoundedRectangle(cornerRadius: 18, style: .continuous)
                                .fill(
                                    LinearGradient(
                                        colors: [Color(red: 0.145, green: 0.388, blue: 0.922), Color(red: 0.114, green: 0.306, blue: 0.847)],
                                        startPoint: .topLeading,
                                        endPoint: .bottomTrailing
                                    )
                                )
                                .frame(width: 60, height: 60)
                            Image(systemName: "qrcode")
                                .font(.system(size: 30, weight: .bold))
                                .foregroundColor(.white)
                        }

                        Text("QRBatch Scanner")
                            .font(.title2.bold())

                        Text("Đăng nhập để đồng bộ danh sách mã vạch và bàn phím bắn mã giữa Web và iPhone.")
                            .font(.footnote)
                            .foregroundColor(.secondary)
                            .multilineTextAlignment(.center)
                            .padding(.horizontal, 12)
                    }
                    .padding(.top, 10)

                    // Email & Password Card
                    VStack(spacing: 12) {
                        Picker("", selection: $isSignUp) {
                            Text("Đăng nhập").tag(false)
                            Text("Đăng ký").tag(true)
                        }
                        .pickerStyle(.segmented)

                        TextField("Email tài khoản", text: $email)
                            .keyboardType(.emailAddress)
                            .textInputAutocapitalization(.never)
                            .autocorrectionDisabled(true)
                            .padding(12)
                            .background(Color(UIColor.systemBackground))
                            .cornerRadius(10)

                        HStack {
                            if showPassword {
                                TextField("Mật khẩu (tối thiểu 6 ký tự)", text: $password)
                                    .textInputAutocapitalization(.never)
                                    .autocorrectionDisabled(true)
                            } else {
                                SecureField("Mật khẩu (tối thiểu 6 ký tự)", text: $password)
                            }
                            Button {
                                showPassword.toggle()
                            } label: {
                                Image(systemName: showPassword ? "eye.slash" : "eye")
                                    .foregroundColor(.secondary)
                            }
                        }
                        .padding(12)
                        .background(Color(UIColor.systemBackground))
                        .cornerRadius(10)

                        if let err = errorMessage {
                            Text(err)
                                .font(.caption)
                                .foregroundColor(.red)
                                .frame(maxWidth: .infinity, alignment: .leading)
                        }

                        Button {
                            submitEmailAuth()
                        } label: {
                            HStack {
                                if isSubmitting {
                                    ProgressView().tint(.white)
                                }
                                Text(isSignUp ? "Tạo tài khoản mới" : "Đăng nhập bằng Email")
                                    .fontWeight(.semibold)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 13)
                            .background(Color(red: 0.114, green: 0.306, blue: 0.847))
                            .foregroundColor(.white)
                            .cornerRadius(12)
                        }
                        .disabled(isSubmitting)
                    }
                    .padding(16)
                    .background(Color(UIColor.secondarySystemBackground))
                    .cornerRadius(16)

                    // Divider
                    HStack {
                        Rectangle().fill(Color.secondary.opacity(0.25)).frame(height: 1)
                        Text("hoặc kết nối nhanh")
                            .font(.caption)
                            .foregroundColor(.secondary)
                        Rectangle().fill(Color.secondary.opacity(0.25)).frame(height: 1)
                    }

                    // Google + QR Quick Sign-In
                    VStack(spacing: 10) {
                        Button {
                            errorMessage = nil
                            model.launchGoogleSignIn { err in
                                errorMessage = err
                            }
                        } label: {
                            HStack(spacing: 10) {
                                Image(systemName: "g.circle.fill")
                                    .font(.system(size: 20))
                                    .foregroundColor(Color(red: 0.114, green: 0.306, blue: 0.847))
                                Text("Tiếp tục với Google")
                                    .font(.subheadline.bold())
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 13)
                            .background(Color(UIColor.secondarySystemBackground))
                            .foregroundColor(.primary)
                            .cornerRadius(12)
                            .overlay(
                                RoundedRectangle(cornerRadius: 12)
                                    .stroke(Color.secondary.opacity(0.25), lineWidth: 1)
                            )
                        }

                        Button {
                            errorMessage = nil
                            showScanner = true
                        } label: {
                            HStack(spacing: 8) {
                                Image(systemName: "qrcode.viewfinder")
                                    .font(.system(size: 18, weight: .semibold))
                                Text("Quét QR đăng nhập / Phiên kiểm")
                                    .font(.subheadline.bold())
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 13)
                            .background(Color(red: 0.063, green: 0.725, blue: 0.506).opacity(0.16))
                            .foregroundColor(Color(red: 0.02, green: 0.47, blue: 0.34))
                            .cornerRadius(12)
                        }
                    }

                    // Collapsible Manual Channel Input
                    VStack(spacing: 10) {
                        Button {
                            withAnimation { showManualChannel.toggle() }
                        } label: {
                            HStack {
                                Text("Nhập mã kênh đồng bộ thủ công (qrb_...)")
                                    .font(.caption.weight(.semibold))
                                Image(systemName: showManualChannel ? "chevron.up" : "chevron.down")
                                    .font(.caption2)
                            }
                            .foregroundColor(.secondary)
                        }

                        if showManualChannel {
                            HStack(spacing: 8) {
                                TextField("Dán mã kênh qrb_...", text: $manualChannelInput)
                                    .font(.system(.footnote, design: .monospaced))
                                    .textInputAutocapitalization(.never)
                                    .autocorrectionDisabled(true)
                                    .padding(10)
                                    .background(Color(UIColor.secondarySystemBackground))
                                    .cornerRadius(10)

                                Button("Vào") {
                                    if let ch = BarcodeSharedStore.shared.extractChannelId(from: manualChannelInput) {
                                        model.completeSignIn(channelId: ch, accountLabel: "", provider: "qr")
                                    } else {
                                        errorMessage = "Mã kênh không hợp lệ (cần dạng qrb_...)."
                                    }
                                }
                                .font(.footnote.bold())
                                .padding(.horizontal, 16)
                                .padding(.vertical, 10)
                                .background(Color(red: 0.114, green: 0.306, blue: 0.847))
                                .foregroundColor(.white)
                                .cornerRadius(10)
                            }
                        }
                    }

                    Button("Xem lại giới thiệu ứng dụng") {
                        model.reopenWelcome()
                    }
                    .font(.caption)
                    .foregroundColor(.secondary)
                    .padding(.top, 4)
                }
                .padding(18)
            }
            .navigationBarHidden(true)
            .sheet(isPresented: $showScanner) {
                QrCameraScannerSheet { scanned in
                    showScanner = false
                    if let err = model.handleScannedQr(scanned) {
                        errorMessage = err
                    }
                }
            }
        }
        .navigationViewStyle(.stack)
    }

    private func submitEmailAuth() {
        let cleanEmail = email.trimmingCharacters(in: .whitespacesAndNewlines)
        guard cleanEmail.contains("@"), cleanEmail.contains(".") else {
            errorMessage = "Vui lòng nhập địa chỉ email hợp lệ."
            return
        }
        guard password.count >= 6 else {
            errorMessage = "Mật khẩu cần tối thiểu 6 ký tự."
            return
        }

        errorMessage = nil
        isSubmitting = true
        FirebaseSyncClient.authenticateWithEmailPassword(
            email: cleanEmail,
            password: password,
            isSignUp: isSignUp
        ) { res in
            isSubmitting = false
            if res.success {
                model.completeSignIn(
                    channelId: res.channelId,
                    accountLabel: res.email,
                    provider: "password",
                    githubRepo: res.apkRepo,
                    ownerSecret: res.ownerSecret
                )
            } else {
                errorMessage = res.message
            }
        }
    }
}

// MARK: - 3. Tab 1: Dashboard (Status, Sync, Keyboard Guide, Live Test)
struct DashboardTabView: View {
    private struct IosDelayPreset: Identifiable {
        let ms: Int
        let label: String
        var id: Int { ms }
    }

    private static let delayPresets: [IosDelayPreset] = [
        IosDelayPreset(ms: 150, label: "0.15s"),
        IosDelayPreset(ms: 250, label: "0.25s"),
        IosDelayPreset(ms: 400, label: "0.4s"),
        IosDelayPreset(ms: 600, label: "0.6s"),
        IosDelayPreset(ms: 1000, label: "1.0s"),
        IosDelayPreset(ms: 1500, label: "1.5s"),
        IosDelayPreset(ms: 2000, label: "2.0s"),
        IosDelayPreset(ms: 3000, label: "3.0s"),
        IosDelayPreset(ms: 5000, label: "5.0s"),
    ]

    @ObservedObject var model: AppViewModel
    @State private var copiedNotice: Bool = false
    @State private var showScanner: Bool = false
    @State private var testInput: String = ""
    @State private var testLogs: [String] = []
    @FocusState private var isTestInputFocused: Bool

    var body: some View {
        NavigationView {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    // Active Joined Check Session Banner
                    if model.isInJoinedSession {
                        HStack(spacing: 12) {
                            Image(systemName: "person.2.fill")
                                .font(.title3)
                                .foregroundColor(Color(red: 0.02, green: 0.47, blue: 0.34))
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Phiên chung: \\(model.joinedSessionName)")
                                    .font(.subheadline.bold())
                                    .foregroundColor(Color(red: 0.02, green: 0.47, blue: 0.34))
                                    .lineLimit(1)
                                Text((model.joinedSessionOwner.isEmpty ? "Đang đồng bộ trực tiếp" : "Chủ phiên: \\(model.joinedSessionOwner)") + " · Tiến độ \\(model.currentCursorIndex)/\\(model.queueCount)")
                                    .font(.caption)
                                    .foregroundColor(Color(red: 0.02, green: 0.47, blue: 0.34).opacity(0.88))
                                    .lineLimit(2)
                            }
                            Spacer()
                            Button("Rời phiên") {
                                model.leaveJoinedSession()
                            }
                            .font(.caption.bold())
                            .padding(.horizontal, 10)
                            .padding(.vertical, 7)
                            .background(Color(UIColor.systemBackground))
                            .foregroundColor(.red)
                            .cornerRadius(8)
                        }
                        .padding(14)
                        .background(Color(red: 0.063, green: 0.725, blue: 0.506).opacity(0.16))
                        .overlay(
                            RoundedRectangle(cornerRadius: 14)
                                .stroke(Color(red: 0.063, green: 0.725, blue: 0.506).opacity(0.45), lineWidth: 1)
                        )
                        .cornerRadius(14)
                    }

                    // Auto Update Banner (appears when a newer .IPA is available on GitHub)
                    if let info = model.updateInfo, info.isNewer {
                        Button {
                            model.showUpdateSheet = true
                        } label: {
                            HStack(spacing: 12) {
                                Image(systemName: "arrow.down.circle.fill")
                                    .font(.title3)
                                    .foregroundColor(.white)
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("Có bản cập nhật mới \\(info.tagName)")
                                        .font(.subheadline.bold())
                                        .foregroundColor(.white)
                                    Text("Chạm để tải file .IPA hoặc cài nhanh qua AltStore / SideStore")
                                        .font(.caption)
                                        .foregroundColor(.white.opacity(0.9))
                                }
                                Spacer()
                                Image(systemName: "chevron.right")
                                    .foregroundColor(.white.opacity(0.85))
                            }
                            .padding(14)
                            .background(Color(red: 0.114, green: 0.306, blue: 0.847))
                            .cornerRadius(14)
                        }
                    }

                    // Header Summary Card
                    VStack(alignment: .leading, spacing: 12) {
                        HStack(spacing: 12) {
                            ZStack {
                                RoundedRectangle(cornerRadius: 11, style: .continuous)
                                    .fill(
                                        LinearGradient(
                                            colors: [Color(red: 0.145, green: 0.388, blue: 0.922), Color(red: 0.114, green: 0.306, blue: 0.847)],
                                            startPoint: .topLeading,
                                            endPoint: .bottomTrailing
                                        )
                                    )
                                    .frame(width: 40, height: 40)
                                Image(systemName: "qrcode")
                                    .font(.system(size: 20, weight: .bold))
                                    .foregroundColor(.white)
                            }

                            VStack(alignment: .leading, spacing: 2) {
                                Text("QRBatch Máy bắn mã")
                                    .font(.headline)
                                Text("v\\(BarcodeSharedStore.currentVersionName) · \\(model.accountLabel)")
                                    .font(.caption)
                                    .foregroundColor(.secondary)
                                    .lineLimit(1)
                            }
                            Spacer()
                            Text("\\(model.queueCount) lượt")
                                .font(.system(.caption, design: .monospaced).bold())
                                .padding(.horizontal, 10)
                                .padding(.vertical, 5)
                                .background(Color.blue.opacity(0.14))
                                .foregroundColor(.blue)
                                .cornerRadius(8)
                        }

                        Divider()

                        HStack {
                            Label("\\(model.productCount) sản phẩm", systemImage: "barcode.viewfinder")
                                .font(.subheadline.weight(.semibold))
                            Spacer()
                            Text("Đồng bộ: \\(model.lastSyncLabel)")
                                .font(.caption.monospacedDigit())
                                .foregroundColor(.secondary)
                        }

                        Text(model.syncStatusText)
                            .font(.caption)
                            .foregroundColor(.secondary)

                        if !model.channelId.isEmpty {
                            Text("Mã kênh: \\(String(model.channelId.prefix(14)))...")
                                .font(.system(.caption2, design: .monospaced))
                                .foregroundColor(.secondary.opacity(0.85))
                        }

                        HStack(spacing: 8) {
                            Button {
                                model.syncNow()
                            } label: {
                                HStack {
                                    if model.isSyncing {
                                        ProgressView().tint(.white)
                                    } else {
                                        Image(systemName: "arrow.triangle.2.circlepath")
                                    }
                                    Text(model.isSyncing ? "Đang đồng bộ..." : "Đồng bộ ngay")
                                        .fontWeight(.semibold)
                                }
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 11)
                                .background(Color(red: 0.114, green: 0.306, blue: 0.847))
                                .foregroundColor(.white)
                                .cornerRadius(10)
                            }
                            .disabled(model.isSyncing)

                            Button {
                                UIPasteboard.general.string = model.channelId
                                copiedNotice = true
                                DispatchQueue.main.asyncAfter(deadline: .now() + 1.8) {
                                    copiedNotice = false
                                }
                            } label: {
                                Text(copiedNotice ? "Đã chép" : "Chép kênh")
                                    .font(.footnote.bold())
                                    .padding(.horizontal, 14)
                                    .padding(.vertical, 11)
                                    .background(Color(UIColor.tertiarySystemBackground))
                                    .cornerRadius(10)
                            }
                        }

                        Button {
                            showScanner = true
                        } label: {
                            Label("Quét QR tham gia phiên kiểm", systemImage: "qrcode.viewfinder")
                                .font(.footnote.bold())
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 11)
                                .background(Color(red: 0.114, green: 0.306, blue: 0.847).opacity(0.12))
                                .foregroundColor(Color(red: 0.114, green: 0.306, blue: 0.847))
                                .cornerRadius(10)
                        }

                        if !BarcodeSharedStore.shared.hasSharedBridge() {
                            HStack(alignment: .top, spacing: 8) {
                                Image(systemName: "info.circle.fill")
                                    .font(.caption)
                                    .foregroundColor(.orange)
                                Text("Bản IPA cài lại chưa bật App Group: hãy bấm 'Chép kênh' ở trên rồi bấm 'Đồng bộ' trên bàn phím QRBatch để nạp danh sách mã.")
                                    .font(.caption2)
                                    .foregroundColor(.secondary)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                            .padding(10)
                            .background(Color.orange.opacity(0.12))
                            .cornerRadius(10)
                        }
                    }
                    .padding(16)
                    .background(Color(UIColor.secondarySystemBackground))
                    .cornerRadius(14)

                    // Delay / Speed Configuration Card (synced with iOS Keyboard)
                    VStack(alignment: .leading, spacing: 12) {
                        HStack {
                            Label("Tốc độ bắn mã (giây / mã)", systemImage: "clock")
                                .font(.subheadline.bold())
                            Spacer()
                            Text(model.formattedDelayLabel)
                                .font(.system(.caption, design: .monospaced).bold())
                                .padding(.horizontal, 10)
                                .padding(.vertical, 5)
                                .background(Color(red: 0.114, green: 0.306, blue: 0.847).opacity(0.14))
                                .foregroundColor(Color(red: 0.114, green: 0.306, blue: 0.847))
                                .cornerRadius(8)
                        }

                        LazyVGrid(columns: Array(repeating: GridItem(.flexible(), spacing: 8), count: 3), spacing: 8) {
                            ForEach(Self.delayPresets) { preset in
                                let isSelected = model.fireIntervalMs == preset.ms
                                Button {
                                    model.setFireIntervalMs(preset.ms)
                                } label: {
                                    Text("\\(preset.label) / mã")
                                        .font(.system(size: 12, weight: .semibold, design: .monospaced))
                                        .frame(maxWidth: .infinity)
                                        .padding(.vertical, 9)
                                        .background(
                                            isSelected
                                                ? Color(red: 0.114, green: 0.306, blue: 0.847)
                                                : Color(UIColor.tertiarySystemBackground)
                                        )
                                        .foregroundColor(isSelected ? .white : .primary)
                                        .cornerRadius(10)
                                }
                            }
                        }

                        HStack(spacing: 10) {
                            Button {
                                model.setFireIntervalMs(model.fireIntervalMs - 50)
                            } label: {
                                Image(systemName: "minus")
                                    .font(.caption.bold())
                                    .frame(width: 32, height: 32)
                                    .background(Color(UIColor.tertiarySystemBackground))
                                    .cornerRadius(8)
                            }

                            Slider(
                                value: Binding(
                                    get: { min(5.0, max(0.15, Double(model.fireIntervalMs) / 1000.0)) },
                                    set: { model.setFireIntervalMs(Int(($0 * 20.0).rounded()) * 50) }
                                ),
                                in: 0.15...5.0,
                                step: 0.05
                            )
                            .tint(Color(red: 0.114, green: 0.306, blue: 0.847))

                            Button {
                                model.setFireIntervalMs(model.fireIntervalMs + 50)
                            } label: {
                                Image(systemName: "plus")
                                    .font(.caption.bold())
                                    .frame(width: 32, height: 32)
                                    .background(Color(UIColor.tertiarySystemBackground))
                                    .cornerRadius(8)
                            }
                        }

                        Divider()

                        Toggle(isOn: Binding(
                            get: { model.autoEnterEnabled },
                            set: { model.setAutoEnterEnabled($0) }
                        )) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Tự động nhấn Enter sau mỗi mã")
                                    .font(.footnote.weight(.semibold))
                                Text("Đồng bộ trực tiếp với nút Enter trên bàn phím QRBatch")
                                    .font(.caption2)
                                    .foregroundColor(.secondary)
                            }
                        }
                        .tint(Color(red: 0.114, green: 0.306, blue: 0.847))
                    }
                    .padding(16)
                    .background(Color(UIColor.secondarySystemBackground))
                    .cornerRadius(14)

                    // Keyboard Setup Guide Card
                    VStack(alignment: .leading, spacing: 10) {
                        Text("Bật bàn phím bắn mã trên iPhone")
                            .font(.subheadline.bold())

                        VStack(alignment: .leading, spacing: 6) {
                            Text("1. Vào Cài đặt → Cài đặt chung → Bàn phím → Bàn phím → Thêm bàn phím mới → chọn QRBatch Scanner.")
                            Text("2. Chạm vào QRBatch Máy bắn mã → bật \\"Cho phép truy cập đầy đủ\\" để bàn phím tự đồng bộ Firebase.")
                            Text("3. Mở ô kiểm kê → giữ phím 🌐 chọn QRBatch Máy bắn mã → bấm Tự bắn.")
                        }
                        .font(.caption)
                        .foregroundColor(.secondary)

                        Button {
                            if let url = URL(string: UIApplication.openSettingsURLString) {
                                UIApplication.shared.open(url)
                            }
                        } label: {
                            Label("Mở Cài đặt iPhone", systemImage: "gearshape")
                                .font(.footnote.bold())
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 10)
                                .background(Color(UIColor.tertiarySystemBackground))
                                .cornerRadius(10)
                        }
                    }
                    .padding(16)
                    .background(Color(UIColor.secondarySystemBackground))
                    .cornerRadius(14)

                    // Live Test Box Card
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            Text("Ô kiểm thử bắn mã ngay tại đây")
                                .font(.subheadline.bold())
                            Spacer()
                            if !testLogs.isEmpty {
                                Button("Xóa") { testLogs.removeAll() }
                                    .font(.caption.bold())
                            }
                        }

                        TextField("Chạm vào đây, chuyển sang bàn phím QRBatch và bấm Tự bắn...", text: $testInput)
                            .font(.system(.footnote, design: .monospaced))
                            .submitLabel(.done)
                            .focused($isTestInputFocused)
                            .padding(10)
                            .background(Color(UIColor.systemBackground))
                            .cornerRadius(10)
                            .onSubmit {
                                let value = testInput.trimmingCharacters(in: .whitespacesAndNewlines)
                                if !value.isEmpty {
                                    testLogs.insert(value, at: 0)
                                    if testLogs.count > 20 { testLogs.removeLast() }
                                }
                                testInput = ""
                                DispatchQueue.main.async {
                                    isTestInputFocused = true
                                }
                            }

                        if !testLogs.isEmpty {
                            VStack(alignment: .leading, spacing: 4) {
                                ForEach(Array(testLogs.enumerated()), id: \\.offset) { idx, code in
                                    HStack(spacing: 6) {
                                        Image(systemName: "checkmark.circle.fill")
                                            .foregroundColor(.green)
                                            .font(.caption)
                                        Text(code)
                                            .font(.system(.caption, design: .monospaced))
                                        Spacer()
                                        Text("#\\(testLogs.count - idx)")
                                            .font(.caption2.monospacedDigit())
                                            .foregroundColor(.secondary)
                                    }
                                }
                            }
                            .padding(10)
                            .background(Color(UIColor.systemBackground))
                            .cornerRadius(10)
                        }
                    }
                    .padding(16)
                    .background(Color(UIColor.secondarySystemBackground))
                    .cornerRadius(14)
                }
                .padding(16)
            }
            .navigationTitle("QRBatch iOS")
            .navigationBarTitleDisplayMode(.inline)
            .sheet(isPresented: $showScanner) {
                QrCameraScannerSheet { scanned in
                    showScanner = false
                    if let err = model.handleScannedQr(scanned) {
                        model.presentAlert(title: "Quét mã QR", message: err)
                    }
                }
            }
        }
        .navigationViewStyle(.stack)
    }
}

// MARK: - 4. Tab 2: Account, Web QR Approval, Theme & App Updates
// MARK: - 3B. Check Sessions Tab (Đang kiểm / Đã kết thúc / Thành viên / Tạo phiên)
struct SessionsTabView: View {
    @ObservedObject var model: AppViewModel
    @State private var filterMode: Int = 0
    @State private var showCreateSheet: Bool = false
    @State private var showScanner: Bool = false
    @State private var qrInviteSession: CheckSessionItem? = nil
    @State private var sessionToEnd: CheckSessionItem? = nil

    private var activeCount: Int {
        model.checkSessions.filter { $0.status == "active" }.count
    }

    private var completedCount: Int {
        model.checkSessions.filter { $0.status == "completed" }.count
    }

    private var filteredSessions: [CheckSessionItem] {
        switch filterMode {
        case 1:
            return model.checkSessions.filter { $0.status == "active" }
        case 2:
            return model.checkSessions.filter { $0.status == "completed" }
        default:
            return model.checkSessions
        }
    }

    private func formatIsoShort(_ iso: String) -> String {
        guard iso.count >= 16 else { return "" }
        let start = iso.startIndex
        let month = iso[iso.index(start, offsetBy: 5)..<iso.index(start, offsetBy: 7)]
        let day = iso[iso.index(start, offsetBy: 8)..<iso.index(start, offsetBy: 10)]
        let time = iso[iso.index(start, offsetBy: 11)..<iso.index(start, offsetBy: 16)]
        return String(day) + "/" + String(month) + " " + String(time)
    }

    private func sourceName(_ src: String) -> String {
        if src == "android" { return "Android" }
        if src == "ios" { return "iOS" }
        return "Web"
    }

    var body: some View {
        NavigationView {
            ScrollView {
                VStack(alignment: .leading, spacing: 14) {
                    // Header Actions Card
                    VStack(alignment: .leading, spacing: 12) {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Quản lý phiên kiểm")
                                    .font(.headline)
                                Text("\\(activeCount) đang kiểm · \\(completedCount) đã kết thúc")
                                    .font(.caption)
                                    .foregroundColor(.secondary)
                            }
                            Spacer()
                            Button {
                                model.refreshCheckSessions()
                            } label: {
                                Image(systemName: "arrow.clockwise")
                                    .font(.subheadline.bold())
                                    .padding(8)
                                    .background(Color(UIColor.tertiarySystemBackground))
                                    .cornerRadius(10)
                            }
                        }

                        HStack(spacing: 10) {
                            if !model.isInJoinedSession {
                                Button {
                                    showCreateSheet = true
                                } label: {
                                    Label("Tạo phiên kiểm", systemImage: "plus.circle.fill")
                                        .font(.subheadline.bold())
                                        .frame(maxWidth: .infinity)
                                        .padding(.vertical, 11)
                                        .background(Color(red: 0.114, green: 0.306, blue: 0.847))
                                        .foregroundColor(.white)
                                        .cornerRadius(12)
                                }
                            }

                            Button {
                                showScanner = true
                            } label: {
                                Label("Quét QR vào", systemImage: "qrcode.viewfinder")
                                    .font(.subheadline.bold())
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 11)
                                    .background(Color(UIColor.tertiarySystemBackground))
                                    .foregroundColor(.primary)
                                    .cornerRadius(12)
                            }
                        }

                        Label(
                            model.isInJoinedSession
                                ? "Thành viên được thêm · Chỉ xem phiên được mời và chỉ người mở mới kết thúc được."
                                : "Riêng tư · Chỉ bạn và thành viên được thêm vào phiên mới nhìn thấy.",
                            systemImage: "lock.fill"
                        )
                        .font(.caption2)
                        .foregroundColor(.secondary)
                    }
                    .padding(16)
                    .background(Color(UIColor.secondarySystemBackground))
                    .cornerRadius(14)

                    // Segmented Filter
                    Picker("Lọc phiên", selection: $filterMode) {
                        Text("Tất cả (\\(model.checkSessions.count))").tag(0)
                        Text("Đang kiểm (\\(activeCount))").tag(1)
                        Text("Kết thúc (\\(completedCount))").tag(2)
                    }
                    .pickerStyle(.segmented)

                    if let err = model.sessionsErrorMessage {
                        Text(err)
                            .font(.caption)
                            .foregroundColor(.red)
                            .padding(12)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .background(Color.red.opacity(0.1))
                            .cornerRadius(10)
                    }

                    if model.isLoadingSessions && model.checkSessions.isEmpty {
                        HStack {
                            Spacer()
                            ProgressView("Đang tải phiên kiểm...")
                                .padding(.vertical, 28)
                            Spacer()
                        }
                    } else if filteredSessions.isEmpty {
                        VStack(spacing: 8) {
                            Image(systemName: "list.bullet.rectangle")
                                .font(.largeTitle)
                                .foregroundColor(.secondary)
                            Text(filterMode == 1 ? "Chưa có phiên nào đang kiểm" : (filterMode == 2 ? "Chưa có phiên nào kết thúc" : "Chưa có phiên kiểm nào"))
                                .font(.subheadline.bold())
                            Text("Nhấn Tạo phiên kiểm để đặt tên phiên, thêm mô tả và theo dõi thành viên tham gia.")
                                .font(.caption)
                                .foregroundColor(.secondary)
                                .multilineTextAlignment(.center)
                        }
                        .frame(maxWidth: .infinity)
                        .padding(24)
                        .background(Color(UIColor.secondarySystemBackground))
                        .cornerRadius(14)
                    } else {
                        ForEach(filteredSessions) { session in
                            let isActive = session.status == "active"
                            let createdLabel = formatIsoShort(session.createdAtIso)
                            let endedLabel = formatIsoShort(session.endedAtIso)
                            let platformLabel = sourceName(session.createdBySource)

                            VStack(alignment: .leading, spacing: 10) {
                                HStack(alignment: .top, spacing: 8) {
                                    VStack(alignment: .leading, spacing: 3) {
                                        Text(session.name)
                                            .font(.headline)
                                            .foregroundColor(.primary)
                                        if !session.description.isEmpty {
                                            Text(session.description)
                                                .font(.caption)
                                                .foregroundColor(.secondary)
                                        }
                                    }
                                    Spacer()
                                    Text(isActive ? "Đang kiểm" : "Đã kết thúc")
                                        .font(.caption2.bold())
                                        .padding(.horizontal, 9)
                                        .padding(.vertical, 4)
                                        .background(isActive ? Color.green.opacity(0.16) : Color.gray.opacity(0.16))
                                        .foregroundColor(isActive ? .green : .secondary)
                                        .cornerRadius(8)
                                }

                                HStack(spacing: 8) {
                                    Text("Tạo bởi: " + session.createdByLabel + " (" + platformLabel + ")")
                                        .font(.caption2)
                                        .foregroundColor(.secondary)
                                    if !createdLabel.isEmpty {
                                        Text("· " + createdLabel)
                                            .font(.caption2)
                                            .foregroundColor(.secondary)
                                    }
                                }

                                if !isActive && !endedLabel.isEmpty {
                                    Text("Kết thúc lúc: " + endedLabel)
                                        .font(.caption2)
                                        .foregroundColor(.secondary)
                                }

                                if session.totalSteps > 0 {
                                    HStack {
                                        Text("Tiến độ kiểm")
                                            .font(.caption2)
                                            .foregroundColor(.secondary)
                                        Spacer()
                                        Text("\\(session.completedSteps)/\\(session.totalSteps) lượt")
                                            .font(.caption2.bold())
                                    }
                                    ProgressView(
                                        value: Double(min(session.completedSteps, session.totalSteps)),
                                        total: Double(max(1, session.totalSteps))
                                    )
                                    .tint(isActive ? Color(red: 0.114, green: 0.306, blue: 0.847) : .green)
                                }

                                Divider()

                                VStack(alignment: .leading, spacing: 6) {
                                    Label("Thành viên trong phiên (\\(session.members.count))", systemImage: "person.2.fill")
                                        .font(.caption.bold())
                                        .foregroundColor(.secondary)

                                    LazyVGrid(
                                        columns: [GridItem(.adaptive(minimum: 110), spacing: 6)],
                                        alignment: .leading,
                                        spacing: 6
                                    ) {
                                        ForEach(session.members, id: \\.self) { member in
                                            HStack(spacing: 4) {
                                                Circle()
                                                    .fill(Color(red: 0.114, green: 0.306, blue: 0.847))
                                                    .frame(width: 6, height: 6)
                                                Text(member)
                                                    .font(.caption2.bold())
                                                    .lineLimit(1)
                                            }
                                            .padding(.horizontal, 8)
                                            .padding(.vertical, 5)
                                            .frame(maxWidth: .infinity, alignment: .leading)
                                            .background(Color(UIColor.tertiarySystemBackground))
                                            .cornerRadius(8)
                                        }
                                    }
                                }

                                if isActive && !model.isInJoinedSession {
                                    HStack(spacing: 8) {
                                        Button {
                                            qrInviteSession = session
                                        } label: {
                                            Label("QR mời kiểm", systemImage: "qrcode")
                                                .font(.caption.bold())
                                                .frame(maxWidth: .infinity)
                                                .padding(.vertical, 9)
                                                .background(Color(UIColor.tertiarySystemBackground))
                                                .foregroundColor(Color(red: 0.114, green: 0.306, blue: 0.847))
                                                .cornerRadius(10)
                                        }

                                        Button {
                                            sessionToEnd = session
                                        } label: {
                                            Label("Kết thúc phiên", systemImage: "checkmark.circle.fill")
                                                .font(.caption.bold())
                                                .frame(maxWidth: .infinity)
                                                .padding(.vertical, 9)
                                                .background(Color.green.opacity(0.16))
                                                .foregroundColor(.green)
                                                .cornerRadius(10)
                                        }
                                    }
                                    .padding(.top, 2)
                                } else if isActive && model.isInJoinedSession {
                                    Label("Thành viên được thêm · Chỉ người mở mới có thể kết thúc phiên này.", systemImage: "lock.fill")
                                        .font(.caption2)
                                        .foregroundColor(.secondary)
                                        .padding(.top, 2)
                                }
                            }
                            .padding(16)
                            .background(Color(UIColor.secondarySystemBackground))
                            .overlay(
                                RoundedRectangle(cornerRadius: 14)
                                    .stroke(
                                        isActive ? Color(red: 0.114, green: 0.306, blue: 0.847).opacity(0.35) : Color.clear,
                                        lineWidth: 1.2
                                    )
                            )
                            .cornerRadius(14)
                        }
                    }
                }
                .padding(16)
            }
            .navigationTitle("Phiên kiểm")
            .navigationBarTitleDisplayMode(.inline)
            .onAppear {
                model.refreshCheckSessions()
            }
            .sheet(isPresented: $showCreateSheet) {
                CreateCheckSessionSheet(model: model) {
                    showCreateSheet = false
                    filterMode = 1
                }
            }
            .sheet(isPresented: $showScanner) {
                QrCameraScannerSheet { scanned in
                    showScanner = false
                    if let err = model.handleScannedQr(scanned) {
                        model.presentAlert(title: "Quét mã QR", message: err)
                    }
                }
            }
            .sheet(item: $qrInviteSession) { sess in
                SessionInviteQrSheet(
                    channelId: model.channelId,
                    sessionId: sess.id,
                    sessionName: sess.name,
                    ownerName: model.accountLabel.isEmpty ? sess.createdByLabel : model.accountLabel
                )
            }
            .alert(
                "Kết thúc phiên kiểm?",
                isPresented: Binding(
                    get: { sessionToEnd != nil },
                    set: { if !$0 { sessionToEnd = nil } }
                )
            ) {
                Button("Hủy", role: .cancel) { sessionToEnd = nil }
                Button("Kết thúc") {
                    if let target = sessionToEnd {
                        model.endCheckSession(target)
                    }
                    sessionToEnd = nil
                }
            } message: {
                let targetName = sessionToEnd?.name ?? ""
                Text("Chuyển phiên " + targetName + " sang trạng thái Đã kết thúc?")
            }
        }
        .navigationViewStyle(.stack)
    }
}

struct CreateCheckSessionSheet: View {
    @ObservedObject var model: AppViewModel
    let onCreated: () -> Void
    @Environment(\\.dismiss) private var dismiss

    @State private var nameText: String = ""
    @State private var descText: String = ""
    @State private var allowedEmailsText: String = ""
    @State private var isSubmitting: Bool = false
    @State private var errorMsg: String? = nil

    var body: some View {
        NavigationView {
            Form {
                Section(
                    header: Text("Thông tin phiên kiểm"),
                    footer: Text("Chỉ bạn (người mở) và thành viên được thêm hoặc quét QR phiên này mới thấy phiên. Chỉ người mở mới có quyền kết thúc phiên.")
                ) {
                    TextField("Tên phiên kiểm (bắt buộc)", text: $nameText)
                    TextField("Mô tả (không bắt buộc)", text: $descText)
                    TextField("Email thành viên được xem (cách nhau dấu phẩy)", text: $allowedEmailsText)
                        .keyboardType(.emailAddress)
                        .autocapitalization(.none)
                        .disableAutocorrection(true)
                }

                if let err = errorMsg {
                    Section {
                        Text(err)
                            .font(.caption)
                            .foregroundColor(.red)
                    }
                }

                Section {
                    Button {
                        let cleanName = nameText.trimmingCharacters(in: .whitespacesAndNewlines)
                        guard !cleanName.isEmpty else {
                            errorMsg = "Vui lòng nhập tên phiên kiểm."
                            return
                        }
                        errorMsg = nil
                        isSubmitting = true
                        model.createCheckSession(
                            name: cleanName,
                            description: descText,
                            allowedEmailsRaw: allowedEmailsText
                        ) { ok, msg in
                            isSubmitting = false
                            if ok {
                                onCreated()
                            } else {
                                errorMsg = msg
                            }
                        }
                    } label: {
                        HStack {
                            Spacer()
                            if isSubmitting {
                                ProgressView()
                            } else {
                                Text("Bắt đầu phiên kiểm")
                                    .fontWeight(.bold)
                            }
                            Spacer()
                        }
                    }
                    .disabled(isSubmitting)
                }
            }
            .navigationTitle("Tạo phiên kiểm mới")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Hủy") { dismiss() }
                }
            }
        }
    }
}

struct SessionInviteQrSheet: View {
    let channelId: String
    let sessionId: String
    let sessionName: String
    let ownerName: String
    @Environment(\\.dismiss) private var dismiss

    private func buildJoinUri() -> String {
        var comps = URLComponents()
        comps.scheme = "qrbatch"
        comps.host = "join"
        var items: [URLQueryItem] = [
            URLQueryItem(name: "c", value: channelId),
            URLQueryItem(name: "s", value: String(sessionName.prefix(60))),
            URLQueryItem(name: "o", value: String(ownerName.prefix(60)))
        ]
        if BarcodeSharedStore.shared.isValidCheckSessionId(sessionId) {
            items.append(URLQueryItem(name: "sid", value: sessionId))
        }
        comps.queryItems = items
        return comps.string ?? ("qrbatch://join?c=" + channelId + "&sid=" + sessionId)
    }

    private func generateQrImage(from text: String) -> UIImage? {
        guard let data = text.data(using: .utf8),
              let filter = CIFilter(name: "CIQRCodeGenerator") else { return nil }
        filter.setValue(data, forKey: "inputMessage")
        filter.setValue("M", forKey: "inputCorrectionLevel")
        guard let output = filter.outputImage else { return nil }
        let scaled = output.transformed(by: CGAffineTransform(scaleX: 8, y: 8))
        let ctx = CIContext()
        guard let cgImg = ctx.createCGImage(scaled, from: scaled.extent) else { return nil }
        return UIImage(cgImage: cgImg)
    }

    var body: some View {
        NavigationView {
            VStack(spacing: 16) {
                Text(sessionName)
                    .font(.headline)
                    .multilineTextAlignment(.center)

                if let qrImg = generateQrImage(from: buildJoinUri()) {
                    Image(uiImage: qrImg)
                        .interpolation(.none)
                        .resizable()
                        .scaledToFit()
                        .frame(width: 220, height: 220)
                        .padding(14)
                        .background(Color.white)
                        .cornerRadius(16)
                        .shadow(radius: 3)
                }

                Text("Thành viên quét mã này chỉ nhìn thấy đúng phiên kiểm này để kiểm chung. Chỉ người mở phiên mới có quyền kết thúc phiên.")
                    .font(.caption)
                    .foregroundColor(.secondary)
                    .multilineTextAlignment(.center)
                    .padding(.horizontal, 16)

                Spacer()
            }
            .padding(20)
            .navigationTitle("QR mời tham gia")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Đóng") { dismiss() }
                }
            }
        }
    }
}

struct AccountQrTabView: View {
    @ObservedObject var model: AppViewModel
    @State private var showScanner: Bool = false
    @State private var showLogoutConfirm: Bool = false
    @State private var copiedChannel: Bool = false

    var body: some View {
        NavigationView {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    // Card 1: Session Join & Web QR Login Scanner
                    VStack(alignment: .leading, spacing: 10) {
                        HStack(spacing: 10) {
                            Image(systemName: "qrcode.viewfinder")
                                .font(.title2)
                                .foregroundColor(Color(red: 0.114, green: 0.306, blue: 0.847))
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Quét QR · Phiên kiểm / Web")
                                    .font(.subheadline.bold())
                                Text("Quét mã QR phiên kiểm của đồng đội để tham gia kiểm chung, hoặc quét QR đăng nhập trình duyệt Web.")
                                    .font(.caption)
                                    .foregroundColor(.secondary)
                            }
                        }

                        Button {
                            showScanner = true
                        } label: {
                            Label("Quét QR tham gia phiên kiểm / Web", systemImage: "camera.viewfinder")
                                .font(.subheadline.bold())
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 12)
                                .background(Color(red: 0.114, green: 0.306, blue: 0.847))
                                .foregroundColor(.white)
                                .cornerRadius(12)
                        }
                    }
                    .padding(16)
                    .background(Color(UIColor.secondarySystemBackground))
                    .cornerRadius(14)

                    // Card 2: Account Profile & Sync Channel ID
                    VStack(alignment: .leading, spacing: 12) {
                        HStack(spacing: 12) {
                            ZStack {
                                Circle()
                                    .fill(Color(red: 0.114, green: 0.306, blue: 0.847))
                                    .frame(width: 44, height: 44)
                                Text(String(model.accountLabel.prefix(1)).uppercased())
                                    .font(.headline.bold())
                                    .foregroundColor(.white)
                            }

                            VStack(alignment: .leading, spacing: 2) {
                                Text(model.accountLabel)
                                    .font(.subheadline.bold())
                                    .lineLimit(1)
                                Text("Đăng nhập qua \\(model.authProviderDisplay)")
                                    .font(.caption)
                                    .foregroundColor(.secondary)
                            }
                            Spacer()
                            Text("Đã kết nối")
                                .font(.caption2.bold())
                                .padding(.horizontal, 8)
                                .padding(.vertical, 4)
                                .background(Color.green.opacity(0.15))
                                .foregroundColor(.green)
                                .cornerRadius(99)
                        }

                        Divider()

                        HStack(spacing: 8) {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Sync Channel ID")
                                    .font(.caption2.bold())
                                    .foregroundColor(.secondary)
                                Text(model.channelId)
                                    .font(.system(.caption, design: .monospaced).bold())
                                    .lineLimit(1)
                                    .truncationMode(.middle)
                            }
                            Spacer()
                            Button {
                                UIPasteboard.general.string = model.channelId
                                copiedChannel = true
                                DispatchQueue.main.asyncAfter(deadline: .now() + 1.8) {
                                    copiedChannel = false
                                }
                            } label: {
                                Label(copiedChannel ? "Đã chép" : "Chép", systemImage: copiedChannel ? "checkmark" : "doc.on.doc")
                                    .font(.caption.bold())
                                    .padding(.horizontal, 10)
                                    .padding(.vertical, 7)
                                    .background(Color(UIColor.tertiarySystemBackground))
                                    .cornerRadius(8)
                            }
                        }
                        .padding(10)
                        .background(Color(UIColor.systemBackground))
                        .cornerRadius(10)

                        if model.isInJoinedSession {
                            HStack(spacing: 10) {
                                VStack(alignment: .leading, spacing: 2) {
                                    Text("Đang kiểm chung: \\(model.joinedSessionName)")
                                        .font(.caption.bold())
                                        .foregroundColor(Color(red: 0.02, green: 0.47, blue: 0.34))
                                    Text("Tiến độ: \\(model.currentCursorIndex)/\\(model.queueCount) lượt")
                                        .font(.caption2)
                                        .foregroundColor(.secondary)
                                }
                                Spacer()
                                Button("Rời phiên") {
                                    model.leaveJoinedSession()
                                }
                                .font(.caption.bold())
                                .padding(.horizontal, 10)
                                .padding(.vertical, 7)
                                .background(Color.red.opacity(0.12))
                                .foregroundColor(.red)
                                .cornerRadius(8)
                            }
                            .padding(10)
                            .background(Color(red: 0.063, green: 0.725, blue: 0.506).opacity(0.14))
                            .cornerRadius(10)
                        }
                    }
                    .padding(16)
                    .background(Color(UIColor.secondarySystemBackground))
                    .cornerRadius(14)

                    // Card 3: Theme Mode & App Updates
                    VStack(alignment: .leading, spacing: 14) {
                        VStack(alignment: .leading, spacing: 8) {
                            Text("Chế độ giao diện (App & Bàn phím)")
                                .font(.subheadline.bold())
                            Picker("Giao diện", selection: Binding(
                                get: { model.themeMode },
                                set: { model.setThemeMode($0) }
                            )) {
                                Text("Hệ thống").tag(KeyboardThemeMode.system)
                                Text("Sáng").tag(KeyboardThemeMode.light)
                                Text("Tối").tag(KeyboardThemeMode.dark)
                            }
                            .pickerStyle(.segmented)
                        }

                        Divider()

                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text("Phiên bản iOS: v\\(BarcodeSharedStore.currentVersionName)")
                                    .font(.subheadline.bold())
                                if let msg = model.updateStatusMessage {
                                    Text(msg)
                                        .font(.caption)
                                        .foregroundColor(.secondary)
                                }
                            }
                            Spacer()
                            if let info = model.updateInfo, info.isNewer {
                                Text("Có \\(info.tagName)")
                                    .font(.caption2.bold())
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 4)
                                    .background(Color.orange.opacity(0.18))
                                    .foregroundColor(.orange)
                                    .cornerRadius(99)
                            } else {
                                Text("Mới nhất")
                                    .font(.caption2.bold())
                                    .padding(.horizontal, 8)
                                    .padding(.vertical, 4)
                                    .background(Color.green.opacity(0.15))
                                    .foregroundColor(.green)
                                    .cornerRadius(99)
                            }
                        }

                        Button {
                            model.checkForUpdates(manual: true)
                        } label: {
                            HStack {
                                if model.checkingUpdate {
                                    ProgressView().tint(.white)
                                } else {
                                    Image(systemName: "arrow.down.circle")
                                }
                                Text(model.checkingUpdate ? "Đang kiểm tra..." : "Kiểm tra cập nhật .IPA")
                                    .fontWeight(.semibold)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 12)
                            .background(Color(red: 0.114, green: 0.306, blue: 0.847))
                            .foregroundColor(.white)
                            .cornerRadius(12)
                        }
                        .disabled(model.checkingUpdate)

                        Button {
                            model.launchGoogleSignIn()
                        } label: {
                            Label("Đổi sang tài khoản Google", systemImage: "g.circle.fill")
                                .font(.subheadline.bold())
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 11)
                                .background(Color(UIColor.tertiarySystemBackground))
                                .foregroundColor(.primary)
                                .cornerRadius(12)
                        }

                        Button {
                            model.reopenWelcome()
                        } label: {
                            Label("Xem lại giới thiệu ứng dụng", systemImage: "sparkles")
                                .font(.subheadline.weight(.medium))
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 11)
                                .background(Color(UIColor.tertiarySystemBackground))
                                .foregroundColor(.primary)
                                .cornerRadius(12)
                        }

                        Button(role: .destructive) {
                            showLogoutConfirm = true
                        } label: {
                            Label("Đăng xuất tài khoản", systemImage: "rectangle.portrait.and.arrow.right")
                                .font(.subheadline.bold())
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 11)
                                .background(Color.red.opacity(0.12))
                                .foregroundColor(.red)
                                .cornerRadius(12)
                        }
                    }
                    .padding(16)
                    .background(Color(UIColor.secondarySystemBackground))
                    .cornerRadius(14)
                }
                .padding(16)
            }
            .navigationTitle("Tài khoản & QR")
            .navigationBarTitleDisplayMode(.inline)
            .sheet(isPresented: $showScanner) {
                QrCameraScannerSheet { scanned in
                    showScanner = false
                    if let err = model.handleScannedQr(scanned) {
                        model.presentAlert(title: "Quét mã QR", message: err)
                    }
                }
            }
            .alert("Đăng xuất khỏi thiết bị này?", isPresented: $showLogoutConfirm) {
                Button("Hủy", role: .cancel) {}
                Button("Đăng xuất", role: .destructive) {
                    model.signOut()
                }
            } message: {
                Text("Bạn có thể đăng nhập lại bất cứ lúc nào bằng Google, Email hoặc mã QR.")
            }
        }
        .navigationViewStyle(.stack)
    }
}

// MARK: - 5. iOS Update Sheet (Direct .IPA + Share Sheet + Verified 1-Tap Installer)
private struct DownloadedIpaItem: Identifiable {
    let id = UUID()
    let url: URL
}

private struct IpaActivitySheet: UIViewControllerRepresentable {
    let fileUrl: URL

    func makeUIViewController(context: Context) -> UIActivityViewController {
        UIActivityViewController(activityItems: [fileUrl], applicationActivities: nil)
    }

    func updateUIViewController(_ uiViewController: UIActivityViewController, context: Context) {}
}

struct UpdateSheetView: View {
    let info: IosReleaseUpdateInfo
    let onDismiss: () -> Void

    @State private var isDownloadingIpa: Bool = false
    @State private var downloadError: String? = nil
    @State private var downloadedIpa: DownloadedIpaItem? = nil

    var body: some View {
        let oneTap = IosAppUpdater.preferredOneTapInstaller(for: info.ipaDownloadUrl)

        NavigationView {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    HStack(spacing: 12) {
                        ZStack {
                            RoundedRectangle(cornerRadius: 14, style: .continuous)
                                .fill(Color(red: 0.114, green: 0.306, blue: 0.847))
                                .frame(width: 52, height: 52)
                            Image(systemName: "arrow.down.app.fill")
                                .font(.title2)
                                .foregroundColor(.white)
                        }

                        VStack(alignment: .leading, spacing: 3) {
                            Text("QRBatch iOS \\(info.tagName)")
                                .font(.title3.bold())
                            Text("Hiện tại: v\\(BarcodeSharedStore.currentVersionName) → Mới: \\(info.tagName)\\(info.assetSizeBytes > 0 ? " · \\(IosAppUpdater.formatBytes(info.assetSizeBytes))" : "")")
                                .font(.caption)
                                .foregroundColor(.secondary)
                        }
                    }

                    if !info.releaseNotes.isEmpty {
                        VStack(alignment: .leading, spacing: 6) {
                            Text("Nội dung cập nhật")
                                .font(.caption.bold())
                                .foregroundColor(.secondary)
                            Text(info.releaseNotes)
                                .font(.footnote)
                                .fixedSize(horizontal: false, vertical: true)
                        }
                        .padding(12)
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .background(Color(UIColor.secondarySystemBackground))
                        .cornerRadius(12)
                    }

                    Text("Lưu ý iOS: Apple không cho ứng dụng ngoài App Store tự cài đè ngầm. Hãy tải file .IPA rồi mở bằng AltStore, SideStore, ESign, TrollStore hoặc cài qua Sideloadly trên máy tính.")
                        .font(.caption)
                        .foregroundColor(.secondary)
                        .fixedSize(horizontal: false, vertical: true)

                    if let oneTap = oneTap {
                        VStack(alignment: .leading, spacing: 6) {
                            Button {
                                UIApplication.shared.open(oneTap.url)
                            } label: {
                                Label("Cập nhật 1 chạm qua \\(oneTap.name)", systemImage: "bolt.fill")
                                    .font(.headline)
                                    .frame(maxWidth: .infinity)
                                    .padding(.vertical, 13)
                                    .background(Color(red: 0.063, green: 0.725, blue: 0.506))
                                    .foregroundColor(Color(red: 0.059, green: 0.09, blue: 0.165))
                                    .cornerRadius(12)
                            }

                            if oneTap.isTrollStore {
                                Text("Nếu máy mở Kính lúp, hãy vào TrollStore → Settings → bật URL Scheme Enabled, hoặc dùng nút Tải & Chia sẻ file .IPA bên dưới.")
                                    .font(.caption2)
                                    .foregroundColor(.secondary)
                                    .fixedSize(horizontal: false, vertical: true)
                            }
                        }
                    }

                    Button {
                        downloadError = nil
                        isDownloadingIpa = true
                        IosAppUpdater.downloadIpaToTemp(from: info.ipaDownloadUrl, fileName: info.assetName) { result in
                            isDownloadingIpa = false
                            switch result {
                            case .success(let fileUrl):
                                downloadedIpa = DownloadedIpaItem(url: fileUrl)
                            case .failure(let err):
                                downloadError = err.localizedDescription
                            }
                        }
                    } label: {
                        HStack(spacing: 8) {
                            if isDownloadingIpa {
                                ProgressView()
                                    .progressViewStyle(CircularProgressViewStyle(tint: .white))
                                Text("Đang tải \\(info.assetName)...")
                                    .font(.headline)
                            } else {
                                Label("Tải & Mở file .IPA (AltStore / ESign / Tệp)", systemImage: "square.and.arrow.up.fill")
                                    .font(.headline)
                            }
                        }
                        .frame(maxWidth: .infinity)
                        .padding(.vertical, 13)
                        .background(Color(red: 0.114, green: 0.306, blue: 0.847))
                        .foregroundColor(.white)
                        .cornerRadius(12)
                    }
                    .disabled(isDownloadingIpa)

                    if let downloadError = downloadError, !downloadError.isEmpty {
                        Text(downloadError)
                            .font(.caption)
                            .foregroundColor(.red)
                            .fixedSize(horizontal: false, vertical: true)
                    }

                    Button {
                        if let url = URL(string: info.ipaDownloadUrl) {
                            UIApplication.shared.open(url)
                        }
                    } label: {
                        Label("Tải trực tiếp trên Safari", systemImage: "safari.fill")
                            .font(.subheadline.weight(.semibold))
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 11)
                            .background(Color(UIColor.secondarySystemBackground))
                            .foregroundColor(.primary)
                            .cornerRadius(12)
                    }
                }
                .padding(20)
            }
            .navigationTitle("Cập nhật ứng dụng")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .navigationBarTrailing) {
                    Button("Đóng") { onDismiss() }
                }
            }
            .sheet(item: $downloadedIpa) { item in
                IpaActivitySheet(fileUrl: item.url)
            }
        }
        .navigationViewStyle(.stack)
    }
}

// MARK: - 6. Camera QR Scanner Sheet
struct QrCameraScannerSheet: UIViewControllerRepresentable {
    let onFound: (String) -> Void

    func makeUIViewController(context: Context) -> QrScannerViewController {
        let vc = QrScannerViewController()
        vc.onFound = onFound
        return vc
    }

    func updateUIViewController(_ uiViewController: QrScannerViewController, context: Context) {}
}

final class QrScannerViewController: UIViewController, AVCaptureMetadataOutputObjectsDelegate {
    var onFound: ((String) -> Void)?
    private let session = AVCaptureSession()
    private var previewLayer: AVCaptureVideoPreviewLayer?
    private var didReport = false

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black

        guard let device = AVCaptureDevice.default(for: .video),
              let input = try? AVCaptureDeviceInput(device: device),
              session.canAddInput(input) else {
            showErrorLabel("Không thể mở Camera trên thiết bị này.")
            return
        }
        session.addInput(input)

        let output = AVCaptureMetadataOutput()
        if session.canAddOutput(output) {
            session.addOutput(output)
            output.setMetadataObjectsDelegate(self, queue: DispatchQueue.main)
            output.metadataObjectTypes = [.qr]
        }

        let preview = AVCaptureVideoPreviewLayer(session: session)
        preview.frame = view.layer.bounds
        preview.videoGravity = .resizeAspectFill
        view.layer.addSublayer(preview)
        previewLayer = preview

        DispatchQueue.global(qos: .userInitiated).async { [weak self] in
            self?.session.startRunning()
        }
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        previewLayer?.frame = view.layer.bounds
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        if session.isRunning {
            DispatchQueue.global(qos: .userInitiated).async { [weak self] in
                self?.session.stopRunning()
            }
        }
    }

    func metadataOutput(
        _ output: AVCaptureMetadataOutput,
        didOutput metadataObjects: [AVMetadataObject],
        from connection: AVCaptureConnection
    ) {
        guard !didReport,
              let obj = metadataObjects.first as? AVMetadataMachineReadableCodeObject,
              let value = obj.stringValue, !value.isEmpty else {
            return
        }
        didReport = true
        session.stopRunning()
        onFound?(value)
    }

    private func showErrorLabel(_ text: String) {
        let label = UILabel()
        label.text = text
        label.textColor = .white
        label.textAlignment = .center
        label.numberOfLines = 0
        label.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(label)
        NSLayoutConstraint.activate([
            label.centerXAnchor.constraint(equalTo: view.centerXAnchor),
            label.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            label.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 24),
            label.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -24),
        ])
    }
}
`;

  const iosReadmeMd = `# QRBatch Máy bắn mã vạch cho iPhone / iOS (v${APK_TEMPLATE_VERSION_NAME})

Ứng dụng iOS đầy đủ màn hình giới thiệu, đăng nhập Google / Email / QR, phê duyệt đăng nhập Web bằng QR, kiểm tra cập nhật \`.IPA\` tự động và **Bàn phím bắn mã vạch Apple Style** (hỗ trợ Sáng / Tối / Theo hệ thống).

## Cách cài & cập nhật file \`QRBatch-iOS-Keyboard.ipa\` trên iPhone
1. Tải file **\`QRBatch-iOS-Keyboard.ipa\`** từ GitHub Releases (hoặc bấm trực tiếp trong app khi có thông báo bản mới).
2. Cài lên iPhone bằng **Sideloadly**, **AltStore / SideStore**, **TrollStore** hoặc biên dịch bằng **Xcode**.
3. Với **AltStore / SideStore / TrollStore**, khi có bản mới app sẽ hiển thị nút **Cập nhật 1 chạm** mở trực tiếp công cụ cài đặt ngay trên iPhone không cần máy tính.
`;

  return [
    {
      path: 'ios/project.yml',
      label: 'ios/project.yml',
      content: projectYml,
    },
    {
      path: 'ios/App/Info.plist',
      label: 'ios/App/Info.plist',
      content: appInfoPlist,
    },
    {
      path: 'ios/App/QRBatchKeyboard.entitlements',
      label: 'ios/App/QRBatchKeyboard.entitlements',
      content: appEntitlements,
    },
    {
      path: 'ios/App/Assets.xcassets/Contents.json',
      label: 'ios/App/Assets.xcassets/Contents.json',
      content: assetsContentsJson,
    },
    {
      path: 'ios/App/Assets.xcassets/AppIcon.appiconset/Contents.json',
      label: 'ios/App/Assets.xcassets/AppIcon.appiconset/Contents.json',
      content: appIconContentsJson,
    },
    {
      path: 'ios/App/Assets.xcassets/AppIcon.appiconset/AppIcon.png',
      label: 'AppIcon.png',
      content: IOS_APP_ICON_PNG_BASE64,
      encoding: 'base64',
    },
    {
      path: 'ios/App/IosAppUpdater.swift',
      label: 'ios/App/IosAppUpdater.swift',
      content: iosAppUpdaterSwift,
    },
    {
      path: 'ios/App/GoogleWebAuthManager.swift',
      label: 'ios/App/GoogleWebAuthManager.swift',
      content: googleWebAuthManagerSwift,
    },
    {
      path: 'ios/App/QRBatchApp.swift',
      label: 'ios/App/QRBatchApp.swift',
      content: qrBatchAppSwift,
    },
    {
      path: 'ios/KeyboardExtension/Info.plist',
      label: 'ios/KeyboardExtension/Info.plist',
      content: extInfoPlist,
    },
    {
      path: 'ios/KeyboardExtension/QRBatchKeyboardExtension.entitlements',
      label: 'ios/KeyboardExtension/QRBatchKeyboardExtension.entitlements',
      content: extEntitlements,
    },
    {
      path: 'ios/KeyboardExtension/KeyboardViewController.swift',
      label: 'ios/KeyboardExtension/KeyboardViewController.swift',
      content: keyboardViewControllerSwift,
    },
    {
      path: 'ios/Shared/BarcodeSharedStore.swift',
      label: 'ios/Shared/BarcodeSharedStore.swift',
      content: barcodeSharedStoreSwift,
    },
    {
      path: 'ios/Shared/FirebaseSyncClient.swift',
      label: 'ios/Shared/FirebaseSyncClient.swift',
      content: firebaseSyncClientSwift,
    },
    {
      path: 'ios/README.md',
      label: 'ios/README.md',
      content: iosReadmeMd,
    },
  ];
}

export async function downloadIosProjectZip(
  syncChannelId = '',
  githubRepo = DEFAULT_APK_GITHUB_REPO
): Promise<void> {
  const zip = new JSZip();
  const files = getIosProjectFiles(syncChannelId, githubRepo);
  for (const file of files) {
    if (file.encoding === 'base64') {
      zip.file(file.path, file.content, { base64: true });
    } else {
      zip.file(file.path, file.content);
    }
  }
  const blob = await zip.generateAsync({ type: 'blob' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = `QRBatch-iOS-Keyboard-v${APK_TEMPLATE_VERSION_NAME}.zip`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}
