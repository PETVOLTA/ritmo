import SwiftUI
import WatchKit

final class Delegado: NSObject, WKApplicationDelegate {
    func handleActiveWorkoutRecovery() { Treino.shared.recuperar() }
}

@main
struct FlowritmoWatchApp: App {
    @WKApplicationDelegateAdaptor(Delegado.self) var delegado
    @StateObject private var treino = Treino.shared

    var body: some Scene {
        WindowGroup {
            #if targetEnvironment(simulator)
            Demo.tela(treino).environmentObject(treino)
            #else
            Raiz().environmentObject(treino)
            #endif
        }
    }
}

#if targetEnvironment(simulator)
/// Telas com números de exemplo, só para tirar imagens no simulador. Não entra no app dos relógios.
enum Demo {
    @ViewBuilder static func tela(_ t: Treino) -> some View {
        switch UserDefaults.standard.string(forKey: "demo") {
        case "vivo": AoVivo().onAppear { encher(t, .ativo) }
        case "controles": AoVivo(aba: 0).onAppear { encher(t, .pausado) }
        case "parciais": AoVivo(aba: 2).onAppear { encher(t, .ativo) }
        case "km": AvisoKm(p: Parcial(km: 5, segundos: 341))
        case "resumo": Resumo().onAppear { encher(t, .resumo) }
        case "hyrox": AoVivoHyrox().onAppear { encherProva(t, 5, .ativo) }
        case "hyroxcorrida": AoVivoHyrox().onAppear { encherProva(t, 6, .ativo) }
        case "hyroxlista": AoVivoHyrox(aba: 2).onAppear { encherProva(t, 5, .ativo) }
        case "hyroxcontroles": AoVivoHyrox(aba: 0).onAppear { encherProva(t, 5, .ativo) }
        case "hyroxfim": AoVivoHyrox().onAppear { encherProva(t, 16, .pausado) }
        case "hyroxresumo": Resumo().onAppear { encherProva(t, 16, .resumo) }
        case "hyroxopcoes": NavigationStack { HyroxOpcoes() }
        default: Raiz()
        }
    }

    static func encherProva(_ t: Treino, _ feitas: Int, _ f: Treino.Fase) {
        encher(t, f)
        var p = Prova(divisao: .openM, formato: .completo)
        let tempos: [Double] = [298, 262, 305, 171, 311, 224, 316, 268, 320, 274, 318, 112, 325, 291, 334, 356]
        var total = 0.0, metros = 0.0
        for i in 0..<feitas {
            total += tempos[i]
            metros += i % 2 == 0 ? 1000 : 60
            p.avancar(tempo: total, distancia: metros)
        }
        t.prova = p
        t.distancia = metros + (feitas % 2 == 0 ? 640 : 20)
        t.tempoDemo = total + (feitas < 16 ? 143 : 0)
        t.tempoFinal = total
        t.batimento = 171
    }

    static func encher(_ t: Treino, _ f: Treino.Fase) {
        t.fase = f
        t.distancia = 5284
        t.tempoDemo = 1845
        t.tempoFinal = 1845
        t.batimento = 156
        t.batimentoMedio = 151
        t.calorias = 398
        t.velocidadeAgora = 2.92
        t.precisaoGPS = 5
        t.parciais = [352, 348, 350, 345, 341].enumerated().map { Parcial(km: $0.offset + 1, segundos: $0.element) }
    }
}
#endif
