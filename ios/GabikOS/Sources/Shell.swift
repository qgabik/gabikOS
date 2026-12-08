import SwiftUI
import UIKit

/// How the app is painted around the web view, as the page last reported it.
///
/// GabikOS has six themes, two of them light, and an "auto" setting that
/// follows the phone. The status bar sits on top of whichever one is showing,
/// so pinning it to white text — the obvious thing for a dark app — leaves the
/// clock and the battery invisible on Daylight and Paper. The page already
/// works out its own ground colour and mode for its `theme-color` meta tag; it
/// now says so through the bridge, and this is what it said.
final class Shell: ObservableObject {
    static let shared = Shell()

    /// nil until the page has spoken, which means "follow the phone" — the
    /// same thing the launch screen does, so there is nothing to correct in
    /// the common case and no flash of the wrong colour on the way in.
    @Published var dark: Bool?
    @Published var background = Shell.systemGround

    private init() {}

    /// `mode` is "light" or "dark"; `color` is the page's own `#rrggbb`.
    func apply(mode: String?, color: String?) {
        if let mode { dark = mode != "light" }
        if let color, let parsed = Shell.color(fromHex: color) { background = parsed }
        NSLog("GabikOS-theme: %@ %@", mode ?? "?", color ?? "?")
    }

    /// Midnight's ground, or Daylight's, whichever the phone is set to.
    static let systemGround = UIColor { traits in
        traits.userInterfaceStyle == .light
            ? UIColor(red: 0.969, green: 0.973, blue: 0.988, alpha: 1)
            : UIColor(red: 0.071, green: 0.078, blue: 0.110, alpha: 1)
    }

    /// `#rgb` and `#rrggbb`, the two forms a stylesheet writes.
    static func color(fromHex hex: String) -> UIColor? {
        var s = hex.trimmingCharacters(in: .whitespacesAndNewlines)
        if s.hasPrefix("#") { s.removeFirst() }
        if s.count == 3 { s = s.map { "\($0)\($0)" }.joined() }
        guard s.count == 6, let n = UInt32(s, radix: 16) else { return nil }
        return UIColor(red: CGFloat((n >> 16) & 0xff) / 255,
                       green: CGFloat((n >> 8) & 0xff) / 255,
                       blue: CGFloat(n & 0xff) / 255,
                       alpha: 1)
    }
}
