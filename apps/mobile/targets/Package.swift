// swift-tools-version:5.9
// WatchCore as a Swift package so its logic can be unit-tested on the Mac with `swift test`
// (the same files are compiled into the watch app target by @bacons/apple-targets).
// Run: swift test --package-path apps/mobile/targets
import PackageDescription

let package = Package(
  name: "WatchCore",
  platforms: [.macOS(.v14), .watchOS(.v10), .iOS(.v17)],
  products: [.library(name: "WatchCore", targets: ["WatchCore"])],
  targets: [
    .target(name: "WatchCore", path: "watch/WatchCore"),
    .testTarget(name: "WatchCoreTests", dependencies: ["WatchCore"], path: "WatchCoreTests"),
  ]
)
