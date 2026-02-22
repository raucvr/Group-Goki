import Foundation
import Testing
@testable import GroupGoki

@Suite(.serialized)
struct GroupGokiConfigFileTests {
    @Test
    func configPathRespectsEnvOverride() async {
        let override = FileManager().temporaryDirectory
            .appendingPathComponent("groupgoki-config-\(UUID().uuidString)")
            .appendingPathComponent("groupgoki.json")
            .path

        await TestIsolation.withEnvValues(["GROUPGOKI_CONFIG_PATH": override]) {
            #expect(GroupGokiConfigFile.url().path == override)
        }
    }

    @MainActor
    @Test
    func remoteGatewayPortParsesAndMatchesHost() async {
        let override = FileManager().temporaryDirectory
            .appendingPathComponent("groupgoki-config-\(UUID().uuidString)")
            .appendingPathComponent("groupgoki.json")
            .path

        await TestIsolation.withEnvValues(["GROUPGOKI_CONFIG_PATH": override]) {
            GroupGokiConfigFile.saveDict([
                "gateway": [
                    "remote": [
                        "url": "ws://gateway.ts.net:19999",
                    ],
                ],
            ])
            #expect(GroupGokiConfigFile.remoteGatewayPort() == 19999)
            #expect(GroupGokiConfigFile.remoteGatewayPort(matchingHost: "gateway.ts.net") == 19999)
            #expect(GroupGokiConfigFile.remoteGatewayPort(matchingHost: "gateway") == 19999)
            #expect(GroupGokiConfigFile.remoteGatewayPort(matchingHost: "other.ts.net") == nil)
        }
    }

    @MainActor
    @Test
    func setRemoteGatewayUrlPreservesScheme() async {
        let override = FileManager().temporaryDirectory
            .appendingPathComponent("groupgoki-config-\(UUID().uuidString)")
            .appendingPathComponent("groupgoki.json")
            .path

        await TestIsolation.withEnvValues(["GROUPGOKI_CONFIG_PATH": override]) {
            GroupGokiConfigFile.saveDict([
                "gateway": [
                    "remote": [
                        "url": "wss://old-host:111",
                    ],
                ],
            ])
            GroupGokiConfigFile.setRemoteGatewayUrl(host: "new-host", port: 2222)
            let root = GroupGokiConfigFile.loadDict()
            let url = ((root["gateway"] as? [String: Any])?["remote"] as? [String: Any])?["url"] as? String
            #expect(url == "wss://new-host:2222")
        }
    }

    @MainActor
    @Test
    func clearRemoteGatewayUrlRemovesOnlyUrlField() async {
        let override = FileManager().temporaryDirectory
            .appendingPathComponent("groupgoki-config-\(UUID().uuidString)")
            .appendingPathComponent("groupgoki.json")
            .path

        await TestIsolation.withEnvValues(["GROUPGOKI_CONFIG_PATH": override]) {
            GroupGokiConfigFile.saveDict([
                "gateway": [
                    "remote": [
                        "url": "wss://old-host:111",
                        "token": "tok",
                    ],
                ],
            ])
            GroupGokiConfigFile.clearRemoteGatewayUrl()
            let root = GroupGokiConfigFile.loadDict()
            let remote = ((root["gateway"] as? [String: Any])?["remote"] as? [String: Any]) ?? [:]
            #expect((remote["url"] as? String) == nil)
            #expect((remote["token"] as? String) == "tok")
        }
    }

    @Test
    func stateDirOverrideSetsConfigPath() async {
        let dir = FileManager().temporaryDirectory
            .appendingPathComponent("groupgoki-state-\(UUID().uuidString)", isDirectory: true)
            .path

        await TestIsolation.withEnvValues([
            "GROUPGOKI_CONFIG_PATH": nil,
            "GROUPGOKI_STATE_DIR": dir,
        ]) {
            #expect(GroupGokiConfigFile.stateDirURL().path == dir)
            #expect(GroupGokiConfigFile.url().path == "\(dir)/groupgoki.json")
        }
    }

    @MainActor
    @Test
    func saveDictAppendsConfigAuditLog() async throws {
        let stateDir = FileManager().temporaryDirectory
            .appendingPathComponent("groupgoki-state-\(UUID().uuidString)", isDirectory: true)
        let configPath = stateDir.appendingPathComponent("groupgoki.json")
        let auditPath = stateDir.appendingPathComponent("logs/config-audit.jsonl")

        defer { try? FileManager().removeItem(at: stateDir) }

        try await TestIsolation.withEnvValues([
            "GROUPGOKI_STATE_DIR": stateDir.path,
            "GROUPGOKI_CONFIG_PATH": configPath.path,
        ]) {
            GroupGokiConfigFile.saveDict([
                "gateway": ["mode": "local"],
            ])

            let configData = try Data(contentsOf: configPath)
            let configRoot = try JSONSerialization.jsonObject(with: configData) as? [String: Any]
            #expect((configRoot?["meta"] as? [String: Any]) != nil)

            let rawAudit = try String(contentsOf: auditPath, encoding: .utf8)
            let lines = rawAudit
                .split(whereSeparator: \.isNewline)
                .map(String.init)
            #expect(!lines.isEmpty)
            guard let last = lines.last else {
                Issue.record("Missing config audit line")
                return
            }
            let auditRoot = try JSONSerialization.jsonObject(with: Data(last.utf8)) as? [String: Any]
            #expect(auditRoot?["source"] as? String == "macos-groupgoki-config-file")
            #expect(auditRoot?["event"] as? String == "config.write")
            #expect(auditRoot?["result"] as? String == "success")
            #expect(auditRoot?["configPath"] as? String == configPath.path)
        }
    }
}
