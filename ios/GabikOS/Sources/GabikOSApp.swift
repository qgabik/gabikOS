import SwiftUI

@main
struct GabikOSApp: App {
    var body: some Scene {
        WindowGroup {
            WebHost()
                // The web app already keeps itself clear of the notch and the
                // home indicator with env(safe-area-inset-*), which only works
                // if it is given the whole screen to do it in.
                .ignoresSafeArea()
                .background(Color(red: 0.039, green: 0.043, blue: 0.059))
                .preferredColorScheme(.dark)
        }
    }
}
