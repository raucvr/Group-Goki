import Foundation

// Stable identifier used for both the macOS LaunchAgent label and Nix-managed defaults suite.
// nix-groupgoki writes app defaults into this suite to survive app bundle identifier churn.
let launchdLabel = "ai.groupgoki.mac"
let gatewayLaunchdLabel = "ai.groupgoki.gateway"
let onboardingVersionKey = "groupgoki.onboardingVersion"
let onboardingSeenKey = "groupgoki.onboardingSeen"
let currentOnboardingVersion = 7
let pauseDefaultsKey = "groupgoki.pauseEnabled"
let iconAnimationsEnabledKey = "groupgoki.iconAnimationsEnabled"
let swabbleEnabledKey = "groupgoki.swabbleEnabled"
let swabbleTriggersKey = "groupgoki.swabbleTriggers"
let voiceWakeTriggerChimeKey = "groupgoki.voiceWakeTriggerChime"
let voiceWakeSendChimeKey = "groupgoki.voiceWakeSendChime"
let showDockIconKey = "groupgoki.showDockIcon"
let defaultVoiceWakeTriggers = ["groupgoki"]
let voiceWakeMaxWords = 32
let voiceWakeMaxWordLength = 64
let voiceWakeMicKey = "groupgoki.voiceWakeMicID"
let voiceWakeMicNameKey = "groupgoki.voiceWakeMicName"
let voiceWakeLocaleKey = "groupgoki.voiceWakeLocaleID"
let voiceWakeAdditionalLocalesKey = "groupgoki.voiceWakeAdditionalLocaleIDs"
let voicePushToTalkEnabledKey = "groupgoki.voicePushToTalkEnabled"
let talkEnabledKey = "groupgoki.talkEnabled"
let iconOverrideKey = "groupgoki.iconOverride"
let connectionModeKey = "groupgoki.connectionMode"
let remoteTargetKey = "groupgoki.remoteTarget"
let remoteIdentityKey = "groupgoki.remoteIdentity"
let remoteProjectRootKey = "groupgoki.remoteProjectRoot"
let remoteCliPathKey = "groupgoki.remoteCliPath"
let canvasEnabledKey = "groupgoki.canvasEnabled"
let cameraEnabledKey = "groupgoki.cameraEnabled"
let systemRunPolicyKey = "groupgoki.systemRunPolicy"
let systemRunAllowlistKey = "groupgoki.systemRunAllowlist"
let systemRunEnabledKey = "groupgoki.systemRunEnabled"
let locationModeKey = "groupgoki.locationMode"
let locationPreciseKey = "groupgoki.locationPreciseEnabled"
let peekabooBridgeEnabledKey = "groupgoki.peekabooBridgeEnabled"
let deepLinkKeyKey = "groupgoki.deepLinkKey"
let modelCatalogPathKey = "groupgoki.modelCatalogPath"
let modelCatalogReloadKey = "groupgoki.modelCatalogReload"
let cliInstallPromptedVersionKey = "groupgoki.cliInstallPromptedVersion"
let heartbeatsEnabledKey = "groupgoki.heartbeatsEnabled"
let debugPaneEnabledKey = "groupgoki.debugPaneEnabled"
let debugFileLogEnabledKey = "groupgoki.debug.fileLogEnabled"
let appLogLevelKey = "groupgoki.debug.appLogLevel"
let voiceWakeSupported: Bool = ProcessInfo.processInfo.operatingSystemVersion.majorVersion >= 26
