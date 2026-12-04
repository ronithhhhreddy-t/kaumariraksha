// Apple MapKit services for the iPhone map: place search, points of interest and directions, answered by Apple Maps
// on the device (no API key, nothing goes through our servers). Every answer is real MapKit data; nothing is filled in.
//   • mapSearch     MKLocalSearch (natural-language query near a point)
//   • mapPOIs       MKLocalPointsOfInterestRequest (categories around a point)
//   • mapDirections MKDirections (drive / walk / cycle / transit; alternatives; avoid tolls / highways; depart / arrive)
//     Stops are chained as legs (MapKit takes one origin and one destination per request).
//     Transit: if Apple gives no transit route here, we ask for the transit ETA only and say so (etaOnly = true).
// Traffic: Apple's documentation says only "The expected travel time, in seconds" — it does not say whether that time
// includes live traffic, so the JS side labels these times as "Apple Maps estimate", never as live traffic.
import Foundation
import MapKit

enum MapKitServices {
  private static let categoryMap: [String: MKPointOfInterestCategory] = [
    "police": .police, "hospital": .hospital, "pharmacy": .pharmacy, "restaurant": .restaurant, "cafe": .cafe,
    "cinema": .movieTheater, "transit": .publicTransport, "park": .park, "store": .store, "fire": .fireStation,
    "hotel": .hotel, "atm": .atm, "bank": .bank, "gas": .gasStation, "parking": .parking, "school": .school,
    "university": .university, "library": .library, "museum": .museum, "nightlife": .nightlife, "fitness": .fitnessCenter,
  ]
  private static func categoryName(_ c: MKPointOfInterestCategory?) -> String? {
    guard let c else { return nil }
    return categoryMap.first(where: { $0.value == c })?.key ?? c.rawValue.replacingOccurrences(of: "MKPOICategory", with: "").lowercased()
  }

  private static func place(_ item: MKMapItem, from center: CLLocation?) -> [String: Any] {
    let coord = item.placemark.coordinate
    let loc = CLLocation(latitude: coord.latitude, longitude: coord.longitude)
    var appleId: String? = nil
    if #available(iOS 18.0, *) { appleId = item.identifier?.rawValue }
    var out: [String: Any] = [
      "id": appleId ?? "\(item.name ?? "place")@\(String(format: "%.5f,%.5f", coord.latitude, coord.longitude))",
      "name": item.name ?? "",
      "address": item.placemark.title ?? "",
      "lat": coord.latitude, "lng": coord.longitude,
    ]
    if let p = item.phoneNumber, !p.isEmpty { out["phone"] = p }
    if let u = item.url?.absoluteString { out["url"] = u }
    if let c = categoryName(item.pointOfInterestCategory) { out["category"] = c }
    if let tz = item.timeZone?.identifier { out["timeZone"] = tz }
    if let center { out["distanceM"] = center.distance(from: loc) }
    return out
  }

  private static func reason(_ error: Error) -> String {
    let ns = error as NSError
    if ns.domain == MKErrorDomain, let code = MKError.Code(rawValue: UInt(ns.code)) {
      switch code {
      case .directionsNotFound, .placemarkNotFound: return "no_route"
      case .loadingThrottled: return "rate_limited"
      case .serverFailure, .unknown: return "unavailable"
      default: return "unavailable"
      }
    }
    return ns.domain == NSURLErrorDomain ? "unavailable" : "unavailable"
  }

  static func search(query: String, lat: Double, lng: Double, radiusM: Double, limit: Int) async -> [String: Any] {
    let center = CLLocationCoordinate2D(latitude: lat, longitude: lng)
    let req = MKLocalSearch.Request()
    req.naturalLanguageQuery = query
    req.region = MKCoordinateRegion(center: center, latitudinalMeters: radiusM * 2, longitudinalMeters: radiusM * 2)
    req.resultTypes = [.pointOfInterest, .address]
    do {
      let res = try await MKLocalSearch(request: req).start()
      let here = CLLocation(latitude: lat, longitude: lng)
      return ["ok": true, "provider": "apple", "places": res.mapItems.prefix(limit).map { place($0, from: here) }, "fetchedAt": Date().timeIntervalSince1970 * 1000]
    } catch {
      return ["ok": false, "reason": reason(error)]
    }
  }

  static func pois(lat: Double, lng: Double, radiusM: Double, categories: [String], limit: Int) async -> [String: Any] {
    let center = CLLocationCoordinate2D(latitude: lat, longitude: lng)
    let radius = min(radiusM, MKLocalPointsOfInterestRequest.maxRadius)
    let req = MKLocalPointsOfInterestRequest(center: center, radius: radius)
    let cats = categories.compactMap { categoryMap[$0] }
    if !cats.isEmpty { req.pointOfInterestFilter = MKPointOfInterestFilter(including: cats) }
    do {
      let res = try await MKLocalSearch(request: req).start()
      let here = CLLocation(latitude: lat, longitude: lng)
      let places = res.mapItems.map { place($0, from: here) }.sorted { (($0["distanceM"] as? Double) ?? 0) < (($1["distanceM"] as? Double) ?? 0) }
      return ["ok": true, "provider": "apple", "places": Array(places.prefix(limit)), "fetchedAt": Date().timeIntervalSince1970 * 1000, "radiusM": radius]
    } catch {
      return ["ok": false, "reason": reason(error)]
    }
  }

  private static func coords(_ pl: MKPolyline, maxPoints: Int = 1500) -> [[String: Double]] {
    let n = pl.pointCount
    guard n > 0 else { return [] }
    var buf = [CLLocationCoordinate2D](repeating: kCLLocationCoordinate2DInvalid, count: n)
    pl.getCoordinates(&buf, range: NSRange(location: 0, length: n))
    let step = max(1, Int((Double(n) / Double(maxPoints)).rounded(.up)))
    var out: [[String: Double]] = []
    var i = 0
    while i < n { out.append(["lat": buf[i].latitude, "lng": buf[i].longitude]); i += step }
    if (n - 1) % step != 0 { out.append(["lat": buf[n - 1].latitude, "lng": buf[n - 1].longitude]) }
    return out
  }

  private static func item(_ p: [String: Any]?) -> MKMapItem? {
    guard let p, let lat = p["lat"] as? Double, let lng = p["lng"] as? Double else { return nil }
    return MKMapItem(placemark: MKPlacemark(coordinate: CLLocationCoordinate2D(latitude: lat, longitude: lng)))
  }

  private static func transport(_ mode: String) -> MKDirectionsTransportType {
    switch mode { case "walk": return .walking; case "bike": return .cycling; case "transit": return .transit; default: return .automobile }
  }

  private static func routeDict(_ r: MKRoute) -> [String: Any] {
    let steps: [[String: Any]] = r.steps.compactMap { s in
      guard s.distance > 0 || !s.instructions.isEmpty else { return nil }
      var d: [String: Any] = ["instruction": s.instructions, "distanceM": s.distance, "durationS": 0, "name": ""]
      if s.polyline.pointCount > 0 { let c = s.polyline.points()[0].coordinate; d["lat"] = c.latitude; d["lng"] = c.longitude }
      if let n = s.notice { d["notice"] = n }
      return d
    }
    return [
      "distanceM": r.distance, "durationS": r.expectedTravelTime, "summary": r.name, "geometry": coords(r.polyline), "steps": steps,
      "advisories": r.advisoryNotices, "hasTolls": r.hasTolls, "hasHighways": r.hasHighways,
    ]
  }

  /// One leg. Returns the routes MapKit gave, or a reason.
  private static func leg(from: MKMapItem, to: MKMapItem, mode: String, alternatives: Bool, req0: [String: Any]) async -> (routes: [MKRoute], etaOnly: [String: Any]?, reason: String?) {
    let req = MKDirections.Request()
    req.source = from; req.destination = to
    req.transportType = transport(mode)
    req.requestsAlternateRoutes = alternatives
    let avoid = (req0["avoid"] as? [String]) ?? []
    if avoid.contains("tolls") { req.tollPreference = .avoid }
    if avoid.contains("highways") { req.highwayPreference = .avoid }
    if let ms = req0["departAt"] as? Double { req.departureDate = Date(timeIntervalSince1970: ms / 1000) }
    if let ms = req0["arriveBy"] as? Double { req.arrivalDate = Date(timeIntervalSince1970: ms / 1000) }
    do {
      let res = try await MKDirections(request: req).calculate()
      return (res.routes, nil, res.routes.isEmpty ? "no_route" : nil)
    } catch {
      if mode == "transit" {
        // Apple often has a transit time but no transit route for third-party apps: ask for the time only.
        do {
          let eta = try await MKDirections(request: req).calculateETA()
          return ([], ["distanceM": eta.distance, "durationS": eta.expectedTravelTime, "summary": "", "geometry": [], "steps": [], "etaOnly": true], nil)
        } catch { return ([], nil, "unsupported_mode") }
      }
      return ([], nil, reason(error))
    }
  }

  static func directions(_ r: [String: Any]) async -> [String: Any] {
    let mode = (r["mode"] as? String) ?? "drive"
    let stops = [r["from"] as? [String: Any]] + ((r["via"] as? [[String: Any]]) ?? []).map { Optional($0) } + [r["to"] as? [String: Any]]
    let items = stops.compactMap { item($0) }
    guard items.count == stops.count, items.count >= 2 else { return ["ok": false, "reason": "bad_request"] }
    let now = Date().timeIntervalSince1970 * 1000
    if items.count == 2 {
      let (routes, eta, why) = await leg(from: items[0], to: items[1], mode: mode, alternatives: (r["alternatives"] as? Bool) ?? true, req0: r)
      if let why { return ["ok": false, "reason": why] }
      if let eta { return ["ok": true, "provider": "apple", "traffic": "unstated", "routes": [eta], "fetchedAt": now] }
      return ["ok": true, "provider": "apple", "traffic": "unstated", "routes": routes.map(routeDict), "fetchedAt": now]
    }
    // stops: chain the legs (no alternatives across several legs; no transit with stops)
    if mode == "transit" { return ["ok": false, "reason": "unsupported_mode"] }
    var dist = 0.0, time = 0.0
    var geometry: [[String: Double]] = [], steps: [[String: Any]] = [], advisories: [String] = [], names: [String] = []
    var tolls = false, highways = false
    for i in 0..<(items.count - 1) {
      let (routes, _, why) = await leg(from: items[i], to: items[i + 1], mode: mode, alternatives: false, req0: r)
      if let why { return ["ok": false, "reason": why] }
      guard let best = routes.first else { return ["ok": false, "reason": "no_route"] }
      let d = routeDict(best)
      dist += best.distance; time += best.expectedTravelTime
      geometry += (d["geometry"] as? [[String: Double]]) ?? []
      steps += (d["steps"] as? [[String: Any]]) ?? []
      advisories += best.advisoryNotices; names.append(best.name)
      tolls = tolls || best.hasTolls; highways = highways || best.hasHighways
    }
    let route: [String: Any] = ["distanceM": dist, "durationS": time, "summary": names.filter { !$0.isEmpty }.joined(separator: " · "), "geometry": geometry, "steps": steps, "advisories": advisories, "hasTolls": tolls, "hasHighways": highways]
    return ["ok": true, "provider": "apple", "traffic": "unstated", "routes": [route], "fetchedAt": now]
  }
}
