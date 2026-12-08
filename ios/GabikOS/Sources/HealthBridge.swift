import Foundation
import HealthKit

/// The reason this app exists as an app.
///
/// Safari gives a web page no access to HealthKit at all, so the web version
/// has to go the long way round: a Shortcut you build by hand, a key, a URL,
/// and a tap every morning. A native app just asks.
///
/// Everything here is read-only — `toShare` is empty, and nothing is ever
/// written back to Health.
@MainActor
final class HealthBridge {
    static let shared = HealthBridge()
    private let store = HKHealthStore()
    private(set) var hasBeenAsked = false

    var isAvailable: Bool { HKHealthStore.isHealthDataAvailable() }

    private var readTypes: Set<HKObjectType> {
        var types = Set<HKObjectType>()
        for id in [HKQuantityTypeIdentifier.stepCount, .bodyMass, .restingHeartRate,
                   .activeEnergyBurned, .appleExerciseTime] {
            if let t = HKObjectType.quantityType(forIdentifier: id) { types.insert(t) }
        }
        if let t = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) { types.insert(t) }
        return types
    }

    func requestAccess() async throws -> Bool {
        guard isAvailable else { return false }
        try await withCheckedThrowingContinuation { (c: CheckedContinuation<Void, Error>) in
            store.requestAuthorization(toShare: [], read: readTypes) { _, error in
                if let error { c.resume(throwing: error) } else { c.resume() }
            }
        }
        hasBeenAsked = true
        // Health never tells an app which reads were allowed — that is by
        // design, so an app cannot learn what you declined. Whether anything
        // was granted shows up as data, or its absence, in the next read.
        return true
    }

    // MARK: - Reading

    /// One entry per day, in the shape `normalizeSample()` in the web app
    /// already understands: date, steps, sleepMinutes, bedtime, wake,
    /// restingHr, weight, activeEnergy, exerciseMinutes.
    func read(days: Int) async throws -> [[String: Any]] {
        guard isAvailable else { return [] }
        let cal = Calendar.current
        let end = cal.startOfDay(for: Date()).addingTimeInterval(24 * 3600)
        guard let start = cal.date(byAdding: .day, value: -days, to: cal.startOfDay(for: Date()))
        else { return [] }

        async let steps    = dailyTotals(.stepCount, unit: .count(), from: start, to: end)
        async let energy   = dailyTotals(.activeEnergyBurned, unit: .kilocalorie(), from: start, to: end)
        async let exercise = dailyTotals(.appleExerciseTime, unit: .minute(), from: start, to: end)
        async let weight   = dailyAverages(.bodyMass, unit: .gramUnit(with: .kilo), from: start, to: end)
        async let resting  = dailyAverages(.restingHeartRate,
                                           unit: HKUnit.count().unitDivided(by: .minute()),
                                           from: start, to: end)
        async let nights   = sleepByMorning(from: start.addingTimeInterval(-12 * 3600), to: end)

        let (st, en, ex, kg, hr, sleep) = try await (steps, energy, exercise, weight, resting, nights)

        var out: [[String: Any]] = []
        let stamp = Int(Date().timeIntervalSince1970 * 1000)
        var day = cal.startOfDay(for: start)
        while day < end {
            let key = Self.isoDay.string(from: day)
            var row: [String: Any] = ["date": key, "at": stamp]
            if let v = st[key], v > 0 { row["steps"] = Int(v.rounded()) }
            if let v = en[key], v > 0 { row["activeEnergy"] = Int(v.rounded()) }
            if let v = ex[key], v > 0 { row["exerciseMinutes"] = Int(v.rounded()) }
            if let v = kg[key], v > 0 { row["weight"] = (v * 10).rounded() / 10 }
            if let v = hr[key], v > 0 { row["restingHr"] = Int(v.rounded()) }
            if let n = sleep[key] {
                row["sleepMinutes"] = n.minutes
                row["bedtime"] = Self.clock.string(from: n.start)
                row["wake"] = Self.clock.string(from: n.end)
            }
            if row.count > 2 { out.append(row) }       // more than date and stamp
            day = cal.date(byAdding: .day, value: 1, to: day) ?? end
        }
        return out
    }

    /// Summed per calendar day — steps, calories, exercise minutes.
    private func dailyTotals(_ id: HKQuantityTypeIdentifier, unit: HKUnit,
                             from: Date, to: Date) async throws -> [String: Double] {
        try await collect(id, unit: unit, options: .cumulativeSum, from: from, to: to) {
            $0.sumQuantity()?.doubleValue(for: unit)
        }
    }

    /// Averaged per calendar day — weight, resting heart rate.
    private func dailyAverages(_ id: HKQuantityTypeIdentifier, unit: HKUnit,
                               from: Date, to: Date) async throws -> [String: Double] {
        try await collect(id, unit: unit, options: .discreteAverage, from: from, to: to) {
            $0.averageQuantity()?.doubleValue(for: unit)
        }
    }

    private func collect(_ id: HKQuantityTypeIdentifier, unit: HKUnit,
                         options: HKStatisticsOptions, from: Date, to: Date,
                         pick: @escaping (HKStatistics) -> Double?) async throws -> [String: Double] {
        guard let type = HKObjectType.quantityType(forIdentifier: id) else { return [:] }
        let cal = Calendar.current
        let anchor = cal.startOfDay(for: from)

        return try await withCheckedThrowingContinuation { c in
            let query = HKStatisticsCollectionQuery(
                quantityType: type,
                quantitySamplePredicate: HKQuery.predicateForSamples(withStart: from, end: to,
                                                                     options: .strictStartDate),
                options: options,
                anchorDate: anchor,
                intervalComponents: DateComponents(day: 1))
            query.initialResultsHandler = { _, results, error in
                if let error {
                    // A type the person declined reads as "no data", not as a failure.
                    if (error as NSError).code == HKError.errorAuthorizationDenied.rawValue {
                        return c.resume(returning: [:])
                    }
                    return c.resume(throwing: error)
                }
                var out: [String: Double] = [:]
                results?.enumerateStatistics(from: anchor, to: to) { stat, _ in
                    if let v = pick(stat) { out[Self.isoDay.string(from: stat.startDate)] = v }
                }
                c.resume(returning: out)
            }
            store.execute(query)
        }
    }

    struct Night { let start: Date; let end: Date; let minutes: Int }

    /// A night belongs to the morning you woke up on, which is how the web
    /// app files it too — the bedtime field there is "the evening before
    /// this day". Naps are left out by taking only the longest block of
    /// sleep that ends on each morning.
    private func sleepByMorning(from: Date, to: Date) async throws -> [String: Night] {
        guard let type = HKObjectType.categoryType(forIdentifier: .sleepAnalysis) else { return [:] }
        // Raw values rather than the enum: Apple renamed case 1 from `asleep`
        // to `asleepUnspecified` in iOS 16 and split sleep into stages, so
        // naming either one picks a side. The numbers did not change.
        //   0 in bed · 1 asleep · 2 awake · 3 core · 4 deep · 5 REM
        let asleep: Set<Int> = [1, 3, 4, 5]

        let samples: [HKCategorySample] = try await withCheckedThrowingContinuation { c in
            let q = HKSampleQuery(
                sampleType: type,
                predicate: HKQuery.predicateForSamples(withStart: from, end: to, options: []),
                limit: HKObjectQueryNoLimit,
                sortDescriptors: [NSSortDescriptor(key: HKSampleSortIdentifierStartDate, ascending: true)]
            ) { _, results, error in
                if let error {
                    if (error as NSError).code == HKError.errorAuthorizationDenied.rawValue {
                        return c.resume(returning: [])
                    }
                    return c.resume(throwing: error)
                }
                c.resume(returning: (results as? [HKCategorySample]) ?? [])
            }
            store.execute(q)
        }

        // Blocks, split on a gap of more than three hours. The gap is measured
        // against the furthest point slept to so far rather than the previous
        // sample's end: samples from two sources overlap, and one lying wholly
        // inside another must not read as a gap.
        var blocks: [[HKCategorySample]] = []
        var reach = Date.distantPast
        for s in samples where asleep.contains(s.value) {
            if !blocks.isEmpty, s.startDate.timeIntervalSince(reach) <= 3 * 3600 {
                blocks[blocks.count - 1].append(s)
                reach = max(reach, s.endDate)
            } else {
                blocks.append([s])
                reach = s.endDate
            }
        }

        var best: [String: Night] = [:]
        for block in blocks {
            // A Watch and a sleep app recording the same night overlap almost
            // completely, and plenty of people have both. Added up, that is
            // twice the sleep — fifteen hours for a normal night. Merge the
            // intervals before measuring them.
            var merged: [(start: Date, end: Date)] = []
            for s in block {
                if let last = merged.last, s.startDate <= last.end {
                    merged[merged.count - 1].end = max(last.end, s.endDate)
                } else {
                    merged.append((start: s.startDate, end: s.endDate))
                }
            }
            let minutes = Int(merged.reduce(0) { $0 + $1.end.timeIntervalSince($1.start) } / 60)
            guard minutes > 0, let bed = merged.first?.start, let wake = merged.last?.end else { continue }
            let key = Self.isoDay.string(from: wake)
            if let existing = best[key], existing.minutes >= minutes { continue }
            best[key] = Night(start: bed, end: wake, minutes: minutes)
        }
        return best
    }

    private static let isoDay: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "yyyy-MM-dd"
        return f
    }()

    private static let clock: DateFormatter = {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.dateFormat = "HH:mm"
        return f
    }()
}
