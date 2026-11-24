// Runs the shared JSON test vectors generated from the TypeScript core (npm run vectors) against WatchCore.
import XCTest
@testable import WatchCore

final class WatchCoreTests: XCTestCase {
  let vectors = URL(fileURLWithPath: #filePath).deletingLastPathComponent().appendingPathComponent("../../../../packages/core/test-vectors").standardized

  func load<T: Decodable>(_ name: String, as: T.Type) throws -> T {
    try JSONDecoder().decode(T.self, from: Data(contentsOf: vectors.appendingPathComponent(name)))
  }

  struct FusionCase: Decodable { let name: String; let input: FusionInput; let expect: Expect
    struct Expect: Decodable { let decision: String; let kind: String; let signals: Int; let sound: Bool; let physio: Bool } }
  func testFusionVectors() throws {
    let cases = try load("fusion.json", as: [FusionCase].self)
    XCTAssertGreaterThan(cases.count, 10)
    for c in cases {
      let r = FusionEngine.evaluate(c.input, date: Date(timeIntervalSince1970: 1_764_000_000)) // a fixed time; every vector sets night explicitly where it matters
      XCTAssertEqual(r.decision.rawValue, c.expect.decision, c.name)
      XCTAssertEqual(r.kind.rawValue, c.expect.kind, c.name)
      XCTAssertEqual(r.signals, c.expect.signals, c.name)
      XCTAssertEqual(r.sound, c.expect.sound, c.name)
      XCTAssertEqual(r.physio, c.expect.physio, c.name)
    }
  }

  struct SmsCase: Decodable { let input: In; let expect: Ex
    struct In: Decodable { let name: String; let fix: SosFix?; let battery: Double?; let kind: String; let demo: Bool; let hour: Int; let minute: Int }
    struct Ex: Decodable { let text: String; let segments: Int; let encoding: String } }
  func testSmsVectors() throws {
    for c in try load("sms.json", as: [SmsCase].self) {
      let s = SosMessageBuilder.build(name: c.input.name, fix: c.input.fix, battery: c.input.battery, hour: c.input.hour, minute: c.input.minute, kind: IncidentKind(rawValue: c.input.kind)!, demo: c.input.demo)
      XCTAssertEqual(s, c.expect.text)
      XCTAssertEqual(SosMessageBuilder.segments(s).segments, c.expect.segments)
      XCTAssertEqual(SosMessageBuilder.segments(s).encoding, c.expect.encoding)
    }
  }

  struct PinVec: Decodable { let password: String; let salt: String; let iterations: Int; let length: Int; let expect: String }
  func testPbkdf2MatchesTypeScript() throws {
    for v in try load("pbkdf2.json", as: [PinVec].self) {
      XCTAssertEqual(PinVerifier.pbkdf2(v.password, salt: Data(base64Encoded: v.salt)!, iterations: v.iterations, length: v.length).base64EncodedString(), v.expect)
      let rec = PinRecord(salt: v.salt, verifySalt: v.salt, hash: v.expect, iterations: v.iterations)
      XCTAssertTrue(PinVerifier.check(v.password, rec))
      XCTAssertFalse(PinVerifier.check("0000", rec))
    }
  }

  struct Pins: Decodable { let throttle: [T]; struct T: Decodable { let fails: Int; let lockedMs: Double } }
  func testThrottleAndDuress() throws {
    for t in try load("pins.json", as: Pins.self).throttle {
      var g = PinGuard()
      for _ in 0..<t.fails { g = PinVerifier.recordFailure(g, now: 0) }
      XCTAssertEqual(PinVerifier.lockedFor(g, now: 0), t.lockedMs, "fails \(t.fails)")
    }
    let v = try load("pbkdf2.json", as: [PinVec].self)[0]
    let real = PinRecord(salt: v.salt, verifySalt: v.salt, hash: v.expect, iterations: v.iterations)
    let duressHash = PinVerifier.pbkdf2("7391", salt: Data(base64Encoded: v.salt)!, iterations: 1000).base64EncodedString()
    let duress = PinRecord(salt: v.salt, verifySalt: v.salt, hash: duressHash, iterations: 1000)
    let locked = PinGuard(fails: 7, until: 100_000)
    XCTAssertEqual(PinVerifier.verify("4826", real: real, duress: duress, guard: locked, now: 50).0, .locked)
    XCTAssertEqual(PinVerifier.verify("7391", real: real, duress: duress, guard: locked, now: 50).0, .duress, "SOS PIN never locks out")
    XCTAssertEqual(PinVerifier.verify("4826", real: real, duress: duress, guard: PinGuard(), now: 0).0, .real)
  }

  struct Ladder: Decodable { let contacts: [LadderContact]; let interval: Double; let schedule: [S]; let ticks: [T]
    struct S: Decodable { let at: Double; let name: String }; struct T: Decodable { let t: Double; let index: Int } }
  func testLadder() throws {
    let l = try load("ladder.json", as: Ladder.self)
    let s = LadderTimer.schedule(l.contacts, startedAt: 0, interval: l.interval)
    XCTAssertEqual(s.map(\.name), l.schedule.map(\.name))
    var st = LadderTimer.start(0)
    for t in l.ticks { st = LadderTimer.tick(st, contacts: l.contacts, now: t.t, interval: l.interval); XCTAssertEqual(st.index, t.index, "t=\(t.t)") }
  }
}
