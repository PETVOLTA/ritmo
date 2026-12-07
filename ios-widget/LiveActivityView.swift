// FLOWRITMO — treino na tela bloqueada (substitui a tela padrão do expo-live-activity).
// O app manda: title = etapa ("TIRO 3 DE 7"), subtitle = "v1|l1|v2|l2|v3|l3|rodapé",
// progress = evolução do treino (0...1) e timerEndDateInMilliseconds = início do cronômetro.
import SwiftUI
import WidgetKit

#if canImport(ActivityKit)

  let flowNeon = Color(red: 0, green: 245 / 255, blue: 42 / 255)
  let flowMuted = Color(red: 166 / 255, green: 168 / 255, blue: 173 / 255)

  struct FlowFields {
    let parts: [String]

    init(_ subtitle: String?) {
      var p = (subtitle ?? "").components(separatedBy: "|")
      while p.count < 7 {
        p.append("")
      }
      parts = p
    }

    func value(_ i: Int) -> String { parts[i * 2] }
    func label(_ i: Int) -> String { parts[i * 2 + 1] }
    var footer: String { parts[6] }
  }

  func flowTimerStart(_ state: LiveActivityAttributes.ContentState) -> Date? {
    guard let ms = state.timerEndDateInMilliseconds, ms > 0 else { return nil }
    return Date(timeIntervalSince1970: ms / 1000)
  }

  struct FlowMetric: View {
    let value: String
    let label: String
    var color: Color = .white
    var timerFrom: Date? = nil

    var body: some View {
      VStack(alignment: .leading, spacing: 2) {
        if let from = timerFrom {
          Text(from, style: .timer)
            .font(.system(size: 24, weight: .heavy))
            .monospacedDigit()
            .foregroundColor(color)
            .lineLimit(1)
            .minimumScaleFactor(0.6)
        } else {
          Text(value)
            .font(.system(size: 24, weight: .heavy))
            .monospacedDigit()
            .foregroundColor(color)
            .lineLimit(1)
            .minimumScaleFactor(0.6)
        }
        Text(label)
          .font(.system(size: 11, weight: .semibold))
          .foregroundColor(flowMuted)
          .lineLimit(1)
          .minimumScaleFactor(0.7)
      }
      .frame(maxWidth: .infinity, alignment: .leading)
    }
  }

  struct LiveActivityView: View {
    let contentState: LiveActivityAttributes.ContentState
    let attributes: LiveActivityAttributes

    var body: some View {
      let f = FlowFields(contentState.subtitle)
      VStack(alignment: .leading, spacing: 10) {
        HStack(spacing: 8) {
          (Text("FLOW").foregroundColor(.white) + Text("RITMO").foregroundColor(flowNeon))
            .font(.system(size: 13, weight: .black))
          Spacer(minLength: 4)
          Text(contentState.title)
            .font(.system(size: 11, weight: .black))
            .foregroundColor(.black)
            .lineLimit(1)
            .padding(.horizontal, 8)
            .padding(.vertical, 4)
            .background(RoundedRectangle(cornerRadius: 6).fill(flowNeon))
        }
        HStack(alignment: .top, spacing: 8) {
          FlowMetric(value: f.value(0), label: f.label(0))
          FlowMetric(value: f.value(1), label: f.label(1), color: flowNeon)
          FlowMetric(value: f.value(2), label: f.label(2), timerFrom: flowTimerStart(contentState))
        }
        if let p = contentState.progress {
          VStack(alignment: .leading, spacing: 5) {
            ProgressView(value: min(max(p, 0), 1))
              .tint(flowNeon)
            HStack {
              Text(f.footer)
                .font(.system(size: 12, weight: .semibold))
                .foregroundColor(flowMuted)
                .lineLimit(1)
              Spacer(minLength: 4)
              Text("\(Int((min(max(p, 0), 1) * 100).rounded()))%")
                .font(.system(size: 12, weight: .heavy))
                .foregroundColor(.white)
            }
          }
        } else if !f.footer.isEmpty {
          Text(f.footer)
            .font(.system(size: 12, weight: .semibold))
            .foregroundColor(flowMuted)
            .lineLimit(1)
        }
      }
      .padding(16)
    }
  }

#endif
