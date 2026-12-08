import SwiftUI

@main
struct GabikOSApp: App {
    @StateObject private var shell = Shell.shared

    var body: some Scene {
        WindowGroup {
            WebHost()
                // The web app already keeps itself clear of the notch and the
                // home indicator with env(safe-area-inset-*), which only works
                // if it is given the whole screen to do it in.
                .ignoresSafeArea()
                // Both follow whichever of the six themes is showing, so the
                // status bar stays readable on the light ones and the window
                // behind the web view never flashes the wrong colour.
                .background(Color(uiColor: shell.background))
                // nil while the page has not reported yet: follow the phone.
                .preferredColorScheme(shell.dark.map { $0 ? ColorScheme.dark : ColorScheme.light })
        }
    }
}
