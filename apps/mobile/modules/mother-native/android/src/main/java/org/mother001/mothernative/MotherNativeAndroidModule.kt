// Android half of the local native module. Today it only speeds up PIN hashing: PBKDF2-HMAC-SHA256 over the
// password's UTF-8 bytes, byte-identical to iOS CommonCrypto and to the shared JS implementation
// (packages/core/src/crypto). Everything else in modules/mother-native is iOS-only and the JS reports it as
// unavailable on Android.
// (package is org.*, not in.*: Expo's generated module list does not escape the Kotlin keyword "in")
package org.mother001.mothernative

import android.util.Base64
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec

class MotherNativeAndroidModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MotherNativeAndroid")

    AsyncFunction("pbkdf2") { password: String, saltB64: String, iterations: Int, length: Int ->
      if (iterations < 1 || length < 1) throw CodedException("PBKDF2", "bad parameters", null)
      val salt = try { Base64.decode(saltB64, Base64.DEFAULT) } catch (e: IllegalArgumentException) {
        throw CodedException("BadSalt", "salt is not base64", e)
      }
      Base64.encodeToString(pbkdf2(password.toByteArray(Charsets.UTF_8), salt, iterations, length), Base64.NO_WRAP)
    }
  }

  /** RFC 8018 PBKDF2 with HMAC-SHA256 on raw bytes (PBEKeySpec would re-encode the password from chars). */
  private fun pbkdf2(pw: ByteArray, salt: ByteArray, iterations: Int, length: Int): ByteArray {
    val mac = Mac.getInstance("HmacSHA256")
    mac.init(if (pw.isEmpty()) EmptyKey else SecretKeySpec(pw, "HmacSHA256"))
    val hLen = mac.macLength
    val blocks = (length + hLen - 1) / hLen
    val out = ByteArray(length)
    for (i in 1..blocks) {
      mac.update(salt)
      mac.update(byteArrayOf((i ushr 24).toByte(), (i ushr 16).toByte(), (i ushr 8).toByte(), i.toByte()))
      var u = mac.doFinal()
      val t = u.copyOf()
      for (j in 1 until iterations) {
        u = mac.doFinal(u)
        for (k in t.indices) t[k] = (t[k].toInt() xor u[k].toInt()).toByte()
      }
      System.arraycopy(t, 0, out, (i - 1) * hLen, minOf(hLen, length - (i - 1) * hLen))
    }
    return out
  }

  /** HMAC accepts an empty key (RFC 2104 pads it with zeros); SecretKeySpec rejects empty arrays. */
  private object EmptyKey : javax.crypto.SecretKey {
    override fun getAlgorithm() = "HmacSHA256"
    override fun getFormat() = "RAW"
    override fun getEncoded() = ByteArray(0)
  }
}
