import SwiftUI
import WatchKit

final class Delegado: NSObject, WKApplicationDelegate {
    func applicationDidFinishLaunching() { PontePlanos.shared.ligar() }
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
        case "rodaplano": Raiz().onAppear { rodar(t, plano: true) }
        case "rodahyrox": Raiz().onAppear { rodar(t, plano: false) }
        case "rodacorrida": Raiz().onAppear { correr(t) }
        case "treinos": NavigationStack { MeusTreinos() }
        case "guia": AoVivoGuia().onAppear { encherGuia(t, 0) }
        case "guiadescanso": AoVivoGuia().onAppear { encherGuia(t, 1) }
        case "guialista": AoVivoGuia(aba: 3).onAppear { encherGuia(t, 1) }
        case "hyroxopcoes": NavigationStack { HyroxOpcoes() }
        default: Raiz()
        }
    }

    /// Corridas curtas com pausa, uma atrás da outra: confere se salvar sempre termina.
    static func correr(_ t: Treino) {
        var n = 0, voltas = 0
        func diz(_ q: String) {
            print("[auto] \(q) corrida=\(voltas + 1) fase=\(t.fase) passo=\(t.passo) tempo=\(Int(t.tempo())) dist=\(Int(t.distancia)) bpm=\(Int(t.batimento)) ainda=\(t.salvandoAinda) erro=\(t.erro ?? "-")")
            fflush(stdout)
        }
        t.preparar(.corrida)
        Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { r in
            n += 1
            diz("\(n * 5)s")
            if n == 6 || n == 8 { t.alternarPausa() }
            if n == 12 { t.finalizar() }
            if t.fase == .resumo, !t.conferencia.isEmpty || n > 40 {
                print("[auto] \(t.conferencia.isEmpty ? "NÃO SALVOU" : t.conferencia)")
                t.conferencia = ""
                t.fecharResumo()
                voltas += 1
                n = 0
                if voltas == 6 { diz("FIM"); r.invalidate() } else { t.preparar(.corrida) }
            }
            if n > 60 { diz("DESISTI"); r.invalidate() }
        }
    }

    /// Faz um treino de verdade no simulador, do começo ao fim, e conta no terminal o que aconteceu.
    static func rodar(_ t: Treino, plano: Bool) {
        func diz(_ q: String) {
            let etapa = t.guia?.atual?.nome ?? t.prova?.atual?.nome ?? "-"
            print("[auto] \(q) fase=\(t.fase) tempo=\(Int(t.tempo())) dist=\(Int(t.distancia)) agora=\(Int(t.distanciaAgora)) bpm=\(Int(t.batimento)) gps=\(t.precisaoGPS) etapa=\(etapa) erro=\(t.erro ?? "-")")
            fflush(stdout)
        }
        if plano {
            guard let p = PontePlanos.shared.planos.first else { return diz("SEM PLANO") }
            t.preparar(plano: p, esteira: false)
        } else {
            t.preparar(.hyrox, prova: Prova(divisao: .proF, formato: .meio))
        }
        var n = 0, pediu = false
        Timer.scheduledTimer(withTimeInterval: 5, repeats: true) { r in
            n += 1
            diz("\(n * 5)s")
            if !plano, t.fase == .ativo {
                if n == 6 { t.voltarEtapa() } else { t.proximaEtapa() }
            }
            let acabou = plano ? t.guia?.terminou == true : t.prova?.terminou == true
            if acabou, !pediu, t.fase == .ativo || t.fase == .pausado { pediu = true; diz("finalizar"); t.finalizar() }
            if t.fase == .resumo, !t.conferencia.isEmpty { print("[auto] \(t.conferencia)"); diz("FIM"); r.invalidate() }
            if n > 90 { diz("DESISTI"); r.invalidate() }
        }
    }

    static func encherGuia(_ t: Treino, _ extra: Int) {
        encher(t, .ativo)
        let e = { (tipo: String, n: String, m: Double?, s: Double?, p: Double?) in EtapaPlano(tipo: tipo, nome: n, metros: m, segundos: s, pace: p, detalhe: nil, estacao: nil) }
        var et = [e("warmup", "Aquecimento", 2000, nil, nil)]
        for i in 1...7 { et += [e("work", "Tiro \(i) de 7", 400, nil, 230), e("rest", "Descanso \(i) de 7", nil, 90, nil)] }
        var g = Guia(Plano(chave: "x", nome: "7 tiros de 400 m", tolerancia: 5, etapas: et))
        var tt = 700.0, dd = 2000.0
        g.pular(t: tt, d: dd)
        for i in 0..<(4 + extra) {
            tt += i % 2 == 0 ? 91 : 90
            dd += i % 2 == 0 ? 400 : 210
            g.pular(t: tt, d: dd)
        }
        t.guia = g
        t.tempoDemo = tt + 42
        t.distancia = dd + 184
        t.velocidadeAgora = extra == 0 ? 4.33 : 2.4
        t.batimento = 174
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
