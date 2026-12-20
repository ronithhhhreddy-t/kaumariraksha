// Finds small, sharp, torch-lit reflections in camera frames ("glints") — the trace a camera lens can leave when a torch
// shines on it. Pure Kotlin on the luminance plane, no ML, so it can be unit-tested (GlintDetectorTest).
//
// Per frame:  downsample → local background (box mean) → pixels much brighter than their surroundings AND near the top
//             of the frame's brightness → connected blobs → keep only small, compact ones (a lens glint is a dot;
//             lamps, windows and shiny surfaces are big or long) → match to tracks from earlier frames.
// Across frames: a track gains evidence while it persists, and the torch is blinked by the camera view: a reflection is
//             bright ONLY while the torch is on, a light source (LED, screen) stays bright with the torch off.
// This is a visual aid. Glass, screws, eyes of toys and water drops also make glints; many hidden cameras make none.
package org.mother001.mothernative

import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

class GlintDetector(private val step: Int = 4) {
  enum class Kind { REFLECTION, LIGHT_SOURCE, UNCERTAIN }
  data class Blob(val cx: Float, val cy: Float, val r: Float, val peak: Int, val contrast: Int, val area: Int, val fill: Float)
  data class Track(
    val id: Int, var cx: Float, var cy: Float, var r: Float,
    var seenOn: Int = 0, var seenOff: Int = 0, var missedOn: Int = 0, var missedOff: Int = 0,
    var contrastSum: Long = 0, var lastFrame: Long = 0,
  ) {
    /** frames with the torch on where it was there, of all torch-on frames since it appeared */
    val onRate get() = seenOn.toFloat() / max(1, seenOn + missedOn)
    val offRate get() = seenOff.toFloat() / max(1, seenOff + missedOff)
    val kind: Kind get() = when {
      seenOff + missedOff < 2 -> Kind.UNCERTAIN // the torch has not been off long enough to tell
      offRate >= 0.5f -> Kind.LIGHT_SOURCE
      onRate >= 0.5f && offRate <= 0.25f -> Kind.REFLECTION
      else -> Kind.UNCERTAIN
    }
    /** 0..1: how strongly this looks like a torch reflection from a small lens-like surface */
    val confidence: Float get() {
      val persist = min(1f, seenOn / 8f)
      val contrast = min(1f, (contrastSum.toFloat() / max(1, seenOn + seenOff)) / 120f)
      val torch = when (kind) { Kind.REFLECTION -> 1f; Kind.UNCERTAIN -> 0.5f; Kind.LIGHT_SOURCE -> 0.1f }
      return (0.45f * persist + 0.25f * contrast + 0.30f * torch).coerceIn(0f, 1f) * if (kind == Kind.LIGHT_SOURCE) 0.4f else 1f
    }
  }
  data class Frame(val tracks: List<Track>, val meanLuma: Int, val brightFraction: Float, val width: Int, val height: Int)

  private val tracks = mutableListOf<Track>()
  private var nextId = 1
  private var frameNo = 0L

  /** Detects blobs in one luminance plane (row stride `stride`). Exposed for tests. */
  fun blobs(y: ByteArray, w: Int, h: Int, stride: Int): Triple<List<Blob>, Int, Float> {
    val dw = w / step; val dh = h / step
    if (dw < 16 || dh < 16) return Triple(emptyList(), 0, 0f)
    val g = IntArray(dw * dh)
    var sum = 0L
    val hist = IntArray(256)
    for (j in 0 until dh) for (i in 0 until dw) {
      // max over the step×step cell: a 1–2 pixel glint must survive downsampling
      var m = 0
      val y0 = j * step; val x0 = i * step
      for (dy in 0 until step) { val row = (y0 + dy) * stride + x0; for (dx in 0 until step) { val v = y[row + dx].toInt() and 0xff; if (v > m) m = v } }
      g[j * dw + i] = m; sum += m; hist[m]++
    }
    val mean = (sum / g.size).toInt()
    // brightness the top 0.5 % of cells reach: glints are among the brightest things in view
    var acc = 0; var p995 = 255
    for (v in 255 downTo 0) { acc += hist[v]; if (acc >= g.size * 0.005) { p995 = v; break } }
    val bright = (hist.sliceArray(230..255).sum()).toFloat() / g.size
    // integral image for a 13×13 local mean
    val ii = LongArray((dw + 1) * (dh + 1))
    for (j in 0 until dh) { var row = 0L; for (i in 0 until dw) { row += g[j * dw + i]; ii[(j + 1) * (dw + 1) + i + 1] = ii[j * (dw + 1) + i + 1] + row } }
    val rad = 6
    fun local(i: Int, j: Int): Int {
      val x0 = max(0, i - rad); val x1 = min(dw - 1, i + rad); val y0 = max(0, j - rad); val y1 = min(dh - 1, j + rad)
      val s = ii[(y1 + 1) * (dw + 1) + x1 + 1] - ii[y0 * (dw + 1) + x1 + 1] - ii[(y1 + 1) * (dw + 1) + x0] + ii[y0 * (dw + 1) + x0]
      return (s / ((x1 - x0 + 1) * (y1 - y0 + 1))).toInt()
    }
    val thr = max(200, p995 - 8)
    val cand = BooleanArray(g.size)
    for (j in 0 until dh) for (i in 0 until dw) { val v = g[j * dw + i]; if (v >= thr && v - local(i, j) >= 55) cand[j * dw + i] = true }
    // connected components (4-neighbour), iterative
    val seen = BooleanArray(g.size)
    val out = mutableListOf<Blob>()
    val stack = IntArray(g.size)
    for (k in g.indices) {
      if (!cand[k] || seen[k]) continue
      var sp = 0; stack[sp++] = k; seen[k] = true
      var area = 0; var sx = 0L; var sy = 0L; var minX = dw; var maxX = 0; var minY = dh; var maxY = 0; var peak = 0
      while (sp > 0) {
        val c = stack[--sp]; val cx = c % dw; val cy = c / dw
        area++; sx += cx; sy += cy; minX = min(minX, cx); maxX = max(maxX, cx); minY = min(minY, cy); maxY = max(maxY, cy); peak = max(peak, g[c])
        if (area > 400) break // a big bright region: not a glint, stop early
        for (n in intArrayOf(c - 1, c + 1, c - dw, c + dw)) {
          if (n < 0 || n >= g.size || seen[n] || !cand[n]) continue
          if ((n == c - 1 || n == c + 1) && n / dw != cy) continue
          seen[n] = true; stack[sp++] = n
        }
      }
      val bw = maxX - minX + 1; val bh = maxY - minY + 1
      val maxArea = max(6, (dw * dh) / 700) // ~0.15 % of the frame
      if (area > maxArea) continue
      if (max(bw, bh) > 2.2f * min(bw, bh) + 1) continue // long streaks: edges of glass, chrome trim
      val fill = area.toFloat() / (bw * bh)
      if (fill < 0.45f) continue
      val cx = sx.toFloat() / area; val cy = sy.toFloat() / area
      // the ring just outside must be clearly darker (a lens sits in a dark body; a bright patch on a white wall doesn't)
      val ring = ringMean(g, dw, dh, cx, cy, max(bw, bh) / 2f + 2f)
      if (peak - ring < 70) continue
      out += Blob(cx / dw, cy / dh, max(bw, bh).toFloat() / 2f / dw, peak, peak - ring, area, fill)
    }
    return Triple(out.sortedByDescending { it.contrast }.take(12), mean, bright)
  }

  private fun ringMean(g: IntArray, dw: Int, dh: Int, cx: Float, cy: Float, r: Float): Int {
    var s = 0; var n = 0
    for (a in 0 until 16) {
      val t = a * Math.PI / 8
      for (rr in floatArrayOf(r, r + 1.5f)) {
        val x = (cx + rr * Math.cos(t)).toInt(); val y = (cy + rr * Math.sin(t)).toInt()
        if (x in 0 until dw && y in 0 until dh) { s += g[y * dw + x]; n++ }
      }
    }
    return if (n == 0) 255 else s / n
  }

  /** One frame. `torchOn`: whether the torch was lit for this frame (frames right after a switch must not be passed). */
  fun update(y: ByteArray, w: Int, h: Int, stride: Int, torchOn: Boolean): Frame {
    frameNo++
    val (found, mean, bright) = blobs(y, w, h, stride)
    val used = BooleanArray(found.size)
    for (t in tracks) {
      var best = -1; var bd = Float.MAX_VALUE
      for ((i, b) in found.withIndex()) {
        if (used[i]) continue
        val d = sqrt((b.cx - t.cx) * (b.cx - t.cx) + (b.cy - t.cy) * (b.cy - t.cy))
        if (d < 0.035f && d < bd) { bd = d; best = i }
      }
      if (best >= 0) {
        val b = found[best]; used[best] = true
        t.cx = 0.6f * t.cx + 0.4f * b.cx; t.cy = 0.6f * t.cy + 0.4f * b.cy; t.r = max(b.r, 0.008f)
        if (torchOn) t.seenOn++ else t.seenOff++
        t.contrastSum += b.contrast; t.lastFrame = frameNo
      } else if (torchOn) t.missedOn++ else t.missedOff++
    }
    for ((i, b) in found.withIndex()) if (!used[i]) tracks += Track(nextId++, b.cx, b.cy, max(b.r, 0.008f), seenOn = if (torchOn) 1 else 0, seenOff = if (torchOn) 0 else 1, contrastSum = b.contrast.toLong(), lastFrame = frameNo)
    // forget tracks not seen for ~1.5 s (the phone moved on)
    tracks.removeAll { frameNo - it.lastFrame > 25 }
    if (tracks.size > 30) { tracks.sortByDescending { it.lastFrame }; while (tracks.size > 30) tracks.removeAt(tracks.size - 1) }
    return Frame(tracks.filter { frameNo - it.lastFrame <= 3 && it.seenOn + it.seenOff >= 3 }.map { it.copy() }, mean, bright, w, h)
  }

  fun reset() { tracks.clear(); frameNo = 0 }
}
