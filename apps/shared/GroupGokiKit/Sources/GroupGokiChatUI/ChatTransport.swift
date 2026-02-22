import Foundation

public enum GroupGokiChatTransportEvent: Sendable {
    case health(ok: Bool)
    case tick
    case chat(GroupGokiChatEventPayload)
    case agent(GroupGokiAgentEventPayload)
    case seqGap
}

public protocol GroupGokiChatTransport: Sendable {
    func requestHistory(sessionKey: String) async throws -> GroupGokiChatHistoryPayload
    func sendMessage(
        sessionKey: String,
        message: String,
        thinking: String,
        idempotencyKey: String,
        attachments: [GroupGokiChatAttachmentPayload]) async throws -> GroupGokiChatSendResponse

    func abortRun(sessionKey: String, runId: String) async throws
    func listSessions(limit: Int?) async throws -> GroupGokiChatSessionsListResponse

    func requestHealth(timeoutMs: Int) async throws -> Bool
    func events() -> AsyncStream<GroupGokiChatTransportEvent>

    func setActiveSessionKey(_ sessionKey: String) async throws
}

extension GroupGokiChatTransport {
    public func setActiveSessionKey(_: String) async throws {}

    public func abortRun(sessionKey _: String, runId _: String) async throws {
        throw NSError(
            domain: "GroupGokiChatTransport",
            code: 0,
            userInfo: [NSLocalizedDescriptionKey: "chat.abort not supported by this transport"])
    }

    public func listSessions(limit _: Int?) async throws -> GroupGokiChatSessionsListResponse {
        throw NSError(
            domain: "GroupGokiChatTransport",
            code: 0,
            userInfo: [NSLocalizedDescriptionKey: "sessions.list not supported by this transport"])
    }
}
