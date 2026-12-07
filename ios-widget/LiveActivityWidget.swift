// FLOWRITMO — widget da tela bloqueada e da ilha do iPhone (substitui o padrão do expo-live-activity).
import ActivityKit
import SwiftUI
import WidgetKit

struct LiveActivityAttributes: ActivityAttributes {
  struct ContentState: Codable, Hashable {
    var title: String
    var subtitle: String?
    var timerEndDateInMilliseconds: Double?
    var progress: Double?
    var imageName: String?
    var dynamicIslandImageName: String?
  }

  var name: String
  var backgroundColor: String?
  var titleColor: String?
  var subtitleColor: String?
  var progressViewTint: String?
  var progressViewLabelColor: String?
  var deepLinkUrl: String?
  var timerType: DynamicIslandTimerType?
  var padding: Int?
  var paddingDetails: PaddingDetails?
  var imagePosition: String?
  var imageWidth: Int?
  var imageHeight: Int?
  var imageWidthPercent: Double?
  var imageHeightPercent: Double?
  var imageAlign: String?
  var contentFit: String?

  enum DynamicIslandTimerType: String, Codable {
    case circular
    case digital
  }

  struct PaddingDetails: Codable, Hashable {
    var top: Int?
    var bottom: Int?
    var left: Int?
    var right: Int?
    var vertical: Int?
    var horizontal: Int?
  }
}

struct LiveActivityWidget: Widget {
  var body: some WidgetConfiguration {
    ActivityConfiguration(for: LiveActivityAttributes.self) { context in
      LiveActivityView(contentState: context.state, attributes: context.attributes)
        .activityBackgroundTint(Color.black)
        .activitySystemActionForegroundColor(flowNeon)
        .applyWidgetURL(from: context.attributes.deepLinkUrl)
    } dynamicIsland: { context in
      let f = FlowFields(context.state.subtitle)
      let progress = context.state.progress
      return DynamicIsland {
        DynamicIslandExpandedRegion(.leading) {
          VStack(alignment: .leading, spacing: 2) {
            Text(context.state.title)
              .font(.system(size: 11, weight: .black))
              .foregroundColor(flowNeon)
              .lineLimit(1)
            Text(f.value(0))
              .font(.system(size: 22, weight: .heavy))
              .monospacedDigit()
              .foregroundColor(.white)
              .lineLimit(1)
              .minimumScaleFactor(0.6)
            Text(f.label(0))
              .font(.system(size: 11, weight: .semibold))
              .foregroundColor(flowMuted)
          }
          .padding(.leading, 6)
        }
        DynamicIslandExpandedRegion(.trailing) {
          VStack(alignment: .trailing, spacing: 2) {
            Text(f.value(1))
              .font(.system(size: 22, weight: .heavy))
              .monospacedDigit()
              .foregroundColor(flowNeon)
              .lineLimit(1)
            Text(f.label(1))
              .font(.system(size: 11, weight: .semibold))
              .foregroundColor(flowMuted)
              .lineLimit(1)
              .minimumScaleFactor(0.7)
          }
          .padding(.trailing, 6)
        }
        DynamicIslandExpandedRegion(.bottom) {
          VStack(alignment: .leading, spacing: 4) {
            if let p = progress {
              ProgressView(value: min(max(p, 0), 1))
                .tint(flowNeon)
            }
            Text(f.footer)
              .font(.system(size: 12, weight: .semibold))
              .foregroundColor(flowMuted)
              .lineLimit(1)
          }
          .padding(.horizontal, 6)
        }
      } compactLeading: {
        Text(f.value(0))
          .font(.system(size: 13, weight: .heavy))
          .monospacedDigit()
          .foregroundColor(flowNeon)
          .lineLimit(1)
          .minimumScaleFactor(0.6)
      } compactTrailing: {
        Text(f.value(1))
          .font(.system(size: 13, weight: .heavy))
          .monospacedDigit()
          .foregroundColor(.white)
          .lineLimit(1)
          .minimumScaleFactor(0.6)
      } minimal: {
        Text(f.value(1))
          .font(.system(size: 11, weight: .heavy))
          .monospacedDigit()
          .foregroundColor(flowNeon)
          .lineLimit(1)
          .minimumScaleFactor(0.5)
      }
    }
  }
}
