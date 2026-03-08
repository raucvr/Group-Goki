// swift-tools-version: 6.2
// Package manifest for the GroupGoki macOS companion (menu bar app + IPC library).

import PackageDescription

let package = Package(
    name: "GroupGoki",
    platforms: [
        .macOS(.v15),
    ],
    products: [
        .library(name: "GroupGokiIPC", targets: ["GroupGokiIPC"]),
        .library(name: "GroupGokiDiscovery", targets: ["GroupGokiDiscovery"]),
        .executable(name: "GroupGoki", targets: ["GroupGoki"]),
        .executable(name: "groupgoki-mac", targets: ["GroupGokiMacCLI"]),
    ],
    dependencies: [
        .package(url: "https://github.com/orchetect/MenuBarExtraAccess", exact: "1.3.0"),
        .package(url: "https://github.com/swiftlang/swift-subprocess.git", from: "0.1.0"),
        .package(url: "https://github.com/apple/swift-log.git", from: "1.8.0"),
        .package(url: "https://github.com/sparkle-project/Sparkle", from: "2.8.1"),
        .package(url: "https://github.com/steipete/Peekaboo.git", branch: "main"),
        .package(path: "../shared/GroupGokiKit"),
        .package(path: "../../Swabble"),
    ],
    targets: [
        .target(
            name: "GroupGokiIPC",
            dependencies: [],
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .target(
            name: "GroupGokiDiscovery",
            dependencies: [
                .product(name: "GroupGokiKit", package: "GroupGokiKit"),
            ],
            path: "Sources/GroupGokiDiscovery",
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .executableTarget(
            name: "GroupGoki",
            dependencies: [
                "GroupGokiIPC",
                "GroupGokiDiscovery",
                .product(name: "GroupGokiKit", package: "GroupGokiKit"),
                .product(name: "GroupGokiChatUI", package: "GroupGokiKit"),
                .product(name: "GroupGokiProtocol", package: "GroupGokiKit"),
                .product(name: "SwabbleKit", package: "swabble"),
                .product(name: "MenuBarExtraAccess", package: "MenuBarExtraAccess"),
                .product(name: "Subprocess", package: "swift-subprocess"),
                .product(name: "Logging", package: "swift-log"),
                .product(name: "Sparkle", package: "Sparkle"),
                .product(name: "PeekabooBridge", package: "Peekaboo"),
                .product(name: "PeekabooAutomationKit", package: "Peekaboo"),
            ],
            exclude: [
                "Resources/Info.plist",
            ],
            resources: [
                .copy("Resources/GroupGoki.icns"),
                .copy("Resources/DeviceModels"),
            ],
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .executableTarget(
            name: "GroupGokiMacCLI",
            dependencies: [
                "GroupGokiDiscovery",
                .product(name: "GroupGokiKit", package: "GroupGokiKit"),
                .product(name: "GroupGokiProtocol", package: "GroupGokiKit"),
            ],
            path: "Sources/GroupGokiMacCLI",
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .testTarget(
            name: "GroupGokiIPCTests",
            dependencies: [
                "GroupGokiIPC",
                "GroupGoki",
                "GroupGokiDiscovery",
                .product(name: "GroupGokiProtocol", package: "GroupGokiKit"),
                .product(name: "SwabbleKit", package: "swabble"),
            ],
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
                .enableExperimentalFeature("SwiftTesting"),
            ]),
    ])
