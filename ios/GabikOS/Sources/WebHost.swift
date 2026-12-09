import SwiftUI
import WebKit

/// The whole app: one web view over the bundled copy of GabikOS, with a
/// message handler behind it that answers questions a web page cannot —
/// chiefly "what does Health say".
struct WebHost: UIViewRepresentable {
    func makeCoordinator() -> Coordinator { Coordinator() }

    func makeUIView(context: Context) -> WKWebView {
        let config = WKWebViewConfiguration()
        config.setURLSchemeHandler(BundleScheme(), forURLScheme: BundleScheme.scheme)
        config.allowsInlineMediaPlayback = true
        config.websiteDataStore = .default()        // localStorage survives a restart

        // Tell the page it is running inside the app before any of its own
        // code runs, so Health can be wired up on the first render rather
        // than after a flash of the "connect your iPhone" card.
        if let url = Bundle.main.url(forResource: "bridge", withExtension: "js"),
           let src = try? String(contentsOf: url, encoding: .utf8) {
            config.userContentController.addUserScript(
                WKUserScript(source: src, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        }
        config.userContentController.addScriptMessageHandler(
            context.coordinator, contentWorld: .page, name: "gabikos")

        let web = WKWebView(frame: .zero, configuration: config)
        web.navigationDelegate = context.coordinator
        web.uiDelegate = context.coordinator
        web.allowsBackForwardNavigationGestures = false
        web.isOpaque = false
        // Whatever the launch screen just showed, so there is no flash between
        // the two. The page corrects it the moment it reports its theme.
        web.backgroundColor = Shell.shared.background
        web.scrollView.backgroundColor = web.backgroundColor
        // A web app pretending to be an app should not rubber-band at the top.
        web.scrollView.bounces = false
        web.scrollView.contentInsetAdjustmentBehavior = .never
        if #available(iOS 16.4, *) { web.isInspectable = true }

        web.load(URLRequest(url: BundleScheme.start))
        context.coordinator.web = web
        return web
    }

    func updateUIView(_ uiView: WKWebView, context: Context) {}

    final class Coordinator: NSObject, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandlerWithReply {
        weak var web: WKWebView?

        /// Says, in the system log, what the page actually put on screen.
        /// Nobody building this owns an iPhone, so the Simulator run in CI
        /// reads this line to decide whether the app works — a screenshot
        /// only proves that pixels changed.
        func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
            // didFinish means the document arrived, not that the app has
            // drawn: main.js is a module, so it runs after the document, and
            // boot() is asynchronous on top of that. Asking at this instant
            // always finds an empty screen. Wait for it to fill.
            reportOnceDrawn(webView, triesLeft: 40)
            if ProcessInfo.processInfo.arguments.contains("--storage-check") {
                Self.checkStorageSurvives(webView)
            }
        }

        private func reportOnceDrawn(_ webView: WKWebView, triesLeft: Int) {
            webView.evaluateJavaScript(
                "(document.querySelector('#view')?.innerText || '').replace(/\\s+/g,' ').slice(0,120)"
            ) { [weak self] result, _ in
                let text = (result as? String) ?? ""
                if !text.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty {
                    NSLog("GabikOS-render: %@", text)
                    Self.reportInsets(webView, triesLeft: 20)
                    return
                }
                guard triesLeft > 0 else {
                    NSLog("GabikOS-render: EMPTY (nothing drawn after waiting)")
                    // Whatever is on the page instead is the useful part —
                    // boot() puts its own failure there.
                    webView.evaluateJavaScript("document.body.innerText.slice(0, 300)") { body, _ in
                        NSLog("GabikOS-render-body: %@", (body as? String) ?? "nil")
                    }
                    return
                }
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                    self?.reportOnceDrawn(webView, triesLeft: triesLeft - 1)
                }
            }
        }

        /// The app hands the page the whole screen, notch included, on the
        /// understanding that the page keeps itself clear of it. That only
        /// works if the stylesheet knows it is running here: a web view
        /// reports display-mode: browser, so the rules a home-screen install
        /// would get are skipped. A zero here means the header is sitting
        /// under the clock.
        private static func reportInsets(_ webView: WKWebView, triesLeft: Int) {
            let js = """
            (() => {
              const bar = document.querySelector('.topbar');
              const tab = document.querySelector('.tabbar');
              return 'top=' + (bar ? getComputedStyle(bar).paddingTop : 'no topbar')
                   + ' bottom=' + (tab ? getComputedStyle(tab).paddingBottom : 'no tabbar');
            })()
            """
            webView.evaluateJavaScript(js) { result, _ in
                let text = (result as? String) ?? "unknown"
                // On a cold launch the web view can be drawn before the window
                // has handed it its safe area, so the first reading is 0 and
                // then jumps. Report where it settles, not the instant before.
                if triesLeft > 0, text.contains("top=0px") {
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) {
                        reportInsets(webView, triesLeft: triesLeft - 1)
                    }
                    return
                }
                NSLog("GabikOS-inset: %@", text)
            }
        }

        /// Everything this app owns lives in localStorage, and whether that
        /// survives a relaunch depends on the page having a real origin —
        /// which is the whole reason the bundle is served from a scheme
        /// rather than from file://. Too important to assume: the build runs
        /// the app twice with this flag and compares the two answers.
        private static func checkStorageSurvives(_ webView: WKWebView) {
            let js = """
            (() => {
              try {
                const k = 'gabikos:ci-storage';
                const was = localStorage.getItem(k);
                localStorage.setItem(k, 'written');
                return was === null ? 'FIRST-RUN' : 'SURVIVED:' + was;
              } catch (e) { return 'THREW:' + e.message; }
            })()
            """
            webView.evaluateJavaScript(js) { result, error in
                NSLog("GabikOS-storage: %@",
                      (result as? String) ?? "FAILED \(error?.localizedDescription ?? "")")
            }
        }

        func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
            NSLog("GabikOS-render: FAILED %@", error.localizedDescription)
        }

        func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
            NSLog("GabikOS-render: FAILED to start %@", error.localizedDescription)
        }

        /// A link to somewhere else belongs in Safari, not inside the app.
        func webView(_ webView: WKWebView,
                     decidePolicyFor action: WKNavigationAction,
                     decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
            guard let url = action.request.url else { return decisionHandler(.allow) }
            if url.scheme == BundleScheme.scheme { return decisionHandler(.allow) }
            if ["http", "https", "mailto", "tel", "shortcuts"].contains(url.scheme ?? "") {
                UIApplication.shared.open(url)
                return decisionHandler(.cancel)
            }
            decisionHandler(.allow)
        }

        func webView(_ webView: WKWebView,
                     createWebViewWith configuration: WKWebViewConfiguration,
                     for action: WKNavigationAction,
                     windowFeatures: WKWindowFeatures) -> WKWebView? {
            if let url = action.request.url { UIApplication.shared.open(url) }
            return nil
        }

        // MARK: - What the page can ask for

        func userContentController(_ controller: WKUserContentController,
                                   didReceive message: WKScriptMessage,
                                   replyHandler: @escaping (Any?, String?) -> Void) {
            // WKScriptMessage.webView is optional, so this one is too.
            let host = message.webView ?? self.web
            guard let body = message.body as? [String: Any],
                  let call = body["call"] as? String else {
                return replyHandler(nil, "a call needs a name")
            }
            let args = body["args"] as? [String: Any] ?? [:]

            Task { @MainActor in
                do {
                    switch call {
                    case "health.available":
                        replyHandler(["available": HealthBridge.shared.isAvailable], nil)

                    case "health.authorized":
                        replyHandler(["authorized": HealthBridge.shared.hasBeenAsked], nil)

                    case "health.request":
                        let granted = try await HealthBridge.shared.requestAccess()
                        replyHandler(["granted": granted], nil)

                    case "health.read":
                        let days = (args["days"] as? Int) ?? 7
                        let samples = try await HealthBridge.shared.read(days: max(1, min(days, 400)))
                        replyHandler(["samples": samples], nil)

                    case "theme":
                        // Which of the six themes is showing, so the status
                        // bar and the window behind the web view match it.
                        Shell.shared.apply(mode: args["mode"] as? String,
                                           color: args["color"] as? String)
                        if let c = Shell.color(fromHex: args["color"] as? String ?? "") {
                            host?.backgroundColor = c
                            host?.scrollView.backgroundColor = c
                        }
                        replyHandler(["ok": true], nil)

                    case "log":
                        // The page's own errors, so a blank screen can be
                        // explained from the system log.
                        NSLog("GabikOS-js: %@", (args["line"] as? String) ?? "")
                        replyHandler(["ok": true], nil)

                    case "haptic":
                        Haptics.tap(args["kind"] as? String ?? "light")
                        replyHandler(["ok": true], nil)

                    default:
                        replyHandler(nil, "no such call: \(call)")
                    }
                } catch {
                    replyHandler(nil, error.localizedDescription)
                }
            }
        }
    }
}

enum Haptics {
    @MainActor static func tap(_ kind: String) {
        switch kind {
        case "success": UINotificationFeedbackGenerator().notificationOccurred(.success)
        case "warning": UINotificationFeedbackGenerator().notificationOccurred(.warning)
        case "error":   UINotificationFeedbackGenerator().notificationOccurred(.error)
        case "heavy":   UIImpactFeedbackGenerator(style: .heavy).impactOccurred()
        default:        UIImpactFeedbackGenerator(style: .light).impactOccurred()
        }
    }
}
