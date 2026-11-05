import Foundation

/// The language the daily text is shown in (the English block is always English).
enum Language: String, CaseIterable, Identifiable {
    case italian = "it"
    case spanish = "es"

    var id: String { rawValue }

    /// Name of the language in the language itself.
    var name: String {
        switch self {
        case .italian: "Italiano"
        case .spanish: "Español"
        }
    }

    var showEnglish: String {
        switch self {
        case .italian: "Mostra inglese"
        case .spanish: "Mostrar inglés"
        }
    }

    var hideEnglish: String {
        switch self {
        case .italian: "Nascondi inglese"
        case .spanish: "Ocultar inglés"
        }
    }

    var footer: String {
        switch self {
        case .italian: "Un testo al giorno · testi in pubblico dominio"
        case .spanish: "Un texto al día · textos de dominio público"
        }
    }

    /// Header date. Italian is capitalized like the web app ("Giovedì 5 Novembre");
    /// Spanish keeps its usual lowercase month ("Jueves, 5 de noviembre").
    func headerDate(_ date: Date) -> String {
        switch self {
        case .italian:
            return date.formatted(.dateTime.weekday(.wide).day().month(.wide)
                .locale(Locale(identifier: "it_IT"))).capitalized
        case .spanish:
            let text = date.formatted(.dateTime.weekday(.wide).day().month(.wide)
                .locale(Locale(identifier: "es_ES")))
            return text.prefix(1).uppercased() + text.dropFirst()
        }
    }
}

struct StoicText: Codable, Identifiable {
    let day: Int
    let source: String      // e.g. "Seneca · Dell'ira, libro I, XXI"
    let translator: String  // e.g. "trad. Aubrey Stewart, 1889"
    let it: String          // Italian
    let es: String          // Spanish
    let en: String          // modern English
    let original: String    // public-domain English wording
    let meaning: String?    // short plain-English explanation of the idea

    var id: Int { day }

    /// Italian source names and their Spanish equivalents, used by `source(in:)`.
    private static let spanishNames: [(String, String)] = [
        ("Seneca", "Séneca"),
        ("Epitteto", "Epicteto"),
        ("Meditazioni", "Meditaciones"),
        ("Manuale", "Manual"),
        ("Dell'ira", "Sobre la ira"),
        ("Della vita felice", "Sobre la vida feliz"),
        ("Della brevità della vita", "Sobre la brevedad de la vida"),
        ("Della fermezza del saggio", "Sobre la firmeza del sabio"),
        ("Della tranquillità dell'animo", "Sobre la tranquilidad del ánimo"),
        ("Della provvidenza", "Sobre la providencia"),
        ("Dell'ozio", "Sobre el ocio"),
        ("Della clemenza", "Sobre la clemencia"),
        ("Consolazione a Elvia", "Consolación a Helvia"),
        ("Consolazione a Marcia", "Consolación a Marcia"),
        ("Consolazione a Polibio", "Consolación a Polibio"),
    ]

    func text(in language: Language) -> String {
        switch language {
        case .italian: it
        case .spanish: es
        }
    }

    /// e.g. "Séneca · Sobre la ira, libro I, XXI" in Spanish.
    func source(in language: Language) -> String {
        guard language == .spanish else { return source }
        var result = source
        for (italian, spanish) in Self.spanishNames {
            result = result.replacingOccurrences(of: italian, with: spanish)
        }
        return result
    }

    /// "Seneca", "Marco Aurelio" or "Epitteto" (in Spanish "Séneca", "Marco Aurelio", "Epicteto")
    func author(in language: Language) -> String {
        let s = source(in: language)
        return s.components(separatedBy: " · ").first ?? s
    }

    /// Short first sentence of the text, for notifications.
    func excerpt(in language: Language) -> String {
        let text = text(in: language).trimmingCharacters(in: .whitespacesAndNewlines)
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
                              es: "No se han encontrado los textos: añade texts.json al proyecto.",
                              en: "Texts not found: add texts.json to the app target.",
                              original: "", meaning: nil)]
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
