import SwiftUI
import SwiftData

/// A word saved from the daily text, stored on the phone with SwiftData.
@Model
final class VocabularyWord {
    var word: String                  // as it appears in the text, e.g. "abbattono"
    var languageCode: String          // `Language.rawValue`
    var meanings: [String]            // English for this exact form, e.g. "they knock down"
    var infinitive: String?           // only for verbs, e.g. "abbattere"
    var infinitiveMeanings: [String]  // e.g. "to knock down"
    var dateAdded: Date

    init(word: String, language: Language, entry: WordEntry) {
        self.word = word
        self.languageCode = language.rawValue
        self.meanings = entry.meanings
        self.infinitive = entry.infinitive
        self.infinitiveMeanings = entry.infinitiveMeanings
        self.dateAdded = Date()
    }
}

/// Second tab: the saved words of the current language, newest first.
struct VocabularyView: View {
    let language: Language

    @Environment(\.modelContext) private var context
    @Query(sort: \VocabularyWord.dateAdded, order: .reverse) private var allWords: [VocabularyWord]

    private var words: [VocabularyWord] {
        allWords.filter { $0.languageCode == language.rawValue }
    }

    var body: some View {
        NavigationStack {
            List {
                ForEach(words) { word in
                    VocabularyRow(word: word)
                        .listRowBackground(Theme.card)
                }
                .onDelete { offsets in
                    let current = words
                    for i in offsets { context.delete(current[i]) }
                }
            }
            .scrollContentBackground(.hidden)
            .background(Theme.background)
            .overlay {
                if words.isEmpty {
                    ContentUnavailableView("No words yet",
                                           systemImage: "bookmark",
                                           description: Text("Tap a word in the daily text and choose Save."))
                }
            }
            .navigationTitle("Vocabulary")
        }
    }
}

private struct VocabularyRow: View {
    let word: VocabularyWord

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(word.word)
                .font(Theme.serif(19, relativeTo: .headline).weight(.semibold))
                .foregroundStyle(Theme.ink)
            Text(word.meanings.joined(separator: ", "))
                .font(Theme.serif(16, relativeTo: .body))
                .foregroundStyle(Theme.ink)

            if let infinitive = word.infinitive {
                // Verbs: the infinitive and its meaning below the conjugated form.
                let meaning = word.infinitiveMeanings.isEmpty
                    ? "" : " — " + word.infinitiveMeanings.joined(separator: ", ")
                Text("\(Text(infinitive).italic())\(meaning)")
                    .font(Theme.serif(15, relativeTo: .subheadline))
                    .foregroundStyle(Theme.muted)
                    .padding(.top, 2)
            }
        }
        .padding(.vertical, 4)
    }
}
