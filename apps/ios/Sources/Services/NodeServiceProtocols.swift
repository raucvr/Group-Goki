import CoreLocation
import Foundation
import GroupGokiKit
import UIKit

protocol CameraServicing: Sendable {
    func listDevices() async -> [CameraController.CameraDeviceInfo]
    func snap(params: GroupGokiCameraSnapParams) async throws -> (format: String, base64: String, width: Int, height: Int)
    func clip(params: GroupGokiCameraClipParams) async throws -> (format: String, base64: String, durationMs: Int, hasAudio: Bool)
}

protocol ScreenRecordingServicing: Sendable {
    func record(
        screenIndex: Int?,
        durationMs: Int?,
        fps: Double?,
        includeAudio: Bool?,
        outPath: String?) async throws -> String
}

@MainActor
protocol LocationServicing: Sendable {
    func authorizationStatus() -> CLAuthorizationStatus
    func accuracyAuthorization() -> CLAccuracyAuthorization
    func ensureAuthorization(mode: GroupGokiLocationMode) async -> CLAuthorizationStatus
    func currentLocation(
        params: GroupGokiLocationGetParams,
        desiredAccuracy: GroupGokiLocationAccuracy,
        maxAgeMs: Int?,
        timeoutMs: Int?) async throws -> CLLocation
    func startLocationUpdates(
        desiredAccuracy: GroupGokiLocationAccuracy,
        significantChangesOnly: Bool) -> AsyncStream<CLLocation>
    func stopLocationUpdates()
    func startMonitoringSignificantLocationChanges(onUpdate: @escaping @Sendable (CLLocation) -> Void)
    func stopMonitoringSignificantLocationChanges()
}

protocol DeviceStatusServicing: Sendable {
    func status() async throws -> GroupGokiDeviceStatusPayload
    func info() -> GroupGokiDeviceInfoPayload
}

protocol PhotosServicing: Sendable {
    func latest(params: GroupGokiPhotosLatestParams) async throws -> GroupGokiPhotosLatestPayload
}

protocol ContactsServicing: Sendable {
    func search(params: GroupGokiContactsSearchParams) async throws -> GroupGokiContactsSearchPayload
    func add(params: GroupGokiContactsAddParams) async throws -> GroupGokiContactsAddPayload
}

protocol CalendarServicing: Sendable {
    func events(params: GroupGokiCalendarEventsParams) async throws -> GroupGokiCalendarEventsPayload
    func add(params: GroupGokiCalendarAddParams) async throws -> GroupGokiCalendarAddPayload
}

protocol RemindersServicing: Sendable {
    func list(params: GroupGokiRemindersListParams) async throws -> GroupGokiRemindersListPayload
    func add(params: GroupGokiRemindersAddParams) async throws -> GroupGokiRemindersAddPayload
}

protocol MotionServicing: Sendable {
    func activities(params: GroupGokiMotionActivityParams) async throws -> GroupGokiMotionActivityPayload
    func pedometer(params: GroupGokiPedometerParams) async throws -> GroupGokiPedometerPayload
}

struct WatchMessagingStatus: Sendable, Equatable {
    var supported: Bool
    var paired: Bool
    var appInstalled: Bool
    var reachable: Bool
    var activationState: String
}

struct WatchQuickReplyEvent: Sendable, Equatable {
    var replyId: String
    var promptId: String
    var actionId: String
    var actionLabel: String?
    var sessionKey: String?
    var note: String?
    var sentAtMs: Int?
    var transport: String
}

struct WatchNotificationSendResult: Sendable, Equatable {
    var deliveredImmediately: Bool
    var queuedForDelivery: Bool
    var transport: String
}

protocol WatchMessagingServicing: AnyObject, Sendable {
    func status() async -> WatchMessagingStatus
    func setReplyHandler(_ handler: (@Sendable (WatchQuickReplyEvent) -> Void)?)
    func sendNotification(
        id: String,
        params: GroupGokiWatchNotifyParams) async throws -> WatchNotificationSendResult
}

extension CameraController: CameraServicing {}
extension ScreenRecordService: ScreenRecordingServicing {}
extension LocationService: LocationServicing {}
