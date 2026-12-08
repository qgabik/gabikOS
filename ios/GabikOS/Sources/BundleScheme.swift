import Foundation
import WebKit
import UniformTypeIdentifiers

/// Serves the bundled copy of the web app under `gabikos://app/…`.
///
/// Loading it from `file://` instead would be simpler and would cost you your
/// data: WebKit gives file URLs an opaque origin, so localStorage is not
/// reliably persisted between launches, and localStorage is where everything
/// in this app lives. A custom scheme gets a real, stable origin, so the
/// tasks you wrote yesterday are still there tomorrow.
final class BundleScheme: NSObject, WKURLSchemeHandler {
    static let scheme = "gabikos"
    static let host = "app"
    static var start: URL { URL(string: "\(scheme)://\(host)/index.html")! }

    /// The folder reference inside the app bundle that holds the web app.
    private let root: URL? = Bundle.main.url(forResource: "Web", withExtension: nil)

    func webView(_ webView: WKWebView, start task: WKURLSchemeTask) {
        guard let root else { return fail(task, 500, "the app bundle has no Web folder") }

        var path = task.request.url?.path ?? "/"
        if path.isEmpty || path == "/" { path = "/index.html" }

        // Resolve inside the bundle and refuse anything that climbs out of it.
        let file = URL(fileURLWithPath: String(path.dropFirst()), relativeTo: root).standardizedFileURL
        guard file.path.hasPrefix(root.standardizedFileURL.path) else {
            return fail(task, 403, "outside the bundle")
        }
        guard let data = try? Data(contentsOf: file) else {
            return fail(task, 404, "no such file: \(path)")
        }

        let response = HTTPURLResponse(
            url: task.request.url!,
            statusCode: 200,
            httpVersion: "HTTP/1.1",
            headerFields: [
                "Content-Type": Self.mime(for: file.pathExtension),
                "Content-Length": String(data.count),
                "Cache-Control": "no-cache",
                // Everything is local; nothing may be fetched from anywhere else.
                "Access-Control-Allow-Origin": "*",
            ]
        )!
        task.didReceive(response)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ webView: WKWebView, stop task: WKURLSchemeTask) {}

    private func fail(_ task: WKURLSchemeTask, _ code: Int, _ why: String) {
        task.didFailWithError(NSError(domain: "GabikOS", code: code,
                                      userInfo: [NSLocalizedDescriptionKey: why]))
    }

    /// WebKit will not run a script it thinks is plain text, so the few types
    /// this app actually ships are spelled out rather than guessed.
    static func mime(for ext: String) -> String {
        switch ext.lowercased() {
        case "html", "htm":   return "text/html; charset=utf-8"
        case "js", "mjs":     return "text/javascript; charset=utf-8"
        case "css":           return "text/css; charset=utf-8"
        case "json":          return "application/json; charset=utf-8"
        case "webmanifest":   return "application/manifest+json; charset=utf-8"
        case "svg":           return "image/svg+xml"
        case "png":           return "image/png"
        case "jpg", "jpeg":   return "image/jpeg"
        case "woff2":         return "font/woff2"
        case "woff":          return "font/woff"
        case "ico":           return "image/x-icon"
        case "txt":           return "text/plain; charset=utf-8"
        default:
            if let t = UTType(filenameExtension: ext)?.preferredMIMEType { return t }
            return "application/octet-stream"
        }
    }
}
