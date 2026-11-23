import SwiftUI

/// Entry from the bundled dictionaries (dict_it.json / dict_es.json).
/// Each file maps a lowercased word form to `[meanings]` or `[lemma, meanings]`.
struct WordEntry {
    let lemma: String?      // base form, e.g. "vivere" for "vivono"
    let meanings: [String]  // 3–4 English meanings, notes in parentheses
}

enum WordDictionary {
    private static let italian = load("dict_it")
    private static let spanish = load("dict_es")

    private static func load(_ name: String) -> [String: [String]] {
        guard let url = Bundle.main.url(forResource: name, withExtension: "json"),
              let data = try? Data(contentsOf: url),
              let dict = try? JSONDecoder().decode([String: [String]].self, from: data) else { return [:] }
        return dict
    }

    static func lookup(_ word: String, in language: Language) -> WordEntry? {
        let dict = language == .italian ? italian : spanish
        guard let values = dict[word.lowercased()], let meanings = values.last else { return nil }
        return WordEntry(lemma: values.count > 1 ? values[0] : nil,
                         meanings: splitMeanings(meanings))
    }

    /// Splits "to live, to dwell (in a place), to be alive" on commas outside parentheses.
    private static func splitMeanings(_ text: String) -> [String] {
        var parts: [String] = []
        var current = ""
        var depth = 0
        for ch in text {
            if ch == "(" { depth += 1 }
            if ch == ")" { depth = max(0, depth - 1) }
            if (ch == "," || ch == ";") && depth == 0 {
                parts.append(current.trimmingCharacters(in: .whitespaces))
                current = ""
            } else {
                current.append(ch)
            }
        }
        parts.append(current.trimmingCharacters(in: .whitespaces))
        return parts.filter { !$0.isEmpty }
    }
}

/// The word the user tapped, shown in the translation sheet.
struct WordSelection: Identifiable, Equatable {
    let index: Int      // position of the word in the text, used for highlighting
    let word: String
    var id: Int { index }
}

/// Text in which every word is a link; tapping one selects it.
struct TappableText: View {
    let text: String
    @Binding var selection: WordSelection?

    private static let scheme = "stoico-word"

    private var words: [Range<String.Index>] {
        text.ranges(of: /\p{L}+/)
    }

    private var attributed: AttributedString {
        var result = AttributedString(text)
        for (i, range) in words.enumerated() {
            guard let r = Range(range, in: result) else { continue }
            result[r].link = URL(string: "\(Self.scheme)://\(i)")
            if selection?.index == i {
                result[r].backgroundColor = Theme.accent.opacity(0.22)
            }
        }
        return result
    }

    var body: some View {
        Text(attributed)
            // Links take the tint color; keep the words looking like normal text.
            .tint(Theme.ink)
            .environment(\.openURL, OpenURLAction { url in
                guard url.scheme == Self.scheme,
                      let i = url.host().flatMap(Int.init), words.indices.contains(i) else {
                    return .systemAction
                }
                selection = WordSelection(index: i, word: String(text[words[i]]))
                return .handled
            })
    }
}

/// Small dict.cc-style card: the word, its base form, and a few English meanings.
struct WordTranslationView: View {
    let selection: WordSelection
    let language: Language

    var body: some View {
        let entry = WordDictionary.lookup(selection.word, in: language)
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .firstTextBaseline, spacing: 8) {
                    Text(selection.word)
                        .font(Theme.serif(24, relativeTo: .title2).weight(.semibold))
                        .foregroundStyle(Theme.ink)
                    if let lemma = entry?.lemma {
                        Text("→ \(lemma)")
                            .font(Theme.serif(17, relativeTo: .body).italic())
                            .foregroundStyle(Theme.muted)
                    }
                }

                if let entry {
                    ForEach(Array(entry.meanings.enumerated()), id: \.offset) { _, meaning in
                        Text(meaning)
                            .font(Theme.serif(17, relativeTo: .body))
                            .foregroundStyle(Theme.ink)
                            .frame(maxWidth: .infinity, alignment: .leading)
                            .padding(.vertical, 2)
                        Rectangle().fill(Theme.line).frame(height: 1)
                    }
                } else {
                    Text("No translation found.")
                        .font(.footnote)
                        .foregroundStyle(Theme.muted)
                }
            }
            .padding(22)
        }
        .background(Theme.background)
    }
}
