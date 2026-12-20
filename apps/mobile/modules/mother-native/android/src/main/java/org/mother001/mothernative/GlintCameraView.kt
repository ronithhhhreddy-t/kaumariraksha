// Live camera for the Hidden Camera Check: rear camera preview, torch blinking (on 1.6 s / off 0.6 s) so reflections
// can be told apart from lights, frame analysis with GlintDetector, and circles drawn over the preview:
//   red    = bright only while the torch is on, small and round: a possible lens reflection — look closely there
//   purple = not decided yet (needs a few more torch blinks) or weaker evidence
//   (light sources that stay bright with the torch off are not circled; they are counted as "lights")
// Colour is a warning to look, not proof. Events to JS: onGlintState (camera / torch / lighting) and onGlintFrame (summary).
package org.mother001.mothernative

import android.annotation.SuppressLint
import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.os.Handler
import android.os.Looper
import android.util.Size
import android.view.View
import android.widget.FrameLayout
import androidx.camera.core.Camera
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.Preview
import androidx.camera.core.resolutionselector.AspectRatioStrategy
import androidx.camera.core.resolutionselector.ResolutionSelector
import androidx.camera.core.resolutionselector.ResolutionStrategy
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.LifecycleOwner
import expo.modules.kotlin.AppContext
import expo.modules.kotlin.viewevent.EventDispatcher
import expo.modules.kotlin.views.ExpoView
import java.util.concurrent.Executors
import kotlin.math.max
import kotlin.math.min

@SuppressLint("ViewConstructor")
class GlintCameraView(context: Context, appContext: AppContext) : ExpoView(context, appContext) {
  private val onGlintState by EventDispatcher()
  private val onGlintFrame by EventDispatcher()
  // children added here (PreviewView, overlay) are invisible to React Native's layout: without this the preview
  // surface stays 0×0 and CameraX times out configuring the session (seen on the OnePlus, 20 Dec)
  override val shouldUseAndroidLayout = true
  private val preview = PreviewView(context).apply { scaleType = PreviewView.ScaleType.FIT_CENTER; implementationMode = PreviewView.ImplementationMode.COMPATIBLE }
  private val overlay = Overlay(context)
  private val main = Handler(Looper.getMainLooper())
  private val exec = SHARED_EXEC
  private var lumaBuf = ByteArray(0)
  private val detector = GlintDetector()
  private var provider: ProcessCameraProvider? = null
  private var camera: Camera? = null
  @Volatile private var torchOn = false
  @Volatile private var torchChangedAt = 0L
  private var hasTorch = false
  var active = false
    set(v) { if (field != v) { field = v; if (v) start() else stop() } }
  var blink = true

  init {
    addView(preview, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
    addView(overlay, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT))
  }

  private fun state(s: String, extra: Map<String, Any> = emptyMap()) { main.post { onGlintState(mapOf<String, Any>("state" to s, "torch" to hasTorch) + extra) } }

  private fun start() {
    val owner = appContext.currentActivity as? LifecycleOwner
    if (owner == null) { state("error", mapOf("error" to "no activity")); return }
    if (ContextCompat.checkSelfPermission(context, android.Manifest.permission.CAMERA) != android.content.pm.PackageManager.PERMISSION_GRANTED) { state("no-permission"); return }
    val f = ProcessCameraProvider.getInstance(context)
    f.addListener({
      try {
        val p = f.get(); provider = p
        if (!active) return@addListener
        val sel = ResolutionSelector.Builder()
          .setAspectRatioStrategy(AspectRatioStrategy.RATIO_4_3_FALLBACK_AUTO_STRATEGY)
          .setResolutionStrategy(ResolutionStrategy(Size(1280, 960), ResolutionStrategy.FALLBACK_RULE_CLOSEST_LOWER_THEN_HIGHER))
          .build()
        val pv = Preview.Builder().setResolutionSelector(sel).build().also { it.surfaceProvider = preview.surfaceProvider }
        val an = ImageAnalysis.Builder().setResolutionSelector(sel).setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST).build()
        an.setAnalyzer(exec) { img ->
          try {
            val since = System.currentTimeMillis() - torchChangedAt
            if (since > 250) { // exposure needs a moment after the torch switches
              val plane = img.planes[0]
              val buf = plane.buffer
              if (lumaBuf.size != buf.remaining()) lumaBuf = ByteArray(buf.remaining())
              buf.get(lumaBuf)
              val fr = detector.update(lumaBuf, img.width, img.height, plane.rowStride, torchOn)
              report(fr, img.imageInfo.rotationDegrees)
            }
          } catch (_: Exception) { } finally { img.close() }
        }
        p.unbindAll()
        val cam = p.bindToLifecycle(owner, CameraSelector.DEFAULT_BACK_CAMERA, pv, an)
        camera = cam
        hasTorch = cam.cameraInfo.hasFlashUnit()
        detector.reset()
        state("running")
        if (hasTorch) cycleTorch(true) else state("running", mapOf("torchError" to "This camera has no torch"))
      } catch (e: Exception) { state("error", mapOf("error" to (e.message ?: "camera unavailable"))) }
    }, ContextCompat.getMainExecutor(context))
  }

  private val toggle = Runnable { cycleTorch(!torchOn) }
  private fun cycleTorch(on: Boolean) {
    if (!active) return
    val cam = camera ?: return
    try { cam.cameraControl.enableTorch(on) } catch (_: Exception) {}
    torchOn = on; torchChangedAt = System.currentTimeMillis()
    main.removeCallbacks(toggle)
    if (blink) main.postDelayed(toggle, if (on) 1600L else 600L) else if (!on) cycleTorch(true)
  }

  private var lastReport = 0L
  private fun report(fr: GlintDetector.Frame, rotation: Int) {
    val shown = fr.tracks.filter { it.kind != GlintDetector.Kind.LIGHT_SOURCE && it.confidence >= 0.35f }
    main.post { overlay.show(shown, rotation, fr.width, fr.height) }
    val now = System.currentTimeMillis()
    if (now - lastReport < 400) return
    lastReport = now
    val refl = shown.filter { it.kind == GlintDetector.Kind.REFLECTION }
    main.post {
      onGlintFrame(mapOf<String, Any>(
        "reflections" to refl.size,
        "uncertain" to shown.count { it.kind == GlintDetector.Kind.UNCERTAIN },
        "lights" to fr.tracks.count { it.kind == GlintDetector.Kind.LIGHT_SOURCE },
        "best" to (shown.maxOfOrNull { it.confidence } ?: 0f).toDouble(),
        "meanLuma" to fr.meanLuma, "brightFraction" to fr.brightFraction.toDouble(),
        "lighting" to when { fr.meanLuma > 150 || fr.brightFraction > 0.08f -> "too-bright"; fr.meanLuma < 6 -> "too-dark"; else -> "ok" },
        "torchOn" to torchOn,
      ))
    }
  }

  private fun stop() {
    main.removeCallbacks(toggle)
    try { camera?.cameraControl?.enableTorch(false) } catch (_: Exception) {}
    torchOn = false
    try { provider?.unbindAll() } catch (_: Exception) {}
    camera = null
    overlay.show(emptyList(), 0, 1, 1)
    state("stopped")
  }

  override fun onDetachedFromWindow() { active = false; super.onDetachedFromWindow() }

  companion object { private val SHARED_EXEC = Executors.newSingleThreadExecutor() }

  /** Circles over the preview. The preview is FIT_CENTER (letterboxed), so the image rect is computed the same way. */
  private class Overlay(ctx: Context) : View(ctx) {
    private var items: List<GlintDetector.Track> = emptyList()
    private var rot = 0; private var iw = 1; private var ih = 1
    private val red = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 7f; color = Color.rgb(255, 40, 60) }
    private val redFill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL; color = Color.argb(70, 255, 40, 60) }
    private val purple = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.STROKE; strokeWidth = 6f; color = Color.rgb(170, 80, 255) }
    private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; textSize = 34f; setShadowLayer(6f, 0f, 0f, Color.BLACK) }
    fun show(t: List<GlintDetector.Track>, rotation: Int, w: Int, h: Int) { items = t; rot = rotation; iw = w; ih = h; invalidate() }
    override fun onDraw(c: Canvas) {
      if (items.isEmpty()) return
      val rw = if (rot % 180 == 0) iw else ih; val rh = if (rot % 180 == 0) ih else iw
      val scale = min(width.toFloat() / rw, height.toFloat() / rh)
      val ox = (width - rw * scale) / 2f; val oy = (height - rh * scale) / 2f
      for (t in items) {
        // image (normalised, sensor orientation) → upright
        val (ux, uy) = when (rot) { 90 -> (1f - t.cy) to t.cx; 180 -> (1f - t.cx) to (1f - t.cy); 270 -> t.cy to (1f - t.cx); else -> t.cx to t.cy }
        val x = ox + ux * rw * scale; val y = oy + uy * rh * scale
        val r = max(26f, t.r * max(rw, rh) * scale * 2.5f)
        val p = if (t.kind == GlintDetector.Kind.REFLECTION) red else purple
        if (t.kind == GlintDetector.Kind.REFLECTION) c.drawCircle(x, y, r, redFill)
        c.drawCircle(x, y, r, p)
        c.drawText("${(t.confidence * 100).toInt()}%", x + r + 8f, y + 12f, text)
      }
    }
  }
}
