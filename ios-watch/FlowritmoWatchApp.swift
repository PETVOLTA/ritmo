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
        case "gravar": Raiz().onAppear { gravar(t) }
        default: Raiz()
        }
    }

    /// Grava um treino de verdade no simulador e conta no terminal o que aconteceu.
    static func gravar(_ t: Treino) {
        func diz(_ q: String) {
            print("[teste] \(q) fase=\(t.fase) tempo=\(Int(t.tempo())) dist=\(Int(t.distancia)) bpm=\(Int(t.batimento)) kcal=\(Int(t.calorias)) gps=\(t.precisaoGPS) erro=\(t.erro ?? "-")")
            fflush(stdout)
        }
        func em(_ s: Double, _ f: @escaping () -> Void) { DispatchQueue.main.asyncAfter(deadline: .now() + s, execute: f) }
        t.modalidade = .corrida
        t.fase = .contagem
        t.comecar()
        diz("comecou")
        em(20) { diz("20s"); t.alternarPausa() }
        em(26) { diz("pausado"); t.alternarPausa() }
        em(40) { diz("40s"); t.finalizar() }
        em(50) { diz("fim") }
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
