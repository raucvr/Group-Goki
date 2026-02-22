// swift-tools-version: 6.2

import PackageDescription

let package = Package(
    name: "GroupGokiKit",
    platforms: [
        .iOS(.v18),
        .macOS(.v15),
    ],
    products: [
        .library(name: "GroupGokiProtocol", targets: ["GroupGokiProtocol"]),
        .library(name: "GroupGokiKit", targets: ["GroupGokiKit"]),
        .library(name: "GroupGokiChatUI", targets: ["GroupGokiChatUI"]),
    ],
    dependencies: [
        .package(url: "https://github.com/steipete/ElevenLabsKit", exact: "0.1.0"),
        .package(url: "https://github.com/gonzalezreal/textual", exact: "0.3.1"),
    ],
    targets: [
        .target(
            name: "GroupGokiProtocol",
            path: "Sources/GroupGokiProtocol",
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .target(
            name: "GroupGokiKit",
            dependencies: [
                "GroupGokiProtocol",
                .product(name: "ElevenLabsKit", package: "ElevenLabsKit"),
            ],
            path: "Sources/GroupGokiKit",
            resources: [
                .process("Resources"),
            ],
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .target(
            name: "GroupGokiChatUI",
            dependencies: [
                "GroupGokiKit",
                .product(
                    name: "Textual",
                    package: "textual",
                    condition: .when(platforms: [.macOS, .iOS])),
            ],
            path: "Sources/GroupGokiChatUI",
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
            ]),
        .testTarget(
            name: "GroupGokiKitTests",
            dependencies: ["GroupGokiKit", "GroupGokiChatUI"],
            path: "Tests/GroupGokiKitTests",
            swiftSettings: [
                .enableUpcomingFeature("StrictConcurrency"),
                .enableExperimentalFeature("SwiftTesting"),
            ]),
    ])
