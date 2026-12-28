import Foundation
import HealthKit
import SwiftUI

enum Cor {
    static let neon = Color(red: 0, green: 0.961, blue: 0.165)
    static let cartao = Color(red: 0.115, green: 0.12, blue: 0.13)
    static let apagado = Color(red: 0.62, green: 0.63, blue: 0.66)
    static let batimento = Color(red: 1, green: 0.216, blue: 0.373)
    static let alerta = Color(red: 1, green: 0.69, blue: 0.125)
}

/// Tipos de treino do relógio. Os nomes batem com os do app do iPhone.
enum Modalidade: String, CaseIterable, Identifiable {
    case corrida, hyrox, cross, caminhada, pedal, trilha, esteira
    var id: String { rawValue }

    var nome: String {
        switch self {
        case .corrida: return "Corrida"
        case .hyrox: return "HYROX"
        case .cross: return "Cross"
        case .caminhada: return "Caminhada"
        case .pedal: return "Pedal"
        case .trilha: return "Trilha"
        case .esteira: return "Esteira"
        }
    }

    var icone: String {
        switch self {
        case .corrida: return "figure.run"
        case .hyrox: return "figure.cross.training"
        case .cross: return "figure.strengthtraining.functional"
        case .caminhada: return "figure.walk"
        case .pedal: return "figure.outdoor.cycle"
        case .trilha: return "figure.hiking"
        case .esteira: return "figure.run.treadmill"
        }
    }

    var tipoSaude: HKWorkoutActivityType {
        switch self {
        case .corrida, .esteira: return .running
        case .hyrox, .cross: return .crossTraining // o iPhone lê como "Funcional / Hyrox"
        case .caminhada: return .walking
        case .pedal: return .cycling
        case .trilha: return .hiking
        }
    }

    /// HYROX é dentro do ginásio: sem GPS, a distância vem da passada.
    var usaGPS: Bool { self != .esteira && self != .hyrox && self != .cross }
    var usaPace: Bool { self != .pedal }
    var tipoDistancia: HKQuantityType { HKQuantityType(self == .pedal ? .distanceCycling : .distanceWalkingRunning) }

    /// Usado quando o relógio reinicia o app no meio de um treino.
    init(config: HKWorkoutConfiguration) {
        switch config.activityType {
        case .walking: self = .caminhada
        case .cycling: self = .pedal
        case .hiking: self = .trilha
        case .crossTraining: self = .hyrox
        default: self = config.locationType == .indoor ? .esteira : .corrida
        }
    }
}

enum Formato {
    static func tempo(_ s: TimeInterval) -> String {
        let t = max(0, Int(s))
        let h = t / 3600, m = (t % 3600) / 60, seg = t % 60
        return h > 0 ? String(format: "%d:%02d:%02d", h, m, seg) : String(format: "%02d:%02d", m, seg)
    }

    /// Quilômetros sempre arredondados para baixo: 4,999 não vira 5,00 antes da hora.
    static func km(_ metros: Double) -> String {
        let c = Int(max(0, metros) / 10)
        return String(format: "%d,%02d", c / 100, c % 100)
    }

    /// m/s → "5'42" por km
    static func pace(_ mps: Double) -> String {
        guard mps > 0.4 else { return "--'--" }
        let s = Int((1000 / mps).rounded())
        return String(format: "%d'%02d", s / 60, s % 60)
    }

    static func velocidade(_ mps: Double) -> String {
        String(format: "%.1f", max(0, mps) * 3.6).replacingOccurrences(of: ".", with: ",")
    }

    static func ritmo(_ mps: Double, _ m: Modalidade) -> String { m.usaPace ? pace(mps) : velocidade(mps) }
}
