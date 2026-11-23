import SwiftUI

struct ContentView: View {
    @Environment(\.scenePhase) private var scenePhase

    @AppStorage("showEnglish") private var showEnglish = true
    @AppStorage("showOriginal") private var showOriginal = false
    @AppStorage("remindersOn") private var remindersOn = true
    @AppStorage("reminderHour") private var reminderHour = 8
    @AppStorage("reminderMinute") private var reminderMinute = 0
    @AppStorage("language") private var language: Language = .italian

    @State private var today = Date()
    @State private var showSettings = false
    @State private var selectedWord: WordSelection?

    private var item: StoicText { TextStore.text(for: today) }

    var body: some View {
        // Layout and sizes follow the web app (main, header, .source, .it, .toggle-row, .en, .note).
        ScrollView {
            VStack(alignment: .leading, spacing: 0) {
                header
                expiryBanner

                Text("\(item.source(in: language)) — \(item.translator)")
                    .font(Theme.serif(14.5, relativeTo: .subheadline).italic())
                    .foregroundStyle(Theme.muted)
                    .padding(.bottom, 18)

                sectionLabel(language.name)
                // Tap a word to see its translation.
                TappableText(text: item.text(in: language), selection: $selectedWord)
                    .font(Theme.serif(20.5, relativeTo: .title3))
                    .foregroundStyle(Theme.ink)
                    .lineSpacing(8)

                Button(showEnglish ? language.hideEnglish : language.showEnglish) {
                    withAnimation { showEnglish.toggle() }
                }
                .buttonStyle(PillButtonStyle())
                .frame(maxWidth: .infinity)
                .padding(.top, 30)
                .padding(.bottom, 26)

                if showEnglish {
                    englishBlock
                }

                Text(language.footer)
                    .font(Theme.serif(13, relativeTo: .footnote))
                    .foregroundStyle(Theme.muted)
                    .multilineTextAlignment(.center)
                    .frame(maxWidth: .infinity)
                    .padding(.top, 40)

                expiryFooter
            }
            .padding(.horizontal, 22)
            .padding(.top, 28)
            .padding(.bottom, 56)
            .frame(maxWidth: 608, alignment: .leading)
            .frame(maxWidth: .infinity)
        }
        .background(Theme.background.ignoresSafeArea())
        .tint(Theme.accent)
        .sheet(isPresented: $showSettings) {
            SettingsView(remindersOn: $remindersOn,
                         reminderHour: $reminderHour,
                         reminderMinute: $reminderMinute,
                         language: $language) {
                Task { await refreshNotifications() }
            }
        }
        .sheet(item: $selectedWord) { selection in
            WordTranslationView(selection: selection, language: language)
                .presentationDetents([.height(260), .medium])
                // Lets you tap the next word while the card is still open.
                .presentationBackgroundInteraction(.enabled(upThrough: .height(260)))
        }
        .onChange(of: language) { _ in selectedWord = nil }
        .task { await startup() }
        .onChange(of: scenePhase) { phase in
            if phase == .active {
                today = Date()
                selectedWord = nil
                Task { await refreshNotifications() }
            }
        }
    }

    // MARK: Pieces

    /// "Stoico" in small caps on the left, the date on the right, a thin rule below.
    /// The settings button (reminders, language) is the only addition compared to the web app.
    private var header: some View {
        HStack(alignment: .firstTextBaseline, spacing: 12) {
            Text("Stoico")
                .font(Theme.serif(17, relativeTo: .headline).weight(.semibold).lowercaseSmallCaps())
                .tracking(2.4)
                .foregroundStyle(Theme.accent)

            Spacer(minLength: 8)

            // Italian like the CSS "text-transform: capitalize": "Domenica 25 Ottobre".
            Text(language.headerDate(today))
                .font(Theme.serif(15, relativeTo: .subheadline))
                .foregroundStyle(Theme.muted)

            Button { showSettings = true } label: {
                Image(systemName: "gearshape")
                    .font(.subheadline)
                    .foregroundStyle(Theme.muted)
            }
            .accessibilityLabel("Settings")
        }
        .padding(.bottom, 12)
        .overlay(alignment: .bottom) {
            Rectangle().fill(Theme.line).frame(height: 1)
        }
        .padding(.bottom, 28)
    }

    private var englishBlock: some View {
        VStack(alignment: .leading, spacing: 0) {
            sectionLabel(showOriginal ? "English · original wording" : "English")
            Text(showOriginal ? item.original : item.en)
                .font(Theme.serif(17, relativeTo: .body))
                .foregroundStyle(Theme.muted)
                .lineSpacing(7)
                .textSelection(.enabled)

            // Extra in the iOS app: switch between modern and original English.
            Button(showOriginal ? "Show modern English" : "Show original wording") {
                withAnimation { showOriginal.toggle() }
            }
            .font(.footnote)
            .foregroundStyle(Theme.accent)
            .padding(.top, 14)

            Text(showOriginal
                 ? "Public-domain translation, \(item.translator)."
                 : "Modern English rewrite of the public-domain text.")
                .font(.caption)
                .foregroundStyle(Theme.muted)
                .padding(.top, 4)

            if let meaning = item.meaning, !meaning.isEmpty {
                sectionLabel("What he means")
                    .padding(.top, 28)
                Text(meaning)
                    .font(Theme.serif(17, relativeTo: .body))
                    .foregroundStyle(Theme.ink)
                    .lineSpacing(7)
                    .textSelection(.enabled)
            }
        }
        .padding(.top, 22)
        .overlay(alignment: .top) {
            Rectangle().fill(Theme.line).frame(height: 1)
        }
    }

    /// Small uppercase sans-serif label in the accent color, like the web ".label".
    private func sectionLabel(_ text: String) -> some View {
        Text(text.uppercased())
            .font(.caption2.weight(.semibold))
            .tracking(1.3)
            .foregroundStyle(Theme.accent)
            .padding(.bottom, 8)
    }

    /// Warns inside the app when the build runs out within 2 days.
    @ViewBuilder
    private var expiryBanner: some View {
        if let expiry = Reminders.expiryDate(), expiry.timeIntervalSinceNow < 2 * 86_400 {
            let text = expiry > Date()
                ? "This install expires \(expiry.formatted(.relative(presentation: .named))). Run it from Xcode again to renew it."
                : "This install has expired. Run it from Xcode again."
            Label(text, systemImage: "exclamationmark.triangle")
                .font(.footnote)
                .padding(12)
                .frame(maxWidth: .infinity, alignment: .leading)
                .background(Color.orange.opacity(0.15), in: RoundedRectangle(cornerRadius: 10))
                .padding(.bottom, 18)
        }
    }

    /// Always shows the expiry date of the installed build, below the footer.
    @ViewBuilder
    private var expiryFooter: some View {
        if let expiry = Reminders.expiryDate() {
            Text(expiry > Date()
                 ? "This version expires \(expiry.formatted(date: .abbreviated, time: .shortened))"
                 : "This version has expired")
                .font(.caption)
                .foregroundStyle(Theme.muted)
                .multilineTextAlignment(.center)
                .frame(maxWidth: .infinity)
                .padding(.top, 6)
        }
    }

    // MARK: Notifications

    private func startup() async {
        if remindersOn { _ = await Reminders.requestAuthorization() }
        await refreshNotifications()
    }

    private func refreshNotifications() async {
        await Reminders.rescheduleDaily(enabled: remindersOn, hour: reminderHour, minute: reminderMinute,
                                        language: language)
        await Reminders.scheduleExpiryReminder()
    }
}

struct SettingsView: View {
    @Environment(\.dismiss) private var dismiss
    @Binding var remindersOn: Bool
    @Binding var reminderHour: Int
    @Binding var reminderMinute: Int
    @Binding var language: Language
    var onChange: () -> Void

    private var timeBinding: Binding<Date> {
        Binding(
            get: {
                Calendar.current.date(from: DateComponents(hour: reminderHour, minute: reminderMinute)) ?? Date()
            },
            set: { newValue in
                let c = Calendar.current.dateComponents([.hour, .minute], from: newValue)
                reminderHour = c.hour ?? 8
                reminderMinute = c.minute ?? 0
                onChange()
            }
        )
    }

    var body: some View {
        NavigationStack {
            Form {
                Section("Language") {
                    Picker("Language", selection: $language) {
                        ForEach(Language.allCases) { lang in
                            Text(lang.name).tag(lang)
                        }
                    }
                    .pickerStyle(.segmented)
                    // Notifications contain the text, so reschedule them in the new language.
                    .onChange(of: language) { _ in onChange() }
                }
                .listRowBackground(Theme.card)

                Section("Daily text") {
                    Toggle("Daily reminder", isOn: $remindersOn)
                        .onChange(of: remindersOn) { on in
                            Task {
                                if on { _ = await Reminders.requestAuthorization() }
                                onChange()
                            }
                        }
                    if remindersOn {
                        DatePicker("Time", selection: timeBinding, displayedComponents: .hourAndMinute)
                    }
                    Button("Send a test notification in 5 seconds") {
                        Task {
                            _ = await Reminders.requestAuthorization()
                            await Reminders.sendTest(language: language)
                        }
                    }
                }
                .listRowBackground(Theme.card)

                Section("This install") {
                    if let expiry = Reminders.expiryDate() {
                        LabeledContent("Expires", value: expiry.formatted(date: .abbreviated, time: .shortened))
                        Text("You get a reminder at 18:00 the day before. To renew, press Run in Xcode with the iPhone connected.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    } else {
                        Text("No expiry date found (App Store or TestFlight build).")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                    }
                }
                .listRowBackground(Theme.card)

                Section {
                    Text("Notifications are scheduled on the phone for the next 60 days and refreshed each time you open the app. If you don't open it for 60 days, they run out.")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                .listRowBackground(Theme.card)
            }
            .scrollContentBackground(.hidden)
            .background(Theme.background)
            .navigationTitle("Settings")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .confirmationAction) {
                    Button("Done") { dismiss() }
                }
            }
        }
        .tint(Theme.accent)
        .presentationDetents([.medium, .large])
    }
}
