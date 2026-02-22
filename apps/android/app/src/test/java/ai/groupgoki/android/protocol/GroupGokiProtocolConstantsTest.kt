package ai.groupgoki.android.protocol

import org.junit.Assert.assertEquals
import org.junit.Test

class GroupGokiProtocolConstantsTest {
  @Test
  fun canvasCommandsUseStableStrings() {
    assertEquals("canvas.present", GroupGokiCanvasCommand.Present.rawValue)
    assertEquals("canvas.hide", GroupGokiCanvasCommand.Hide.rawValue)
    assertEquals("canvas.navigate", GroupGokiCanvasCommand.Navigate.rawValue)
    assertEquals("canvas.eval", GroupGokiCanvasCommand.Eval.rawValue)
    assertEquals("canvas.snapshot", GroupGokiCanvasCommand.Snapshot.rawValue)
  }

  @Test
  fun a2uiCommandsUseStableStrings() {
    assertEquals("canvas.a2ui.push", GroupGokiCanvasA2UICommand.Push.rawValue)
    assertEquals("canvas.a2ui.pushJSONL", GroupGokiCanvasA2UICommand.PushJSONL.rawValue)
    assertEquals("canvas.a2ui.reset", GroupGokiCanvasA2UICommand.Reset.rawValue)
  }

  @Test
  fun capabilitiesUseStableStrings() {
    assertEquals("canvas", GroupGokiCapability.Canvas.rawValue)
    assertEquals("camera", GroupGokiCapability.Camera.rawValue)
    assertEquals("screen", GroupGokiCapability.Screen.rawValue)
    assertEquals("voiceWake", GroupGokiCapability.VoiceWake.rawValue)
  }

  @Test
  fun screenCommandsUseStableStrings() {
    assertEquals("screen.record", GroupGokiScreenCommand.Record.rawValue)
  }
}
