import JSZip from 'jszip';
import { FIREBASE_PUBLIC_CONFIG } from '../firebase';
import {
  APK_TEMPLATE_VERSION_CODE,
  APK_TEMPLATE_VERSION_NAME,
} from './githubRelease';

export interface IosSourceFile {
  path: string;
  label: string;
  content: string;
}

function escapeSwiftString(value: string): string {
  return value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"');
}

export function getIosProjectFiles(syncChannelId = ''): IosSourceFile[] {
  const safeChannelId = escapeSwiftString(syncChannelId.trim());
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
    <key>CFBundleVersion</key>
    <string>${APK_TEMPLATE_VERSION_CODE}</string>
    <key>LSRequiresIPhoneOS</key>
    <true/>
    <key>NSCameraUsageDescription</key>
    <string>Quét mã QR ghép nối kênh đồng bộ từ QRBatch Web.</string>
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

enum BarcodeSubmitMode: String, CaseIterable {
    case enter = "enter"
    case tab = "tab"
    case none = "none"

    var shortLabel: String {
        switch self {
        case .enter: return "↵ Enter"
        case .tab: return "⇥ Tab"
        case .none: return "Chỉ mã"
        }
    }

    var descriptionText: String {
        switch self {
        case .enter: return "Chế độ gửi: Dán mã + Enter (\\n)"
        case .tab: return "Chế độ gửi: Dán mã + Tab (\\t)"
        case .none: return "Chế độ gửi: Chỉ dán mã"
        }
    }

    func next() -> BarcodeSubmitMode {
        switch self {
        case .enter: return .tab
        case .tab: return .none
        case .none: return .enter
        }
    }
}

final class BarcodeSharedStore {
    static let shared = BarcodeSharedStore()

    static let appGroupId = "group.com.qrbatch.keyboard"
    static let defaultChannelId = "${safeChannelId}"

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
    private let keyLastSyncTime = "qrbatch_last_sync_time"

    private var stores: [UserDefaults] {
        var list: [UserDefaults] = []
        if let groupDefaults = UserDefaults(suiteName: Self.appGroupId) {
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

    private func writeToAll(_ block: (UserDefaults) -> Void) {
        for store in stores {
            block(store)
            store.synchronize()
        }
    }

    func isValidChannelId(_ raw: String) -> Bool {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard trimmed.count >= 16, trimmed.count <= 64 else { return false }
        let allowed = CharacterSet(charactersIn: "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789_-")
        return trimmed.unicodeScalars.allSatisfy { allowed.contains($0) }
    }

    func extractChannelId(from raw: String) -> String? {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !trimmed.isEmpty else { return nil }
        if isValidChannelId(trimmed) {
            return trimmed
        }
        if let comps = URLComponents(string: trimmed), let items = comps.queryItems {
            for name in ["c", "channel", "channelId"] {
                if let val = items.first(where: { $0.name == name })?.value?.trimmingCharacters(in: .whitespacesAndNewlines),
                   isValidChannelId(val) {
                    return val
                }
            }
        }
        if trimmed.hasPrefix("{"), let data = trimmed.data(using: .utf8),
           let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] {
            for key in ["c", "channelId", "syncChannelId"] {
                if let val = obj[key] as? String, isValidChannelId(val) {
                    return val.trimmingCharacters(in: .whitespacesAndNewlines)
                }
            }
        }
        if let range = trimmed.range(of: "qrb_[A-Za-z0-9_-]{12,60}", options: .regularExpression) {
            let match = String(trimmed[range])
            if isValidChannelId(match) { return match }
        }
        return nil
    }

    func getChannelId() -> String {
        if let saved = readString(keyChannelId), isValidChannelId(saved) {
            return saved
        }
        if isValidChannelId(Self.defaultChannelId) {
            return Self.defaultChannelId
        }
        return ""
    }

    func saveChannelId(_ raw: String) {
        let trimmed = raw.trimmingCharacters(in: .whitespacesAndNewlines)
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
        guard let raw = readString(keyItemsJson),
              let data = raw.data(using: .utf8),
              let decoded = try? JSONDecoder().decode([ProductBarcodeItem].self, from: data) else {
            return []
        }
        return decoded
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
        return 500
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

    func cycleSubmitMode() -> BarcodeSubmitMode {
        let next = getSubmitMode().next()
        setSubmitMode(next)
        return next
    }
}
`;

  const firebaseSyncClientSwift = `import Foundation

struct FirebaseSyncResult {
    let success: Bool
    let productCount: Int
    let queueCount: Int
    let message: String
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
            DispatchQueue.main.async {
                completion(
                    FirebaseSyncResult(
                        success: true,
                        productCount: prodCount,
                        queueCount: queueCount,
                        message: "Đã đồng bộ \\(prodCount) sản phẩm · \\(queueCount) lượt bắn"
                    )
                )
            }
        }.resume()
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

  const keyboardViewControllerSwift = `import UIKit

final class KeyboardViewController: UIInputViewController {

    private let store = BarcodeSharedStore.shared
    private var queue: [ScanStepEntry] = []
    private var cursorIndex: Int = 0
    private var isAutoFiring: Bool = false
    private var isSyncing: Bool = false
    private var statusMessage: String = ""
    private var autoFireTimer: Timer?

    private let statusDot = UIView()
    private let counterLabel = UILabel()
    private let codePreviewLabel = UILabel()
    private let namePreviewLabel = UILabel()
    private let playPauseButton = UIButton(type: .system)
    private let submitModeButton = UIButton(type: .system)
    private var speedButtons: [(Int, UIButton)] = []
    private var heightConstraint: NSLayoutConstraint?

    override func viewDidLoad() {
        super.viewDidLoad()
        buildScannerDeck()
        reloadFromStore()
        refreshUI()
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        reloadFromStore()
        refreshUI()
        if queue.isEmpty && !isSyncing && hasFullAccess && !store.getChannelId().isEmpty {
            triggerKeyboardSync(silent: true)
        }
    }

    override func viewWillDisappear(_ animated: Bool) {
        stopAutoFire()
        super.viewWillDisappear(animated)
    }

    private func buildScannerDeck() {
        view.backgroundColor = hexColor("#0B1120")

        let rootStack = UIStackView()
        rootStack.axis = .vertical
        rootStack.spacing = 8
        rootStack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(rootStack)

        let hc = view.heightAnchor.constraint(equalToConstant: 224)
        hc.priority = UILayoutPriority(999)
        hc.isActive = true
        heightConstraint = hc

        NSLayoutConstraint.activate([
            rootStack.topAnchor.constraint(equalTo: view.topAnchor, constant: 8),
            rootStack.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 10),
            rootStack.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -10),
            rootStack.bottomAnchor.constraint(lessThanOrEqualTo: view.bottomAnchor, constant: -10),
        ])

        // Row 1: Status bar
        let topRow = UIStackView()
        topRow.axis = .horizontal
        topRow.alignment = .center
        topRow.spacing = 6

        statusDot.translatesAutoresizingMaskIntoConstraints = false
        statusDot.layer.cornerRadius = 4
        statusDot.backgroundColor = hexColor("#64748B")
        NSLayoutConstraint.activate([
            statusDot.widthAnchor.constraint(equalToConstant: 8),
            statusDot.heightAnchor.constraint(equalToConstant: 8),
        ])

        counterLabel.font = UIFont.monospacedSystemFont(ofSize: 13, weight: .bold)
        counterLabel.textColor = hexColor("#F8FAFC")
        counterLabel.setContentHuggingPriority(.defaultLow, for: .horizontal)

        let syncBtn = makeSmallChip(title: "↻ Đồng bộ", bg: "#1E293B", fg: "#93C5FD", action: #selector(handleSyncTap))
        let resetBtn = makeSmallChip(title: "↺ 0", bg: "#1E293B", fg: "#CBD5E1", action: #selector(handleResetTap))
        let globeBtn = makeSmallChip(title: "🌐 Phím", bg: "#1E293B", fg: "#F8FAFC", action: #selector(handleSwitchKeyboard))

        topRow.addArrangedSubview(statusDot)
        topRow.addArrangedSubview(counterLabel)
        topRow.addArrangedSubview(syncBtn)
        topRow.addArrangedSubview(resetBtn)
        topRow.addArrangedSubview(globeBtn)
        rootStack.addArrangedSubview(topRow)

        // Row 2: Current SKU preview card
        let previewCard = UIView()
        previewCard.backgroundColor = hexColor("#111827")
        previewCard.layer.cornerRadius = 11
        previewCard.layer.borderWidth = 1
        previewCard.layer.borderColor = hexColor("#2A364F").cgColor

        let previewStack = UIStackView()
        previewStack.axis = .vertical
        previewStack.spacing = 2
        previewStack.translatesAutoresizingMaskIntoConstraints = false
        previewCard.addSubview(previewStack)

        NSLayoutConstraint.activate([
            previewStack.topAnchor.constraint(equalTo: previewCard.topAnchor, constant: 8),
            previewStack.bottomAnchor.constraint(equalTo: previewCard.bottomAnchor, constant: -8),
            previewStack.leadingAnchor.constraint(equalTo: previewCard.leadingAnchor, constant: 12),
            previewStack.trailingAnchor.constraint(equalTo: previewCard.trailingAnchor, constant: -12),
        ])

        codePreviewLabel.font = UIFont.monospacedSystemFont(ofSize: 14, weight: .bold)
        codePreviewLabel.textColor = hexColor("#6EE7B7")
        codePreviewLabel.lineBreakMode = .byTruncatingMiddle

        namePreviewLabel.font = UIFont.systemFont(ofSize: 11.5, weight: .regular)
        namePreviewLabel.textColor = hexColor("#94A3B8")
        namePreviewLabel.lineBreakMode = .byTruncatingTail

        previewStack.addArrangedSubview(codePreviewLabel)
        previewStack.addArrangedSubview(namePreviewLabel)
        rootStack.addArrangedSubview(previewCard)

        // Row 3: Primary transport controls
        let actionRow = UIStackView()
        actionRow.axis = .horizontal
        actionRow.spacing = 6
        actionRow.distribution = .fill

        let prevBtn = makeActionButton(title: "◀", bg: "#1E293B", fg: "#E2E8F0", border: "#334155", action: #selector(handlePrevTap))
        prevBtn.widthAnchor.constraint(equalToConstant: 42).isActive = true

        playPauseButton.setTitle("▶ Tự bắn", for: .normal)
        playPauseButton.titleLabel?.font = UIFont.systemFont(ofSize: 14, weight: .bold)
        playPauseButton.setTitleColor(.white, for: .normal)
        playPauseButton.backgroundColor = hexColor("#2563EB")
        playPauseButton.layer.cornerRadius = 11
        playPauseButton.heightAnchor.constraint(equalToConstant: 46).isActive = true
        playPauseButton.addTarget(self, action: #selector(handleToggleAutoFire), for: .touchUpInside)

        let stepOneBtn = makeActionButton(title: "+1 Mã ↵", bg: "#059669", fg: "#FFFFFF", border: nil, action: #selector(handleStepOneTap))
        stepOneBtn.widthAnchor.constraint(equalToConstant: 96).isActive = true

        let nextBtn = makeActionButton(title: "▶", bg: "#1E293B", fg: "#E2E8F0", border: "#334155", action: #selector(handleNextTap))
        nextBtn.widthAnchor.constraint(equalToConstant: 42).isActive = true

        actionRow.addArrangedSubview(prevBtn)
        actionRow.addArrangedSubview(playPauseButton)
        actionRow.addArrangedSubview(stepOneBtn)
        actionRow.addArrangedSubview(nextBtn)
        rootStack.addArrangedSubview(actionRow)

        // Row 4: Speed presets + Submit Mode + Clear + Manual Enter
        let bottomRow = UIStackView()
        bottomRow.axis = .horizontal
        bottomRow.spacing = 4
        bottomRow.distribution = .fill

        let speedStack = UIStackView()
        speedStack.axis = .horizontal
        speedStack.spacing = 4
        speedStack.distribution = .fillEqually

        let presets: [(Int, String)] = [(300, "0.3s"), (500, "0.5s"), (800, "0.8s"), (1200, "1.2s")]
        speedButtons.removeAll()
        for (ms, label) in presets {
            let btn = UIButton(type: .system)
            btn.setTitle(label, for: .normal)
            btn.titleLabel?.font = UIFont.monospacedSystemFont(ofSize: 11.5, weight: .bold)
            btn.layer.cornerRadius = 8
            btn.layer.borderWidth = 1
            btn.heightAnchor.constraint(equalToConstant: 34).isActive = true
            btn.tag = ms
            btn.addTarget(self, action: #selector(handleSpeedChipTap(_:)), for: .touchUpInside)
            speedButtons.append((ms, btn))
            speedStack.addArrangedSubview(btn)
        }

        submitModeButton.titleLabel?.font = UIFont.systemFont(ofSize: 11, weight: .bold)
        submitModeButton.setTitleColor(hexColor("#93C5FD"), for: .normal)
        submitModeButton.backgroundColor = hexColor("#1E3258")
        submitModeButton.layer.cornerRadius = 8
        submitModeButton.layer.borderWidth = 1
        submitModeButton.layer.borderColor = hexColor("#2563EB").cgColor
        submitModeButton.contentEdgeInsets = UIEdgeInsets(top: 0, left: 8, bottom: 0, right: 8)
        submitModeButton.heightAnchor.constraint(equalToConstant: 34).isActive = true
        submitModeButton.addTarget(self, action: #selector(handleSubmitModeTap), for: .touchUpInside)

        let clearBtn = makeIconButton(title: "⌫", bg: "#3B1518", fg: "#FCA5A5", border: "#7F1D1D", action: #selector(handleClearTap))
        let enterBtn = makeIconButton(title: "↵", bg: "#334155", fg: "#F8FAFC", border: nil, action: #selector(handleManualEnterTap))

        bottomRow.addArrangedSubview(speedStack)
        bottomRow.addArrangedSubview(submitModeButton)
        bottomRow.addArrangedSubview(clearBtn)
        bottomRow.addArrangedSubview(enterBtn)
        rootStack.addArrangedSubview(bottomRow)
    }

    private func reloadFromStore() {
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
            statusMessage = "Cần bật 'Cho phép truy cập đầy đủ' trong Cài đặt → Bàn phím → QRBatch"
            refreshUI()
            return
        }

        // Fallback for free sideloads without App Group: pick up channel ID from clipboard if needed
        if store.getChannelId().isEmpty, let clip = UIPasteboard.general.string,
           let extracted = store.extractChannelId(from: clip) {
            store.saveChannelId(extracted)
        }

        let channel = store.getChannelId()
        if channel.isEmpty {
            statusMessage = "Sao chép mã kênh (qrb_...) từ QRBatch rồi bấm ↻ Đồng bộ"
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
            self.statusMessage = res.success
                ? "Đã tải \\(res.queueCount) mã bắn (\\(res.productCount) SP)"
                : res.message
            self.refreshUI()
        }
    }

    @objc private func handleResetTap() {
        stopAutoFire()
        cursorIndex = 0
        store.setCursor(0)
        statusMessage = "Đã đặt lại về mã đầu tiên"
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
        statusMessage = ""
        refreshUI()
    }

    @objc private func handleNextTap() {
        stopAutoFire()
        guard !queue.isEmpty else { return }
        cursorIndex = min(queue.count, cursorIndex + 1)
        store.setCursor(cursorIndex)
        statusMessage = ""
        refreshUI()
    }

    @objc private func handleToggleAutoFire() {
        if isAutoFiring {
            stopAutoFire()
            statusMessage = "Đã tạm dừng ở lượt \\(cursorIndex)/\\(queue.count)"
            refreshUI()
        } else {
            startAutoFire()
        }
    }

    @objc private func handleStepOneTap() {
        stopAutoFire()
        reloadFromStore()
        guard !queue.isEmpty else {
            statusMessage = "Chưa có mã sản phẩm — bấm ↻ Đồng bộ"
            refreshUI()
            return
        }
        if cursorIndex >= queue.count {
            cursorIndex = 0
        }
        fireNextEntry(fromAutoLoop: false)
    }

    @objc private func handleSpeedChipTap(_ sender: UIButton) {
        store.setFireIntervalMs(sender.tag)
        refreshSpeedButtons()
    }

    @objc private func handleSubmitModeTap() {
        let next = store.cycleSubmitMode()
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
    }

    @objc private func handleManualEnterTap() {
        dispatchSubmit(mode: store.getSubmitMode())
    }

    private func startAutoFire() {
        reloadFromStore()
        guard !queue.isEmpty else {
            statusMessage = "Chưa có mã sản phẩm — bấm ↻ Đồng bộ"
            refreshUI()
            return
        }
        if cursorIndex >= queue.count {
            cursorIndex = 0
            store.setCursor(0)
        }
        isAutoFiring = true
        statusMessage = "Đang tự bắn chuẩn 100% + Enter..."
        refreshUI()
        fireNextEntry(fromAutoLoop: true)
    }

    private func stopAutoFire() {
        isAutoFiring = false
        autoFireTimer?.invalidate()
        autoFireTimer = nil
    }

    private func fireNextEntry(fromAutoLoop: Bool) {
        guard !queue.isEmpty else {
            stopAutoFire()
            refreshUI()
            return
        }
        if cursorIndex >= queue.count {
            stopAutoFire()
            statusMessage = "✓ Đã bắn xong toàn bộ \\(queue.count)/\\(queue.count) mã!"
            refreshUI()
            return
        }

        let entry = queue[cursorIndex]
        textDocumentProxy.insertText(entry.code)

        let mode = store.getSubmitMode()
        if mode != .none {
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.04) { [weak self] in
                self?.dispatchSubmit(mode: mode)
            }
        }

        cursorIndex += 1
        store.setCursor(cursorIndex)

        if cursorIndex >= queue.count {
            stopAutoFire()
            statusMessage = "✓ Đã bắn xong toàn bộ \\(queue.count)/\\(queue.count) mã!"
            refreshUI()
            return
        }

        statusMessage = "Đã bắn: \\(entry.code) (\\(cursorIndex)/\\(queue.count))"
        refreshUI()

        if fromAutoLoop && isAutoFiring {
            let intervalSec = Double(store.getFireIntervalMs()) / 1000.0
            autoFireTimer?.invalidate()
            autoFireTimer = Timer.scheduledTimer(withTimeInterval: intervalSec, repeats: false) { [weak self] _ in
                guard let self = self, self.isAutoFiring else { return }
                self.fireNextEntry(fromAutoLoop: true)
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

        counterLabel.text = "\\(clamped)/\\(total)"
        if isAutoFiring {
            statusDot.backgroundColor = hexColor("#10B981")
        } else if isPausedMid {
            statusDot.backgroundColor = hexColor("#F59E0B")
        } else {
            statusDot.backgroundColor = hexColor("#64748B")
        }

        if total == 0 {
            codePreviewLabel.text = "Chưa có danh sách mã sản phẩm"
            codePreviewLabel.textColor = hexColor("#94A3B8")
            namePreviewLabel.text = statusMessage.isEmpty
                ? "Mở app QRBatch đồng bộ rồi bấm ↻ Đồng bộ"
                : statusMessage
        } else if clamped >= total {
            codePreviewLabel.text = "✓ Hoàn tất \\(total)/\\(total) mã"
            codePreviewLabel.textColor = hexColor("#6EE7B7")
            namePreviewLabel.text = statusMessage.isEmpty
                ? "Bấm ▶ Tự bắn để chạy lại từ đầu hoặc ↺ 0"
                : statusMessage
        } else {
            let nextEntry = queue[clamped]
            let seqSuffix = nextEntry.totalForProduct > 1 ? " (\\(nextEntry.seq)/\\(nextEntry.totalForProduct))" : ""
            codePreviewLabel.text = "\\(nextEntry.code)\\(seqSuffix)"
            codePreviewLabel.textColor = hexColor("#6EE7B7")
            let fallbackSub = nextEntry.name.isEmpty
                ? "Sẵn sàng bắn mã #\\(clamped + 1)/\\(total)"
                : nextEntry.name
            namePreviewLabel.text = statusMessage.isEmpty ? fallbackSub : statusMessage
        }

        if isAutoFiring {
            playPauseButton.setTitle("❚❚ Dừng", for: .normal)
            playPauseButton.backgroundColor = hexColor("#D97706")
        } else if isPausedMid {
            playPauseButton.setTitle("▶ Tiếp", for: .normal)
            playPauseButton.backgroundColor = hexColor("#2563EB")
        } else {
            playPauseButton.setTitle("▶ Tự bắn", for: .normal)
            playPauseButton.backgroundColor = hexColor("#2563EB")
        }

        submitModeButton.setTitle(store.getSubmitMode().shortLabel, for: .normal)
        refreshSpeedButtons()
    }

    private func refreshSpeedButtons() {
        let activeMs = store.getFireIntervalMs()
        for (ms, btn) in speedButtons {
            let selected = (ms == activeMs)
            btn.backgroundColor = hexColor(selected ? "#2563EB" : "#1E293B")
            btn.layer.borderColor = hexColor(selected ? "#60A5FA" : "#334155").cgColor
            btn.setTitleColor(hexColor(selected ? "#FFFFFF" : "#CBD5E1"), for: .normal)
        }
    }

    private func makeSmallChip(title: String, bg: String, fg: String, action: Selector) -> UIButton {
        let btn = UIButton(type: .system)
        btn.setTitle(title, for: .normal)
        btn.titleLabel?.font = UIFont.systemFont(ofSize: 11.5, weight: .bold)
        btn.setTitleColor(hexColor(fg), for: .normal)
        btn.backgroundColor = hexColor(bg)
        btn.layer.cornerRadius = 8
        btn.layer.borderWidth = 1
        btn.layer.borderColor = hexColor("#334155").cgColor
        btn.contentEdgeInsets = UIEdgeInsets(top: 5, left: 8, bottom: 5, right: 8)
        btn.addTarget(self, action: action, for: .touchUpInside)
        return btn
    }

    private func makeActionButton(title: String, bg: String, fg: String, border: String?, action: Selector) -> UIButton {
        let btn = UIButton(type: .system)
        btn.setTitle(title, for: .normal)
        btn.titleLabel?.font = UIFont.systemFont(ofSize: 13.5, weight: .bold)
        btn.setTitleColor(hexColor(fg), for: .normal)
        btn.backgroundColor = hexColor(bg)
        btn.layer.cornerRadius = 11
        if let border = border {
            btn.layer.borderWidth = 1
            btn.layer.borderColor = hexColor(border).cgColor
        }
        btn.heightAnchor.constraint(equalToConstant: 46).isActive = true
        btn.addTarget(self, action: action, for: .touchUpInside)
        return btn
    }

    private func makeIconButton(title: String, bg: String, fg: String, border: String?, action: Selector) -> UIButton {
        let btn = UIButton(type: .system)
        btn.setTitle(title, for: .normal)
        btn.titleLabel?.font = UIFont.systemFont(ofSize: 14, weight: .bold)
        btn.setTitleColor(hexColor(fg), for: .normal)
        btn.backgroundColor = hexColor(bg)
        btn.layer.cornerRadius = 8
        if let border = border {
            btn.layer.borderWidth = 1
            btn.layer.borderColor = hexColor(border).cgColor
        }
        btn.widthAnchor.constraint(equalToConstant: 36).isActive = true
        btn.heightAnchor.constraint(equalToConstant: 34).isActive = true
        btn.addTarget(self, action: action, for: .touchUpInside)
        return btn
    }

    private func hexColor(_ hex: String) -> UIColor {
        let clean = hex.trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var rgb: UInt64 = 0
        Scanner(string: clean).scanHexInt64(&rgb)
        let r = CGFloat((rgb & 0xFF0000) >> 16) / 255.0
        let g = CGFloat((rgb & 0x00FF00) >> 8) / 255.0
        let b = CGFloat(rgb & 0x0000FF) / 255.0
        return UIColor(red: r, green: g, blue: b, alpha: 1.0)
    }
}
`;

  const qrBatchAppSwift = `import AVFoundation
import SwiftUI
import UIKit

@main
struct QRBatchKeyboardApp: App {
    var body: some Scene {
        WindowGroup {
            ContentView()
        }
    }
}

struct ContentView: View {
    private let store = BarcodeSharedStore.shared

    @State private var channelInput: String = BarcodeSharedStore.shared.getChannelId()
    @State private var productCount: Int = BarcodeSharedStore.shared.getProductCount()
    @State private var queueCount: Int = BarcodeSharedStore.shared.loadExpandedQueue().count
    @State private var lastSyncLabel: String = BarcodeSharedStore.shared.getLastSyncLabel()
    @State private var statusText: String = "Sẵn sàng đồng bộ danh sách từ QRBatch Web"
    @State private var isSyncing: Bool = false
    @State private var showScanner: Bool = false
    @State private var copiedNotice: Bool = false

    @State private var testInput: String = ""
    @State private var testLogs: [String] = []

    var body: some View {
        NavigationView {
            ScrollView {
                VStack(alignment: .leading, spacing: 16) {
                    // Header Summary Card
                    VStack(alignment: .leading, spacing: 10) {
                        HStack {
                            VStack(alignment: .leading, spacing: 3) {
                                Text("QRBatch Máy bắn mã vạch")
                                    .font(.headline)
                                Text("Phiên bản v${APK_TEMPLATE_VERSION_NAME} · Bàn phím iOS")
                                    .font(.caption)
                                    .foregroundColor(.secondary)
                            }
                            Spacer()
                            Text(queueCount > 0 ? "\\(queueCount) lượt" : "0 lượt")
                                .font(.system(.caption, design: .monospaced).bold())
                                .padding(.horizontal, 10)
                                .padding(.vertical, 5)
                                .background(Color.blue.opacity(0.14))
                                .foregroundColor(.blue)
                                .cornerRadius(8)
                        }

                        Divider()

                        HStack {
                            Label("\\(productCount) sản phẩm", systemImage: "barcode.viewfinder")
                                .font(.subheadline.weight(.semibold))
                            Spacer()
                            Text("Đồng bộ: \\(lastSyncLabel)")
                                .font(.caption.monospacedDigit())
                                .foregroundColor(.secondary)
                        }

                        Text(statusText)
                            .font(.caption)
                            .foregroundColor(.secondary)
                    }
                    .padding(16)
                    .background(Color(UIColor.secondarySystemBackground))
                    .cornerRadius(14)

                    // Firebase Channel Connection Card
                    VStack(alignment: .leading, spacing: 10) {
                        Text("1. Kết nối kênh đồng bộ (Firebase)")
                            .font(.subheadline.bold())

                        HStack(spacing: 8) {
                            TextField("Nhập hoặc dán mã kênh qrb_...", text: $channelInput)
                                .font(.system(.footnote, design: .monospaced))
                                .textInputAutocapitalization(.never)
                                .autocorrectionDisabled(true)
                                .padding(10)
                                .background(Color(UIColor.systemBackground))
                                .cornerRadius(10)

                            Button {
                                showScanner = true
                            } label: {
                                Image(systemName: "qrcode.viewfinder")
                                    .font(.system(size: 18, weight: .semibold))
                                    .frame(width: 42, height: 42)
                                    .background(Color.blue)
                                    .foregroundColor(.white)
                                    .cornerRadius(10)
                            }
                        }

                        HStack(spacing: 8) {
                            Button {
                                syncNow()
                            } label: {
                                HStack {
                                    if isSyncing {
                                        ProgressView()
                                            .tint(.white)
                                    } else {
                                        Image(systemName: "arrow.triangle.2.circlepath")
                                    }
                                    Text(isSyncing ? "Đang đồng bộ..." : "Đồng bộ ngay")
                                        .fontWeight(.semibold)
                                }
                                .frame(maxWidth: .infinity)
                                .padding(.vertical, 11)
                                .background(Color.blue)
                                .foregroundColor(.white)
                                .cornerRadius(10)
                            }
                            .disabled(isSyncing)

                            Button {
                                let clean = store.extractChannelId(from: channelInput) ?? store.getChannelId()
                                if !clean.isEmpty {
                                    UIPasteboard.general.string = clean
                                    copiedNotice = true
                                    DispatchQueue.main.asyncAfter(deadline: .now() + 1.8) {
                                        copiedNotice = false
                                    }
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
                    }
                    .padding(16)
                    .background(Color(UIColor.secondarySystemBackground))
                    .cornerRadius(14)

                    // Keyboard Setup Guide Card
                    VStack(alignment: .leading, spacing: 10) {
                        Text("2. Bật bàn phím bắn mã trên iPhone")
                            .font(.subheadline.bold())

                        VStack(alignment: .leading, spacing: 6) {
                            Text("• Vào Cài đặt → Cài đặt chung → Bàn phím → Bàn phím → Thêm bàn phím mới → chọn QRBatch Scanner.")
                            Text("• Chạm vào QRBatch Máy bắn mã → bật \\"Cho phép truy cập đầy đủ\\" để bàn phím đồng bộ được từ Firebase.")
                            Text("• Mở app kiểm kê → chạm ô nhập mã → giữ phím 🌐 chọn QRBatch Máy bắn mã → bấm ▶ Tự bắn.")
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
                            Text("3. Ô kiểm thử bắn mã ngay tại đây")
                                .font(.subheadline.bold())
                            Spacer()
                            if !testLogs.isEmpty {
                                Button("Xóa") {
                                    testLogs.removeAll()
                                }
                                .font(.caption.bold())
                            }
                        }

                        TextField("Chạm vào đây, chuyển sang bàn phím QRBatch và bấm Tự bắn...", text: $testInput)
                            .font(.system(.footnote, design: .monospaced))
                            .submitLabel(.done)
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
                    if let ch = store.extractChannelId(from: scanned) {
                        channelInput = ch
                        store.saveChannelId(ch)
                        syncNow()
                    } else {
                        statusText = "Mã QR không chứa mã kênh qrb_ hợp lệ."
                    }
                }
            }
            .onAppear {
                refreshLocalStats()
                if !channelInput.isEmpty && queueCount == 0 {
                    syncNow()
                }
            }
        }
        .navigationViewStyle(.stack)
    }

    private func refreshLocalStats() {
        productCount = store.getProductCount()
        queueCount = store.loadExpandedQueue().count
        lastSyncLabel = store.getLastSyncLabel()
    }

    private func syncNow() {
        guard let extracted = store.extractChannelId(from: channelInput) else {
            statusText = "Vui lòng nhập hoặc quét đúng mã kênh qrb_..."
            return
        }
        channelInput = extracted
        store.saveChannelId(extracted)
        isSyncing = true
        statusText = "Đang tải danh sách mã từ Firebase..."

        FirebaseSyncClient.fetchLatest(channelId: extracted) { res in
            isSyncing = false
            refreshLocalStats()
            statusText = res.message
        }
    }
}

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

Ứng dụng iOS kèm **Bàn phím tùy chỉnh (Custom Keyboard Extension)** đồng bộ trực tiếp danh sách Mã sản phẩm + Số lượng từ QRBatch Web qua Firebase, sau đó tự điền từng mã + nhấn \`Enter\` chuẩn 100% giống máy bắn mã vạch.

## Cách cài file \`QRBatch-iOS-Keyboard.ipa\` lên iPhone
1. Tải file **\`QRBatch-iOS-Keyboard.ipa\`** từ mục **GitHub Releases** (hoặc tải trực tiếp ngay trên web QRBatch).
2. Cài lên iPhone bằng một trong các công cụ sau:
   - **Sideloadly** (Windows / macOS — miễn phí, cắm cáp USB vào iPhone, kéo file \`.ipa\` vào và bấm Start).
   - **AltStore / SideStore** (tự động gia hạn qua Wi-Fi).
   - **TrollStore / ESign / chứng chỉ doanh nghiệp** (không cần gia hạn 7 ngày).
   - Hoặc mở thư mục \`ios/\` trên **macOS + Xcode** (chạy \`xcodegen generate\`) để ký bằng Apple Developer / TestFlight.

## Cách bật bàn phím trên iPhone
1. Mở app **QRBatch Scanner** trên iPhone, quét mã QR hoặc dán mã kênh \`qrb_...\` từ web rồi bấm **Đồng bộ ngay**.
2. Vào **Cài đặt → Cài đặt chung → Bàn phím → Bàn phím → Thêm bàn phím mới → QRBatch Scanner**.
3. Chạm vào **QRBatch Máy bắn mã** → bật **Cho phép truy cập đầy đủ (Allow Full Access)** để bàn phím đồng bộ trực tiếp được từ Firebase.
4. Vào ô nhập mã trên app kiểm kê → giữ phím **🌐** chọn **QRBatch Máy bắn mã** → bấm **▶ Tự bắn** (hoặc **+1 Mã ↵**).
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

export async function downloadIosProjectZip(syncChannelId = ''): Promise<void> {
  const zip = new JSZip();
  const files = getIosProjectFiles(syncChannelId);
  for (const file of files) {
    zip.file(file.path, file.content);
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
