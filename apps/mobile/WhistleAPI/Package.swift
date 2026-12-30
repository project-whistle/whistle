// swift-tools-version: 5.9
import PackageDescription

let package = Package(
    name: "WhistleAPI",
    platforms: [.iOS(.v16), .macOS(.v13)],
    products: [.library(name: "WhistleAPI", targets: ["WhistleAPI"])],
    targets: [
        .target(name: "WhistleAPI"),
        .testTarget(name: "WhistleAPITests", dependencies: ["WhistleAPI"])
    ]
)
