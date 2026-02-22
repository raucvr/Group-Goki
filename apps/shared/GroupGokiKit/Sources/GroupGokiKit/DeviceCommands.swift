import Foundation

public enum GroupGokiDeviceCommand: String, Codable, Sendable {
    case status = "device.status"
    case info = "device.info"
}

public enum GroupGokiBatteryState: String, Codable, Sendable {
    case unknown
    case unplugged
    case charging
    case full
}

public enum GroupGokiThermalState: String, Codable, Sendable {
    case nominal
    case fair
    case serious
    case critical
}

public enum GroupGokiNetworkPathStatus: String, Codable, Sendable {
    case satisfied
    case unsatisfied
    case requiresConnection
}

public enum GroupGokiNetworkInterfaceType: String, Codable, Sendable {
    case wifi
    case cellular
    case wired
    case other
}

public struct GroupGokiBatteryStatusPayload: Codable, Sendable, Equatable {
    public var level: Double?
    public var state: GroupGokiBatteryState
    public var lowPowerModeEnabled: Bool

    public init(level: Double?, state: GroupGokiBatteryState, lowPowerModeEnabled: Bool) {
        self.level = level
        self.state = state
        self.lowPowerModeEnabled = lowPowerModeEnabled
    }
}

public struct GroupGokiThermalStatusPayload: Codable, Sendable, Equatable {
    public var state: GroupGokiThermalState

    public init(state: GroupGokiThermalState) {
        self.state = state
    }
}

public struct GroupGokiStorageStatusPayload: Codable, Sendable, Equatable {
    public var totalBytes: Int64
    public var freeBytes: Int64
    public var usedBytes: Int64

    public init(totalBytes: Int64, freeBytes: Int64, usedBytes: Int64) {
        self.totalBytes = totalBytes
        self.freeBytes = freeBytes
        self.usedBytes = usedBytes
    }
}

public struct GroupGokiNetworkStatusPayload: Codable, Sendable, Equatable {
    public var status: GroupGokiNetworkPathStatus
    public var isExpensive: Bool
    public var isConstrained: Bool
    public var interfaces: [GroupGokiNetworkInterfaceType]

    public init(
        status: GroupGokiNetworkPathStatus,
        isExpensive: Bool,
        isConstrained: Bool,
        interfaces: [GroupGokiNetworkInterfaceType])
    {
        self.status = status
        self.isExpensive = isExpensive
        self.isConstrained = isConstrained
        self.interfaces = interfaces
    }
}

public struct GroupGokiDeviceStatusPayload: Codable, Sendable, Equatable {
    public var battery: GroupGokiBatteryStatusPayload
    public var thermal: GroupGokiThermalStatusPayload
    public var storage: GroupGokiStorageStatusPayload
    public var network: GroupGokiNetworkStatusPayload
    public var uptimeSeconds: Double

    public init(
        battery: GroupGokiBatteryStatusPayload,
        thermal: GroupGokiThermalStatusPayload,
        storage: GroupGokiStorageStatusPayload,
        network: GroupGokiNetworkStatusPayload,
        uptimeSeconds: Double)
    {
        self.battery = battery
        self.thermal = thermal
        self.storage = storage
        self.network = network
        self.uptimeSeconds = uptimeSeconds
    }
}

public struct GroupGokiDeviceInfoPayload: Codable, Sendable, Equatable {
    public var deviceName: String
    public var modelIdentifier: String
    public var systemName: String
    public var systemVersion: String
    public var appVersion: String
    public var appBuild: String
    public var locale: String

    public init(
        deviceName: String,
        modelIdentifier: String,
        systemName: String,
        systemVersion: String,
        appVersion: String,
        appBuild: String,
        locale: String)
    {
        self.deviceName = deviceName
        self.modelIdentifier = modelIdentifier
        self.systemName = systemName
        self.systemVersion = systemVersion
        self.appVersion = appVersion
        self.appBuild = appBuild
        self.locale = locale
    }
}
