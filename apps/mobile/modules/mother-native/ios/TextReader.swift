// On-device text reading (OCR) for Sakhi document help: Apple Vision, nothing leaves the phone.
// Returns the text, an engine id and the mean confidence. Telugu is not a Vision language: such text comes back
// partial or empty and the JS side says so instead of guessing.
import Foundation
import Vision
import UIKit

enum TextReader {
  static func read(uri: String) async -> [String: Any] {
    let path = uri.hasPrefix("file://") ? String(uri.dropFirst(7)) : uri
    guard let img = UIImage(contentsOfFile: path.removingPercentEncoding ?? path), let cg = img.cgImage else {
      return ["ok": false, "error": "cannot open image"]
    }
    let started = Date()
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .accurate
    req.usesLanguageCorrection = true
    let supported = (try? req.supportedRecognitionLanguages()) ?? []
    req.recognitionLanguages = ["en-US", "hi-IN", "te-IN"].filter { supported.contains($0) }
    let handler = VNImageRequestHandler(cgImage: cg, orientation: CGImagePropertyOrientation(img.imageOrientation), options: [:])
    do { try handler.perform([req]) } catch { return ["ok": false, "error": error.localizedDescription] }
    let lines = (req.results ?? []).compactMap { $0.topCandidates(1).first }
    let conf = lines.isEmpty ? 0 : lines.map { Double($0.confidence) }.reduce(0, +) / Double(lines.count)
    return [
      "ok": true, "text": lines.map { $0.string }.joined(separator: "\n"),
      "engine": "apple-vision/ios\(ProcessInfo.processInfo.operatingSystemVersion.majorVersion)",
      "confidence": conf, "langHints": req.recognitionLanguages, "ms": Int(Date().timeIntervalSince(started) * 1000),
    ]
  }
}

private extension CGImagePropertyOrientation {
  init(_ o: UIImage.Orientation) {
    switch o {
    case .up: self = .up
    case .down: self = .down
    case .left: self = .left
    case .right: self = .right
    case .upMirrored: self = .upMirrored
    case .downMirrored: self = .downMirrored
    case .leftMirrored: self = .leftMirrored
    case .rightMirrored: self = .rightMirrored
    @unknown default: self = .up
    }
  }
}
