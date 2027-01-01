import SwiftUI
import WatchKit

struct HyroxOpcoes: View {
    @EnvironmentObject var t: Treino
    @AppStorage("divisaoHyrox") private var divisao = Divisao.openM.rawValue

    var body: some View {
        List {
            Button { t.preparar(.hyrox) } label: {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Treino livre").font(.headline).foregroundStyle(Cor.neon)
                    Text("Só o tempo").font(.caption2).foregroundStyle(Cor.apagado)
                }
                .padding(.vertical, 6)
            }
            .listRowBackground(RoundedRectangle(cornerRadius: 14).fill(Cor.cartao))
            Picker("Categoria", selection: $divisao) {
                ForEach(Divisao.allCases) { Text($0.nome).tag($0.rawValue) }
            }
            .pickerStyle(.navigationLink)
            ForEach(FormatoHyrox.allCases) { f in
                Button { t.preparar(.hyrox, prova: Prova(divisao: Divisao(rawValue: divisao) ?? .openM, formato: f)) } label: {
                    VStack(alignment: .leading, spacing: 2) {
                        Text(f.nome).font(.headline).foregroundStyle(Cor.neon)
                        Text(f.descricao).font(.caption2).foregroundStyle(Cor.apagado)
                    }
                    .padding(.vertical, 6)
                }
                .listRowBackground(RoundedRectangle(cornerRadius: 14).fill(Cor.cartao))
            }
        }
        .navigationTitle("HYROX")
    }
}

/// HYROX livre: só o cronômetro. Pausar e finalizar ficam na página da esquerda, como nos outros treinos.
struct AoVivoLivre: View {
    @EnvironmentObject var t: Treino
    @State private var aba = 1

    var body: some View {
        TabView(selection: $aba) {
            Controles(aba: $aba).tag(0)
            TimelineView(.periodic(from: Date(), by: 1)) { c in
                VStack(spacing: 4) {
                    Text(t.fase == .pausado ? "PAUSADO" : "HYROX LIVRE")
                        .font(.system(size: 15, weight: .heavy))
                        .foregroundStyle(t.fase == .pausado ? Cor.alerta : Cor.neon)
                    Text(Formato.tempo(t.tempo(em: c.date)))
                        .font(.system(size: 64, weight: .black, design: .rounded).monospacedDigit())
                    HStack(spacing: 18) {
                        Dado(valor: t.batimento > 0 ? "\(Int(t.batimento))" : "--", nome: "bpm", cor: Cor.batimento)
                        Dado(valor: "\(Int(t.calorias))", nome: "kcal")
                    }
                }
                .lineLimit(1)
                .minimumScaleFactor(0.5)
                .padding(.horizontal, 6)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
            .tag(1)
        }
        .tabViewStyle(.page)
    }
}

struct AoVivoHyrox: View {
    @EnvironmentObject var t: Treino
    @State private var aba = 1

    init(aba: Int = 1) { _aba = State(initialValue: aba) }

    var body: some View {
        if t.prova?.terminou == true {
            ProvaCompleta()
        } else {
            TabView(selection: $aba) {
                Controles(aba: $aba).tag(0)
                EtapaAgora().tag(1)
                ListaTrechos().tag(2)
            }
            .tabViewStyle(.page)
        }
    }
}

struct EtapaAgora: View {
    @EnvironmentObject var t: Treino

    var body: some View {
        if let p = t.prova, let e = p.atual {
            VStack(alignment: .leading, spacing: 1) {
                TimelineView(.periodic(from: Date(), by: 1)) { c in
                    let agora = t.tempo(em: c.date)
                    VStack(alignment: .leading, spacing: 1) {
                        HStack {
                            Text(Formato.tempo(agora))
                                .font(.system(size: 19, weight: .bold, design: .rounded).monospacedDigit())
                                .foregroundStyle(t.fase == .pausado ? Cor.alerta : .white)
                            Text(t.fase == .pausado ? "PAUSADO" : "\(p.trechos.count + 1)/\(p.etapas.count)")
                                .font(.system(size: 12, weight: .heavy))
                                .foregroundStyle(t.fase == .pausado ? Cor.alerta : Cor.apagado)
                            Spacer(minLength: 2)
                            Dado(valor: t.batimento > 0 ? "\(Int(t.batimento))" : "--", nome: "bpm", cor: Cor.batimento, menor: true)
                        }
                        Text(e.nome)
                            .font(.system(size: 25, weight: .black, design: .rounded))
                            .foregroundStyle(Cor.neon)
                        Text(e.corrida ? "\(e.detalhe) · você fez ~\(Formato.km(max(0, t.distancia - p.inicioDistancia)))" : e.detalhe)
                            .font(.system(size: 13, weight: .semibold))
                            .foregroundStyle(Cor.apagado)
                        Text(Formato.tempo(agora - p.inicioTempo))
                            .font(.system(size: 44, weight: .black, design: .rounded).monospacedDigit())
                            .padding(.vertical, -4)
                    }
                    .lineLimit(1)
                    .minimumScaleFactor(0.55)
                    .fixedSize(horizontal: false, vertical: true)
                }
                Spacer(minLength: 2)
                botao(p)
            }
            .padding(.horizontal, 6)
            .padding(.bottom, 10)
        }
    }

    @ViewBuilder private func botao(_ p: Prova) -> some View {
        let b = Button { t.proximaEtapa() } label: {
            Text(p.proxima.map { "Próximo: \($0.nome)" } ?? "Terminar prova")
                .font(.system(size: 15, weight: .heavy))
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                .foregroundStyle(.black)
                .padding(.horizontal, 10)
                .frame(maxWidth: .infinity, minHeight: 42)
                .background(Capsule().fill(Cor.neon))
        }
        .buttonStyle(.plain)
        .disabled(t.fase == .pausado)
        // nos relógios mais novos, juntar o polegar e o indicador duas vezes também passa a etapa
        if #available(watchOS 11.0, *) { b.handGestureShortcut(.primaryAction) } else { b }
    }
}

struct LinhaTrecho: View {
    let etapa: Etapa
    let segundos: Double

    var body: some View {
        HStack {
            Text(etapa.nome).foregroundStyle(etapa.corrida ? Cor.apagado : .white)
            Spacer()
            Text(Formato.tempo(segundos)).font(.headline.monospacedDigit())
        }
        .font(.footnote)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
    }
}

struct ListaTrechos: View {
    @EnvironmentObject var t: Treino

    var body: some View {
        if let p = t.prova, !p.trechos.isEmpty {
            List {
                ForEach(Array(zip(p.etapas, p.trechos)).reversed(), id: \.0.id) { e, r in
                    LinhaTrecho(etapa: e, segundos: r.segundos)
                        .listRowBackground(RoundedRectangle(cornerRadius: 12).fill(Cor.cartao))
                }
            }
        } else {
            Text("O tempo de cada corrida e estação aparece aqui.")
                .font(.footnote)
                .multilineTextAlignment(.center)
                .foregroundStyle(Cor.apagado)
                .padding()
        }
    }
}

struct ProvaCompleta: View {
    @EnvironmentObject var t: Treino

    var body: some View {
        ScrollView {
            VStack(spacing: 6) {
                Text(t.prova?.plano == nil ? "PROVA COMPLETA" : "TREINO COMPLETO").font(.system(size: 15, weight: .heavy)).foregroundStyle(Cor.neon)
                Text(Formato.tempo(t.prova?.inicioTempo ?? 0))
                    .font(.system(size: 46, weight: .black, design: .rounded).monospacedDigit())
                    .lineLimit(1)
                    .minimumScaleFactor(0.6)
                Button("Salvar treino") { t.finalizar() }
                    .buttonStyle(.borderedProminent)
                    .tint(Cor.neon)
                    .foregroundStyle(.black)
                Button("Voltar etapa") { t.voltarEtapa() }
                    .buttonStyle(.bordered)
            }
            .padding(.horizontal, 6)
        }
    }
}

struct ResumoHyrox: View {
    @EnvironmentObject var t: Treino
    let p: Prova

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(Formato.tempo(t.tempoFinal))
                .font(.system(size: 44, weight: .black, design: .rounded).monospacedDigit())
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            if p.formato != .estacoes { Dado(valor: Formato.tempo(p.tempoCorrida), nome: "corrida", menor: true) }
            Dado(valor: Formato.tempo(p.tempoEstacoes), nome: "estações", menor: true)
            ForEach(Array(zip(p.etapas, p.trechos)), id: \.0.id) { e, r in
                LinhaTrecho(etapa: e, segundos: r.segundos)
            }
        }
    }
}
