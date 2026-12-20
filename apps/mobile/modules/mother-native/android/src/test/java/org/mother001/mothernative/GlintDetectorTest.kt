package org.mother001.mothernative

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import kotlin.random.Random

// Synthetic frames only: these check the rules behave as designed, not how well the method finds real cameras.
class GlintDetectorTest {
  private val w = 640; private val h = 480
  private fun frame(seed: Int, bg: Int = 40, draw: (ByteArray) -> Unit = {}): ByteArray {
    val r = Random(seed)
    val y = ByteArray(w * h) { (bg + r.nextInt(-12, 13)).coerceIn(0, 255).toByte() }
    draw(y); return y
  }
  private fun dot(y: ByteArray, cx: Int, cy: Int, rad: Int, v: Int = 255) { for (j in -rad..rad) for (i in -rad..rad) if (i * i + j * j <= rad * rad) y[(cy + j) * w + cx + i] = v.toByte() }
  private fun rect(y: ByteArray, x0: Int, y0: Int, x1: Int, y1: Int, v: Int = 255) { for (j in y0 until y1) for (i in x0 until x1) y[j * w + i] = v.toByte() }

  private fun run(frames: Int, drawOn: (ByteArray) -> Unit, drawOff: (ByteArray) -> Unit): GlintDetector.Frame {
    val d = GlintDetector()
    var last: GlintDetector.Frame? = null
    for (f in 0 until frames) {
      val on = (f % 4) != 3 // torch on 3 frames, off 1, like the blink cycle
      last = d.update(frame(f) { if (on) drawOn(it) else drawOff(it) }, w, h, w, on)
    }
    return last!!
  }

  @Test fun torchOnlyDotIsReflection() {
    val fr = run(24, { dot(it, 300, 200, 3) }, {})
    val t = fr.tracks.maxByOrNull { it.confidence }
    assertTrue("a track", t != null)
    assertEquals(GlintDetector.Kind.REFLECTION, t!!.kind)
    assertTrue("confident ${t.confidence}", t.confidence >= 0.7f)
  }

  @Test fun alwaysLitDotIsLightSource() {
    val fr = run(24, { dot(it, 300, 200, 3) }, { dot(it, 300, 200, 3) })
    assertTrue(fr.tracks.isNotEmpty())
    assertTrue(fr.tracks.all { it.kind == GlintDetector.Kind.LIGHT_SOURCE })
  }

  @Test fun bigBrightPatchIsIgnored() {
    val fr = run(16, { rect(it, 200, 150, 320, 260) }, {})
    assertTrue("lamp/window size must not be circled: ${fr.tracks}", fr.tracks.isEmpty())
  }

  @Test fun longStreakIsIgnored() {
    val fr = run(16, { rect(it, 100, 240, 400, 244) }, {})
    assertTrue("glass edge / chrome trim must not be circled", fr.tracks.isEmpty())
  }

  @Test fun noiseAloneFindsNothing() {
    val fr = run(16, {}, {})
    assertTrue(fr.tracks.isEmpty())
  }

  @Test fun dotOnBrightWallIsIgnored() {
    // a white surface: the dot is not much brighter than its surroundings
    val d = GlintDetector()
    var last: GlintDetector.Frame? = null
    for (f in 0 until 16) last = d.update(frame(f, bg = 225) { dot(it, 300, 200, 3) }, w, h, w, true)
    assertTrue(last!!.tracks.isEmpty())
  }
}
