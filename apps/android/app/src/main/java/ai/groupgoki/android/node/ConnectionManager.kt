package ai.groupgoki.android.node

import android.os.Build
import ai.groupgoki.android.BuildConfig
import ai.groupgoki.android.SecurePrefs
import ai.groupgoki.android.gateway.GatewayClientInfo
import ai.groupgoki.android.gateway.GatewayConnectOptions
import ai.groupgoki.android.gateway.GatewayEndpoint
import ai.groupgoki.android.gateway.GatewayTlsParams
import ai.groupgoki.android.protocol.GroupGokiCanvasA2UICommand
import ai.groupgoki.android.protocol.GroupGokiCanvasCommand
import ai.groupgoki.android.protocol.GroupGokiCameraCommand
import ai.groupgoki.android.protocol.GroupGokiLocationCommand
import ai.groupgoki.android.protocol.GroupGokiScreenCommand
import ai.groupgoki.android.protocol.GroupGokiSmsCommand
import ai.groupgoki.android.protocol.GroupGokiCapability
import ai.groupgoki.android.LocationMode
import ai.groupgoki.android.VoiceWakeMode

class ConnectionManager(
  private val prefs: SecurePrefs,
  private val cameraEnabled: () -> Boolean,
  private val locationMode: () -> LocationMode,
  private val voiceWakeMode: () -> VoiceWakeMode,
  private val smsAvailable: () -> Boolean,
  private val hasRecordAudioPermission: () -> Boolean,
  private val manualTls: () -> Boolean,
) {
  companion object {
    internal fun resolveTlsParamsForEndpoint(
      endpoint: GatewayEndpoint,
      storedFingerprint: String?,
      manualTlsEnabled: Boolean,
    ): GatewayTlsParams? {
      val stableId = endpoint.stableId
      val stored = storedFingerprint?.trim().takeIf { !it.isNullOrEmpty() }
      val isManual = stableId.startsWith("manual|")

      if (isManual) {
        if (!manualTlsEnabled) return null
        if (!stored.isNullOrBlank()) {
          return GatewayTlsParams(
            required = true,
            expectedFingerprint = stored,
            allowTOFU = false,
            stableId = stableId,
          )
        }
        return GatewayTlsParams(
          required = true,
          expectedFingerprint = null,
          allowTOFU = false,
          stableId = stableId,
        )
      }

      // Prefer stored pins. Never let discovery-provided TXT override a stored fingerprint.
      if (!stored.isNullOrBlank()) {
        return GatewayTlsParams(
          required = true,
          expectedFingerprint = stored,
          allowTOFU = false,
          stableId = stableId,
        )
      }

      val hinted = endpoint.tlsEnabled || !endpoint.tlsFingerprintSha256.isNullOrBlank()
      if (hinted) {
        // TXT is unauthenticated. Do not treat the advertised fingerprint as authoritative.
        return GatewayTlsParams(
          required = true,
          expectedFingerprint = null,
          allowTOFU = false,
          stableId = stableId,
        )
      }

      return null
    }
  }

  fun buildInvokeCommands(): List<String> =
    buildList {
      add(GroupGokiCanvasCommand.Present.rawValue)
      add(GroupGokiCanvasCommand.Hide.rawValue)
      add(GroupGokiCanvasCommand.Navigate.rawValue)
      add(GroupGokiCanvasCommand.Eval.rawValue)
      add(GroupGokiCanvasCommand.Snapshot.rawValue)
      add(GroupGokiCanvasA2UICommand.Push.rawValue)
      add(GroupGokiCanvasA2UICommand.PushJSONL.rawValue)
      add(GroupGokiCanvasA2UICommand.Reset.rawValue)
      add(GroupGokiScreenCommand.Record.rawValue)
      if (cameraEnabled()) {
        add(GroupGokiCameraCommand.Snap.rawValue)
        add(GroupGokiCameraCommand.Clip.rawValue)
      }
      if (locationMode() != LocationMode.Off) {
        add(GroupGokiLocationCommand.Get.rawValue)
      }
      if (smsAvailable()) {
        add(GroupGokiSmsCommand.Send.rawValue)
      }
      if (BuildConfig.DEBUG) {
        add("debug.logs")
        add("debug.ed25519")
      }
      add("app.update")
    }

  fun buildCapabilities(): List<String> =
    buildList {
      add(GroupGokiCapability.Canvas.rawValue)
      add(GroupGokiCapability.Screen.rawValue)
      if (cameraEnabled()) add(GroupGokiCapability.Camera.rawValue)
      if (smsAvailable()) add(GroupGokiCapability.Sms.rawValue)
      if (voiceWakeMode() != VoiceWakeMode.Off && hasRecordAudioPermission()) {
        add(GroupGokiCapability.VoiceWake.rawValue)
      }
      if (locationMode() != LocationMode.Off) {
        add(GroupGokiCapability.Location.rawValue)
      }
    }

  fun resolvedVersionName(): String {
    val versionName = BuildConfig.VERSION_NAME.trim().ifEmpty { "dev" }
    return if (BuildConfig.DEBUG && !versionName.contains("dev", ignoreCase = true)) {
      "$versionName-dev"
    } else {
      versionName
    }
  }

  fun resolveModelIdentifier(): String? {
    return listOfNotNull(Build.MANUFACTURER, Build.MODEL)
      .joinToString(" ")
      .trim()
      .ifEmpty { null }
  }

  fun buildUserAgent(): String {
    val version = resolvedVersionName()
    val release = Build.VERSION.RELEASE?.trim().orEmpty()
    val releaseLabel = if (release.isEmpty()) "unknown" else release
    return "GroupGokiAndroid/$version (Android $releaseLabel; SDK ${Build.VERSION.SDK_INT})"
  }

  fun buildClientInfo(clientId: String, clientMode: String): GatewayClientInfo {
    return GatewayClientInfo(
      id = clientId,
      displayName = prefs.displayName.value,
      version = resolvedVersionName(),
      platform = "android",
      mode = clientMode,
      instanceId = prefs.instanceId.value,
      deviceFamily = "Android",
      modelIdentifier = resolveModelIdentifier(),
    )
  }

  fun buildNodeConnectOptions(): GatewayConnectOptions {
    return GatewayConnectOptions(
      role = "node",
      scopes = emptyList(),
      caps = buildCapabilities(),
      commands = buildInvokeCommands(),
      permissions = emptyMap(),
      client = buildClientInfo(clientId = "groupgoki-android", clientMode = "node"),
      userAgent = buildUserAgent(),
    )
  }

  fun buildOperatorConnectOptions(): GatewayConnectOptions {
    return GatewayConnectOptions(
      role = "operator",
      scopes = listOf("operator.read", "operator.write", "operator.talk.secrets"),
      caps = emptyList(),
      commands = emptyList(),
      permissions = emptyMap(),
      client = buildClientInfo(clientId = "groupgoki-control-ui", clientMode = "ui"),
      userAgent = buildUserAgent(),
    )
  }

  fun resolveTlsParams(endpoint: GatewayEndpoint): GatewayTlsParams? {
    val stored = prefs.loadGatewayTlsFingerprint(endpoint.stableId)
    return resolveTlsParamsForEndpoint(endpoint, storedFingerprint = stored, manualTlsEnabled = manualTls())
  }
}
