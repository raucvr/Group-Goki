import Foundation

public enum GroupGokiCameraCommand: String, Codable, Sendable {
    case list = "camera.list"
    case snap = "camera.snap"
    case clip = "camera.clip"
}

public enum GroupGokiCameraFacing: String, Codable, Sendable {
    case back
    case front
}

public enum GroupGokiCameraImageFormat: String, Codable, Sendable {
    case jpg
    case jpeg
}

public enum GroupGokiCameraVideoFormat: String, Codable, Sendable {
    case mp4
}

public struct GroupGokiCameraSnapParams: Codable, Sendable, Equatable {
    public var facing: GroupGokiCameraFacing?
    public var maxWidth: Int?
    public var quality: Double?
    public var format: GroupGokiCameraImageFormat?
    public var deviceId: String?
    public var delayMs: Int?

    public init(
        facing: GroupGokiCameraFacing? = nil,
        maxWidth: Int? = nil,
        quality: Double? = nil,
        format: GroupGokiCameraImageFormat? = nil,
        deviceId: String? = nil,
        delayMs: Int? = nil)
    {
        self.facing = facing
        self.maxWidth = maxWidth
        self.quality = quality
        self.format = format
        self.deviceId = deviceId
        self.delayMs = delayMs
    }
}

public struct GroupGokiCameraClipParams: Codable, Sendable, Equatable {
    public var facing: GroupGokiCameraFacing?
    public var durationMs: Int?
    public var includeAudio: Bool?
    public var format: GroupGokiCameraVideoFormat?
    public var deviceId: String?

    public init(
        facing: GroupGokiCameraFacing? = nil,
        durationMs: Int? = nil,
        includeAudio: Bool? = nil,
        format: GroupGokiCameraVideoFormat? = nil,
        deviceId: String? = nil)
    {
        self.facing = facing
        self.durationMs = durationMs
        self.includeAudio = includeAudio
        self.format = format
        self.deviceId = deviceId
    }
}
