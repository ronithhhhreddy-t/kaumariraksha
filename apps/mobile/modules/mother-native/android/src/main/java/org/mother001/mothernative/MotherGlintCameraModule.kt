// Native view for the Hidden Camera Check (see GlintCameraView). Separate module so it has its own view.
package org.mother001.mothernative

import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class MotherGlintCameraModule : Module() {
  override fun definition() = ModuleDefinition {
    Name("MotherGlintCamera")
    View(GlintCameraView::class) {
      Events("onGlintState", "onGlintFrame")
      Prop("active") { v: GlintCameraView, on: Boolean -> v.active = on }
      Prop("blink") { v: GlintCameraView, on: Boolean -> v.blink = on }
    }
  }
}
