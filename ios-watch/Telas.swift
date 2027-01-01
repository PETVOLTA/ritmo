import SwiftUI
import WatchKit

struct Raiz: View {
    @EnvironmentObject var t: Treino

    var body: some View {
        Group {
            switch t.fase {
            case .parado: Inicio()
            case .contagem: Contagem()
            case .ativo, .pausado: if t.cross != nil { AoVivoCross() } else if t.prova != nil { AoVivoHyrox() } else if t.guia != nil { AoVivoGuia() } else if t.hyroxLivre { AoVivoLivre() } else { AoVivo() }
            case .salvando: Espera()
            case .resumo: Resumo()
            }
        }
        .tint(Cor.neon)
        .alert("Ops", isPresented: Binding(get: { t.erro != nil }, set: { if !$0 { t.erro = nil } })) {
            Button("OK") { t.erro = nil }
        } message: {
            Text(t.erro ?? "")
        }
    }
}

struct Inicio: View {
    @EnvironmentObject var t: Treino

    var body: some View {
        NavigationStack {
            List {
                ForEach(Modalidade.allCases) { m in
                    Group {
                        if m == .hyrox {
                            NavigationLink { HyroxOpcoes() } label: { linha(m) }
                        } else if m == .cross {
                            NavigationLink { CrossOpcoes() } label: { linha(m) }
                        } else {
                            Button { t.preparar(m) } label: { linha(m) }
                        }
                    }
                    .listRowBackground(RoundedRectangle(cornerRadius: 14).fill(Cor.cartao))
                    if m == .hyrox {
                        NavigationLink { MeusTreinos() } label: { linha("Meus treinos", "list.bullet.clipboard") }
                            .listRowBackground(RoundedRectangle(cornerRadius: 14).fill(Cor.cartao))
                    }
                }
            }
            .navigationTitle {
                HStack(spacing: 4) {
                    Image("Lobo").resizable().scaledToFit().frame(width: 20, height: 20)
                    Text("FLOWRITMO").font(.caption.weight(.heavy)).foregroundStyle(Cor.neon)
                }
            }
        }
    }
}

private func linha(_ m: Modalidade) -> some View { linha(m.nome, m.icone) }

private func linha(_ nome: String, _ icone: String) -> some View {
    HStack(spacing: 12) {
        Image(systemName: icone)
            .font(.title2)
            .foregroundStyle(Cor.neon)
            .frame(width: 34)
        Text(nome).font(.headline)
    }
    .padding(.vertical, 8)
}

struct Espera: View {
    var body: some View {
        VStack(spacing: 10) {
            ProgressView().tint(Cor.neon)
            Text("Um instante…").font(.footnote).foregroundStyle(Cor.apagado)
        }
    }
}

struct Contagem: View {
    @EnvironmentObject var t: Treino
    @State private var n = 3

    var body: some View {
        VStack(spacing: 4) {
            Text(t.guia?.plano.nome ?? t.prova?.plano?.nome ?? (t.hyroxLivre ? "HYROX livre" : t.modalidade.nome)).lineLimit(1).font(.headline).foregroundStyle(Cor.apagado)
            Text("\(n)")
                .font(.system(size: 88, weight: .black, design: .rounded))
                .foregroundStyle(Cor.neon)
                .contentTransition(.numericText(countsDown: true))
            Button("Cancelar") { t.cancelarContagem() }
                .font(.footnote)
                .buttonStyle(.plain)
                .foregroundStyle(Cor.apagado)
                .padding(8)
        }
        .task {
            WKInterfaceDevice.current().play(.click)
            for i in [2, 1, 0] {
                do { try await Task.sleep(for: .seconds(1)) } catch { return }
                if i == 0 { break }
                withAnimation { n = i }
                WKInterfaceDevice.current().play(.click)
            }
            t.comecar()
        }
    }
}

struct AoVivo: View {
    @EnvironmentObject var t: Treino
    @State private var aba = 1

    init(aba: Int = 1) { _aba = State(initialValue: aba) }

    var body: some View {
        TabView(selection: $aba) {
            Controles(aba: $aba).tag(0)
            Numeros().tag(1)
            Parciais().tag(2)
        }
        .tabViewStyle(.page)
        .overlay {
            if let p = t.avisoKm { AvisoKm(p: p).transition(.opacity) }
        }
        .animation(.default, value: t.avisoKm?.km)
    }
}

struct Numeros: View {
    @EnvironmentObject var t: Treino

    var body: some View {
        // atualiza sozinho; com o pulso abaixado o sistema reduz o ritmo
        TimelineView(.periodic(from: Date(), by: 1)) { c in
            VStack(alignment: .leading, spacing: 0) {
                HStack(spacing: 5) {
                    Text(Formato.tempo(t.tempo(em: c.date)))
                        .font(.system(size: 26, weight: .bold, design: .rounded).monospacedDigit())
                        .foregroundStyle(t.fase == .pausado ? Cor.alerta : .white)
                    if t.fase == .pausado {
                        Text("PAUSADO").font(.system(size: 11, weight: .heavy)).foregroundStyle(Cor.alerta)
                    } else if t.modalidade.usaGPS {
                        SinalGPS(precisao: t.precisaoGPS, negado: t.semLocalizacao)
                    }
                }
                HStack(alignment: .firstTextBaseline, spacing: 3) {
                    Text(Formato.km(t.distancia))
                        .font(.system(size: 54, weight: .black, design: .rounded).monospacedDigit())
                    Text("km").font(.headline)
                }
                .foregroundStyle(Cor.neon)
                HStack(alignment: .top) {
                    Dado(valor: Formato.ritmo(t.velocidadeAgora, t.modalidade), nome: t.modalidade.usaPace ? "pace /km" : "km/h")
                    Spacer(minLength: 4)
                    Dado(valor: t.batimento > 0 ? "\(Int(t.batimento))" : "--", nome: "bpm", cor: Cor.batimento)
                }
                .padding(.top, 2)
                HStack(alignment: .top) {
                    Dado(valor: Formato.ritmo(t.velocidadeMedia, t.modalidade), nome: "médio", menor: true)
                    Spacer(minLength: 4)
                    Dado(valor: "\(Int(t.calorias))", nome: "kcal", menor: true)
                }
                .padding(.top, 2)
            }
            .lineLimit(1)
            .minimumScaleFactor(0.6)
            .padding(.horizontal, 6)
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        }
    }
}

struct Dado: View {
    let valor: String
    let nome: String
    var cor: Color = .white
    var menor = false

    var body: some View {
        HStack(alignment: .firstTextBaseline, spacing: 3) {
            Text(valor)
                .font(.system(size: menor ? 18 : 27, weight: .bold, design: .rounded).monospacedDigit())
                .foregroundStyle(cor)
            Text(nome).font(.system(size: 11, weight: .semibold)).foregroundStyle(Cor.apagado)
        }
    }
}

struct SinalGPS: View {
    let precisao: Double
    var negado = false
    private var bom: Bool { precisao >= 0 && precisao <= 25 }

    var body: some View {
        Label(negado ? "Sem mapa" : bom ? "GPS" : "Buscando GPS", systemImage: negado ? "location.slash.fill" : "location.fill")
            .font(.system(size: 10, weight: .bold))
            .labelStyle(.titleAndIcon)
            .foregroundStyle(bom ? Cor.neon : Cor.alerta)
    }
}

struct Controles: View {
    @EnvironmentObject var t: Treino
    @Binding var aba: Int
    @State private var perguntando = false

    var body: some View {
        VStack(spacing: 10) {
            Button {
                t.alternarPausa()
                aba = 1
            } label: {
                Label(t.fase == .pausado ? "Continuar" : "Pausar", systemImage: t.fase == .pausado ? "play.fill" : "pause.fill")
                    .font(.headline)
                    .frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(.borderedProminent)
            .tint(Cor.neon)
            .foregroundStyle(.black)
            Button { perguntando = true } label: {
                Label("Finalizar", systemImage: "stop.fill")
                    .font(.headline)
                    .frame(maxWidth: .infinity, minHeight: 44)
            }
            .buttonStyle(.bordered)
            .tint(.red)
            if let g = t.guia, !g.terminou {
                Button {
                    t.pularEtapa()
                    aba = 1
                } label: {
                    Label("Pular etapa", systemImage: "forward.end.fill").font(.footnote).frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered)
                .disabled(t.fase == .pausado)
            }
            if let p = t.cross?.atual, p.wod != nil {
                HStack(spacing: 6) {
                    if !p.rounds.isEmpty {
                        Button {
                            t.crossMenosRound()
                            aba = 1
                        } label: {
                            Text("−1 round").font(.footnote).lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth: .infinity)
                        }
                    }
                    Button {
                        t.crossParar()
                        aba = 1
                    } label: {
                        Text("Parar WOD").font(.footnote).lineLimit(1).minimumScaleFactor(0.7).frame(maxWidth: .infinity)
                    }
                    .disabled(t.fase == .pausado)
                }
                .buttonStyle(.bordered)
            }
            if let p = t.prova, !p.trechos.isEmpty {
                Button {
                    t.voltarEtapa()
                    aba = 1
                } label: {
                    Label("Voltar etapa", systemImage: "arrow.uturn.backward").font(.footnote).frame(maxWidth: .infinity)
                }
                .buttonStyle(.bordered)
            }
        }
        .padding(.horizontal, 6)
        .confirmationDialog("Finalizar treino?", isPresented: $perguntando) {
            Button("Salvar treino") { t.finalizar() }
            Button("Descartar", role: .destructive) { t.descartar() }
            Button("Voltar", role: .cancel) {}
        }
    }
}

struct Parciais: View {
    @EnvironmentObject var t: Treino
    private var lista: [Parcial] { t.parciais.filter { $0.segundos > 0 }.reversed() }

    var body: some View {
        if lista.isEmpty {
            Text("Os parciais aparecem a cada quilômetro.")
                .font(.footnote)
                .multilineTextAlignment(.center)
                .foregroundStyle(Cor.apagado)
                .padding()
        } else {
            List(lista) { p in
                HStack {
                    Text("km \(p.km)").foregroundStyle(Cor.apagado)
                    Spacer()
                    Text(Formato.tempo(p.segundos)).font(.headline.monospacedDigit())
                }
                .listRowBackground(RoundedRectangle(cornerRadius: 12).fill(Cor.cartao))
            }
        }
    }
}

struct AvisoKm: View {
    let p: Parcial

    var body: some View {
        VStack(spacing: 2) {
            Text("KM \(p.km)").font(.system(size: 24, weight: .black, design: .rounded))
            Text(Formato.tempo(p.segundos)).font(.system(size: 46, weight: .black, design: .rounded).monospacedDigit())
        }
        .foregroundStyle(.black)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .background(Cor.neon.ignoresSafeArea())
    }
}

struct Resumo: View {
    @EnvironmentObject var t: Treino

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 6) {
                Label(t.salvandoAinda ? "Terminando de salvar…" : "Treino salvo", systemImage: t.salvandoAinda ? "clock.fill" : "checkmark.circle.fill")
                    .font(.headline)
                    .foregroundStyle(Cor.neon)
                if let s = t.cross { ResumoCross(s: s) } else if let p = t.prova { ResumoHyrox(p: p) } else if t.hyroxLivre {
                    Text("HYROX LIVRE").font(.system(size: 13, weight: .heavy)).foregroundStyle(Cor.apagado)
                    Text(Formato.tempo(t.tempoFinal))
                        .font(.system(size: 46, weight: .black, design: .rounded).monospacedDigit())
                        .lineLimit(1)
                        .minimumScaleFactor(0.6)
                } else {
                HStack(alignment: .firstTextBaseline, spacing: 3) {
                    Text(Formato.km(t.distancia)).font(.system(size: 44, weight: .black, design: .rounded).monospacedDigit())
                    Text("km").font(.headline)
                }
                Dado(valor: Formato.tempo(t.tempoFinal), nome: "tempo")
                Dado(valor: Formato.ritmo(t.velocidadeMedia, t.modalidade), nome: t.modalidade.usaPace ? "pace /km" : "km/h")
                }
                if t.batimentoMedio > 0 {
                    Dado(valor: "\(Int(t.batimentoMedio))", nome: "bpm médio", cor: Cor.batimento)
                }
                Dado(valor: "\(Int(t.calorias))", nome: "kcal")
                if let g = t.guia {
                    ForEach(g.trechos, id: \.etapa) { r in LinhaGuia(etapa: g.plano.etapas[r.etapa], trecho: r) }
                }
                Text("Abra o FLOWRITMO no iPhone para ver o treino completo.")
                    .font(.footnote)
                    .foregroundStyle(Cor.apagado)
                    .padding(.top, 4)
                #if targetEnvironment(simulator)
                Text(t.conferencia).font(.system(size: 8))
                #endif
                Button("Concluir") { t.fecharResumo() }
                    .buttonStyle(.borderedProminent)
                    .tint(Cor.neon)
                    .foregroundStyle(.black)
                    .padding(.top, 6)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(.horizontal, 6)
        }
    }
}
