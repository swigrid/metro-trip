import SwiftUI
import Capacitor

public struct CapacitorView: UIViewControllerRepresentable {
    public func makeUIViewController(context: Context) -> CAPBridgeViewController {
        MetroViewController()
    }

    public func updateUIViewController(_ vc: CAPBridgeViewController, context: Context) {}
}

/// The game's web view: the whole screen, dark before the first frame, and the app's own plugins.
final class MetroViewController: CAPBridgeViewController {
    override func capacitorDidLoad() {
        bridge?.registerPluginInstance(MetroStorePlugin())
    }

    override func viewDidLoad() {
        super.viewDidLoad()
        // The game draws everything itself: no page that scrolls, bounces or zooms.
        webView?.scrollView.isScrollEnabled = false
        webView?.scrollView.bounces = false
        webView?.scrollView.pinchGestureRecognizer?.isEnabled = false
        webView?.isOpaque = false
    }
}

/// The child's progress kept natively, next to the web view's own copy (see src/native/saveMirror.ts):
/// in UserDefaults (with the app, in the device's backups) and in the iCloud Key-Value Store
/// (the same progress on every device of the family). The web side puts the copies together.
@objc(MetroStorePlugin)
final class MetroStorePlugin: CAPPlugin, CAPBridgedPlugin {
    let identifier = "MetroStorePlugin"
    let jsName = "MetroStore"
    let pluginMethods: [CAPPluginMethod] = [
        CAPPluginMethod(name: "read", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "write", returnType: CAPPluginReturnPromise),
        CAPPluginMethod(name: "takeImport", returnType: CAPPluginReturnPromise),
    ]

    private static let key = "metro-na-vylete:v1"
    private let cloud = NSUbiquitousKeyValueStore.default
    /// A save handed over by the web game (metrotrip://import?save=...), until the game takes it.
    private var pendingImport: String?

    @objc override func load() {
        // Fetch what iCloud already has for this app as soon as the plugin loads.
        cloud.synchronize()
        // The web game hands its progress over by opening the app with it (see parentMenu.ts).
        if let url = SceneDelegateProxy.shared.lastURL ?? ApplicationDelegateProxy.shared.lastURL {
            receive(url)
        }
        NotificationCenter.default.addObserver(
            forName: .capacitorOpenURL, object: nil, queue: .main
        ) { [weak self] note in
            guard let info = note.object as? [String: Any], let url = info["url"] as? URL else { return }
            self?.receive(url)
        }
    }

    private func receive(_ url: URL) {
        CAPLog.print("⚡️  MetroStore: opened with \(url.scheme ?? "")://\(url.host ?? "")")
        guard url.scheme == "metrotrip", url.host == "import",
            let save = URLComponents(url: url, resolvingAgainstBaseURL: false)?
                .queryItems?.first(where: { $0.name == "save" })?.value,
            !save.isEmpty, save.utf8.count < 256 * 1024
        else { return }
        pendingImport = save
        notifyListeners("import", data: ["value": save])
    }

    @objc func takeImport(_ call: CAPPluginCall) {
        let value = pendingImport
        pendingImport = nil
        call.resolve(["value": value as Any])
    }

    @objc func read(_ call: CAPPluginCall) {
        cloud.synchronize()
        call.resolve([
            "local": UserDefaults.standard.string(forKey: Self.key) as Any,
            "cloud": cloud.string(forKey: Self.key) as Any,
        ])
    }

    @objc func write(_ call: CAPPluginCall) {
        guard let value = call.getString("value"), !value.isEmpty else {
            call.reject("nothing to save")
            return
        }
        UserDefaults.standard.set(value, forKey: Self.key)
        // The iCloud store holds up to 1 MB; the save is a few kilobytes.
        if value.utf8.count < 512 * 1024 {
            cloud.set(value, forKey: Self.key)
            cloud.synchronize()
        }
        call.resolve()
    }
}
