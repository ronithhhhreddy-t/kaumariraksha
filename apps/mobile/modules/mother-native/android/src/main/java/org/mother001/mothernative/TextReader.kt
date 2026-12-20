// On-device text reading (OCR) for Sakhi document help: ML Kit, bundled models (no download, nothing uploaded).
// Latin + Devanagari. ML Kit has no Telugu model: Telugu text comes back partial or empty and the JS side says so.
package org.mother001.mothernative

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Matrix
import android.graphics.Rect
import android.media.ExifInterface
import android.graphics.Color
import android.net.Uri
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.devanagari.DevanagariTextRecognizerOptions
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import com.google.android.gms.tasks.Tasks

object TextReader {
  fun read(ctx: Context, uri: String): Map<String, Any> {
    val started = System.currentTimeMillis()
    val image = try { InputImage.fromFilePath(ctx, Uri.parse(uri)) } catch (e: Exception) { return mapOf("ok" to false, "error" to "cannot open image") }
    val latin = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
    val deva = TextRecognition.getClient(DevanagariTextRecognizerOptions.Builder().build())
    return try {
      val a = Tasks.await(latin.process(image))
      val b = Tasks.await(deva.process(image))
      // Devanagari model also reads Latin; keep whichever read more characters
      val best = if (b.text.length > a.text.length) b else a
      val conf = best.textBlocks.flatMap { it.lines }.mapNotNull { it.confidence.takeIf { c -> c > 0f }?.toDouble() }
      mapOf(
        "ok" to true, "text" to best.text, "engine" to if (best === b) "mlkit-devanagari/16.0" else "mlkit-latin/16.0",
        "confidence" to (if (conf.isEmpty()) 0.0 else conf.average()), "langHints" to listOf("en", "hi"), "ms" to (System.currentTimeMillis() - started).toInt(),
      )
    } catch (e: Exception) {
      mapOf("ok" to false, "error" to (e.message ?: "ocr failed"))
    } finally { latin.close(); deva.close() }
  }

  /** Main colour of the middle of a photo (where the car usually is), for Cab Safety. An estimate the user confirms:
   *  road, sky and shadows also land in the middle, so the share of the winning colour is returned as confidence. */
  fun colour(ctx: Context, uri: String): Map<String, Any> {
    return try {
      val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
      ctx.contentResolver.openInputStream(Uri.parse(uri))?.use { BitmapFactory.decodeStream(it, null, bounds) }
      var sample = 1
      while (maxOf(bounds.outWidth, bounds.outHeight) / sample > 1280) sample *= 2
      var bmp = ctx.contentResolver.openInputStream(Uri.parse(uri))?.use { BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = sample }) }
        ?: return mapOf("ok" to false, "error" to "cannot open image")
      // camera photos are stored sideways with an EXIF turn: apply it so the plate box and the pixels agree
      val turn = try { ctx.contentResolver.openInputStream(Uri.parse(uri))?.use { when (ExifInterface(it).getAttributeInt(ExifInterface.TAG_ORIENTATION, ExifInterface.ORIENTATION_NORMAL)) { ExifInterface.ORIENTATION_ROTATE_90 -> 90; ExifInterface.ORIENTATION_ROTATE_180 -> 180; ExifInterface.ORIENTATION_ROTATE_270 -> 270; else -> 0 } } ?: 0 } catch (_: Exception) { 0 }
      if (turn != 0) { val r = Bitmap.createBitmap(bmp, 0, 0, bmp.width, bmp.height, Matrix().apply { postRotate(turn.toFloat()) }, true); if (r !== bmp) bmp.recycle(); bmp = r }
      // the number plate is white / yellow / green: find it and read the car body around it (bumper and boot), not the plate
      val plate: Rect? = try {
        val client = TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS)
        try {
          Tasks.await(client.process(InputImage.fromBitmap(bmp, 0))).textBlocks.flatMap { it.lines }
            .filter { l -> val t = l.text.uppercase().filter { it.isLetterOrDigit() }; t.length in 6..12 && t.count { it.isDigit() } >= 3 && t.count { it.isLetter() } >= 2 }
            .mapNotNull { it.boundingBox }.maxByOrNull { it.width() * it.height() }
        } finally { client.close() }
      } catch (_: Exception) { null }
      val counts = HashMap<String, Int>()
      val hsv = FloatArray(3)
      var total = 0
      fun take(x0: Int, y0: Int, x1: Int, y1: Int) {
        val step = maxOf(2, minOf(bmp.width, bmp.height) / 160)
        for (y in maxOf(0, y0) until minOf(bmp.height, y1) step step) for (x in maxOf(0, x0) until minOf(bmp.width, x1) step step) {
          if (plate != null && plate.contains(x, y)) continue
          Color.colorToHSV(bmp.getPixel(x, y), hsv)
          counts.merge(colourName(hsv[0], hsv[1], hsv[2]), 1, Int::plus); total++
        }
      }
      if (plate != null) {
        val w = plate.width(); val h = maxOf(plate.height(), w / 5)
        take(plate.left - w, plate.top - 3 * h, plate.right + w, plate.top - h / 2)        // above the plate: boot / bonnet
        take(plate.left - 3 * w / 2, plate.top - h, plate.left - w / 5, plate.bottom + h)   // left of the plate: bumper
        take(plate.right + w / 5, plate.top - h, plate.right + 3 * w / 2, plate.bottom + h) // right of the plate: bumper
      }
      if (total < 50) take(bmp.width * 20 / 100, bmp.height * 30 / 100, bmp.width * 80 / 100, bmp.height * 80 / 100)
      bmp.recycle()
      val best = counts.maxByOrNull { it.value } ?: return mapOf("ok" to false, "error" to "empty image")
      mapOf("ok" to true, "name" to best.key, "confidence" to best.value.toDouble() / maxOf(1, total), "where" to if (plate != null) "around the number plate" else "middle of the photo")
    } catch (e: Exception) { mapOf("ok" to false, "error" to (e.message ?: "colour failed")) }
  }

  internal fun colourName(h: Float, s: Float, v: Float): String = when {
    v < 0.22f -> "Black"
    s < 0.16f -> if (v > 0.78f) "White" else if (v > 0.45f) "Silver / grey" else "Grey"
    h < 15f || h >= 345f -> if (v < 0.45f) "Maroon" else "Red"
    h < 40f -> if (v < 0.55f) "Brown" else "Orange"
    h < 70f -> if (s < 0.35f) "Beige" else "Yellow"
    h < 170f -> "Green"
    h < 260f -> "Blue"
    else -> "Purple"
  }
}
