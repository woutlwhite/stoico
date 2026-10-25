import Foundation

struct StoicText: Codable, Identifiable {
    let day: Int
    let source: String      // e.g. "Seneca · Dell'ira, libro I, XXI"
    let translator: String  // e.g. "trad. Aubrey Stewart, 1889"
    let it: String          // Italian
    let en: String          // modern English
    let original: String    // public-domain English wording

    var id: Int { day }

    /// "Seneca", "Marco Aurelio" or "Epitteto"
    var author: String {
        source.components(separatedBy: " · ").first ?? source
    }

    /// Short first sentence of the Italian text, for notifications.
    var excerpt: String {
        let text = it.trimmingCharacters(in: .whitespacesAndNewlines)
        var end = text.endIndex
        let terminators: [Character] = [".", "?", "!"]
        var i = text.startIndex
        while i < text.endIndex {
            if terminators.contains(text[i]) {
                end = text.index(after: i)
                break
            }
            i = text.index(after: i)
        }
        var sentence = String(text[text.startIndex..<end])
        let limit = 150
        if sentence.count > limit {
            let cut = sentence.prefix(limit)
            if let lastSpace = cut.lastIndex(of: " ") {
                sentence = String(cut[cut.startIndex..<lastSpace]) + "…"
            } else {
                sentence = String(cut) + "…"
            }
        }
        return sentence
    }
}

enum TextStore {
    static let all: [StoicText] = {
        guard let url = Bundle.main.url(forResource: "texts", withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let items = try? JSONDecoder().decode([StoicText].self, from: data),
              !items.isEmpty else {
            return [StoicText(day: 1, source: "Stoico", translator: "",
                              it: "Testi non trovati: aggiungi texts.json al progetto.",
                              en: "Texts not found: add texts.json to the app target.",
                              original: "")]
        }
        return items.sorted { $0.day < $1.day }
    }()

    /// Same rule as the web app: days since 1 Jan 2026 (local time), modulo the number of texts.
    static func index(for date: Date) -> Int {
        let cal = Calendar.current
        guard let start = cal.date(from: DateComponents(year: 2026, month: 1, day: 1)) else { return 0 }
        let days = cal.dateComponents([.day], from: start, to: cal.startOfDay(for: date)).day ?? 0
        let n = all.count
        return ((days % n) + n) % n
    }

    static func text(for date: Date) -> StoicText {
        all[index(for: date)]
    }
}
