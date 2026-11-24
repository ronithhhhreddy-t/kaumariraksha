// Trains MotherKWS (keyword spotting: kapadandi / bachao / help_me / other_speech / background) with Apple's
// Create ML sound classifier: a pretrained audio feature print + a classifier head trained here on our data.
// Evaluates on HELD-OUT VOICES per condition (clean, 10 dB, 0 dB, muffled, far) and writes a JSON report.
// Run: swift ml/kws/train_kws.swift ml/kws/data ml/kws/out
import Foundation
import CreateML
import CoreML
import SoundAnalysis

let data = URL(fileURLWithPath: CommandLine.arguments.count > 1 ? CommandLine.arguments[1] : "ml/kws/data")
let out = URL(fileURLWithPath: CommandLine.arguments.count > 2 ? CommandLine.arguments[2] : "ml/kws/out")
try? FileManager.default.createDirectory(at: out, withIntermediateDirectories: true)
let train = data.appendingPathComponent("audio/train"), test = data.appendingPathComponent("audio/test")

print("Training…")
let started = Date()
var params = MLSoundClassifier.ModelParameters()
params.validation = .split(strategy: .automatic)
params.maxIterations = 120
params.overlapFactor = 0.5
let model = try MLSoundClassifier(trainingData: .labeledDirectories(at: train), parameters: params)
let trainSecs = Date().timeIntervalSince(started)
print(String(format: "trained in %.0f s · training accuracy %.3f · validation accuracy %.3f", trainSecs, 1 - model.trainingMetrics.classificationError, 1 - model.validationMetrics.classificationError))

let meta = MLModelMetadata(author: "MOTHER:001 team", shortDescription: "Keyword spotting for SOS words (kapadandi, bachao, help me). Trained on synthetic TTS voices + synthetic noise. Not validated on real voices yet.", license: "MIT (model); training data generated on device from system voices", version: "1.0")
let mlmodelURL = out.appendingPathComponent("MotherKWS.mlmodel")
try model.write(to: mlmodelURL, metadata: meta)

// Per-file prediction over held-out voices, grouped by condition (from the file name: <voice>_<cond>_<n>.wav)
let fm = FileManager.default
var files: [URL] = []; var labels: [String] = []
for cls in try fm.contentsOfDirectory(atPath: test.path) where !cls.hasPrefix(".") {
  for f in try fm.contentsOfDirectory(atPath: test.appendingPathComponent(cls).path) where f.hasSuffix(".wav") {
    files.append(test.appendingPathComponent(cls).appendingPathComponent(f)); labels.append(cls)
  }
}
let preds = try model.predictions(from: files)
let keywords: Set<String> = ["sos_word", "kapadandi", "bachao", "help_me"]
var byCond: [String: (hit: Int, n: Int)] = [:]
var perClass: [String: (hit: Int, n: Int)] = [:]
var falseAccepts = 0, negatives = 0
var confusion: [String: [String: Int]] = [:]
for (i, url) in files.enumerated() {
  let truth = labels[i], pred = String(describing: preds[i])
  confusion[truth, default: [:]][pred, default: 0] += 1
  let parts = url.deletingPathExtension().lastPathComponent.split(separator: "_")
  let cond = parts.count >= 2 ? String(parts[parts.count - 2]) : "other"
  if keywords.contains(truth) {
    // keyword recall: any keyword class counts as "detected" for the SOS signal; exact class for per-class recall
    let detected = keywords.contains(pred)
    byCond[cond, default: (0, 0)].n += 1; if detected { byCond[cond]!.hit += 1 }
    perClass[truth, default: (0, 0)].n += 1; if pred == truth { perClass[truth]!.hit += 1 }
  } else {
    negatives += 1; if keywords.contains(pred) { falseAccepts += 1 }
  }
}
func pct(_ x: (hit: Int, n: Int)) -> Double { x.n == 0 ? 0 : Double(x.hit) / Double(x.n) }
let report: [String: Any] = [
  "model": "MotherKWS 1.0", "trainedAt": ISO8601DateFormatter().string(from: Date()), "trainSeconds": Int(trainSecs),
  "trainingAccuracy": 1 - model.trainingMetrics.classificationError, "validationAccuracy": 1 - model.validationMetrics.classificationError,
  "heldOutVoices": ["Rishi", "Moira", "Tessa", "Vani"],
  "keywordRecallByCondition": byCond.mapValues { pct($0) }, "keywordCountsByCondition": byCond.mapValues { ["hit": $0.hit, "n": $0.n] },
  "exactClassRecall": perClass.mapValues { pct($0) },
  "falseAcceptRateOnNegativeClips": negatives == 0 ? 0 : Double(falseAccepts) / Double(negatives), "negativeClips": negatives, "falseAccepts": falseAccepts,
  "confusion": confusion,
]
try JSONSerialization.data(withJSONObject: report, options: [.prettyPrinted, .sortedKeys]).write(to: out.appendingPathComponent("eval.json"))
print(String(data: try JSONSerialization.data(withJSONObject: report, options: [.prettyPrinted, .sortedKeys]), encoding: .utf8)!)
