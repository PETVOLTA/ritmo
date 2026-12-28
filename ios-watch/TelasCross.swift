import SwiftUI
import WatchKit

private let numeroGrande = Font.system(size: 58, weight: .black, design: .rounded).italic().monospacedDigit()

struct CrossOpcoes: View {
    @EnvironmentObject var t: Treino

    var body: some View {
        List {
            Button { t.preparar(.cross, cross: SessaoCross()) } label: {
                VStack(alignment: .leading, spacing: 2) {
                    Text("Começar treino").font(.headline.weight(.heavy))
                    Text("Conta o tempo todo").font(.caption2.weight(.semibold))
                }
                .foregroundStyle(.black)
                .padding(.vertical, 8)
            }
            .listRowBackground(RoundedRectangle(cornerRadius: 14).fill(Cor.neon))
            ListaWods { t.preparar(.cross, cross: SessaoCross(wod: $0)) }
        }
        .navigationTitle("Cross")
    }
}

/// Os quatro cronômetros e os WODs montados no iPhone
struct ListaWods: View {
    @ObservedObject private var ponte = PontePlanos.shared
    let escolher: (Wod) -> Void

    var body: some View {
        Section("Só o WOD") {
            ForEach(FormatoCross.allCases) { f in
                Group {
                    if f == .amrap || f == .emom {
                        NavigationLink { Minutos(formato: f, escolher: escolher) } label: { rotulo(f.nome, f.descricao) }
                    } else {
                        Button { escolher(.rapido(f)) } label: { rotulo(f.nome, f.descricao) }
                    }
                }
                .listRowBackground(RoundedRectangle(cornerRadius: 14).fill(Cor.cartao))
            }
        }
        if !ponte.wods.isEmpty {
            Section("Meus WODs") {
                ForEach(ponte.wods) { w in
                    Button { escolher(w) } label: { rotulo(w.nome, w.melhor.map { "Melhor: \($0)" } ?? w.titulo) }
                        .listRowBackground(RoundedRectangle(cornerRadius: 14).fill(Cor.cartao))
                }
            }
        }
    }

    private func rotulo(_ a: String, _ b: String) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(a).font(.headline).foregroundStyle(Cor.neon).lineLimit(1)
            Text(b).font(.caption2).foregroundStyle(Cor.apagado).lineLimit(1)
        }
        .padding(.vertical, 6)
    }
}

struct Minutos: View {
    let formato: FormatoCross
    let escolher: (Wod) -> Void
    @State private var minutos = 12

    var body: some View {
        VStack(spacing: 8) {
            Picker("Minutos", selection: $minutos) {
                ForEach(1...60, id: \.self) { Text("\($0) min").tag($0) }
            }
            .pickerStyle(.wheel)
            .labelsHidden()
            Button("Começar") { escolher(.rapido(formato, minutos: minutos)) }
                .buttonStyle(.borderedProminent)
                .tint(Cor.neon)
                .foregroundStyle(.black)
        }
        .navigationTitle(formato.nome)
    }
}

struct AoVivoCross: View {
    @EnvironmentObject var t: Treino
    @State private var aba = 1

    init(aba: Int = 1) { _aba = State(initialValue: aba) }

    var body: some View {
        TabView(selection: $aba) {
            Controles(aba: $aba).tag(0)
            Group { if t.cross?.atual?.wod != nil { WodAgora() } else { TreinoTodo() } }.tag(1)
            PartesCross().tag(2)
        }
        .tabViewStyle(.page)
    }
}

private struct BotaoCross: View {
    let titulo: String
    let acao: () -> Void

    var body: some View {
        let b = Button(action: acao) {
            Text(titulo)
                .font(.system(size: 17, weight: .heavy))
                .lineLimit(1)
                .minimumScaleFactor(0.6)
                .foregroundStyle(.black)
                .padding(.horizontal, 10)
                .frame(maxWidth: .infinity, minHeight: 42)
                .background(Capsule().fill(Cor.neon))
        }
        .buttonStyle(.plain)
        // juntar o polegar e o indicador duas vezes também marca: a mão pode estar na barra
        if #available(watchOS 11.0, *) { b.handGestureShortcut(.primaryAction) } else { b }
    }
}

private struct Coracao: View {
    @EnvironmentObject var t: Treino
    var body: some View { Dado(valor: t.batimento > 0 ? "\(Int(t.batimento))" : "--", nome: "bpm", cor: Cor.batimento, menor: true) }
}

struct TreinoTodo: View {
    @EnvironmentObject var t: Treino
    @State private var escolhendo = false
    @State private var marcando = false

    var body: some View {
        VStack(spacing: 2) {
            TimelineView(.periodic(from: Date(), by: 1)) { c in
                let agora = t.tempo(em: c.date)
                VStack(spacing: 0) {
                    Text(t.fase == .pausado ? "PAUSADO" : "TREINO DE HOJE")
                        .font(.system(size: 13, weight: .heavy))
                        .foregroundStyle(t.fase == .pausado ? Cor.alerta : Cor.neon)
                    Text(tempoCurto(agora)).font(numeroGrande).padding(.vertical, -5)
                    HStack(spacing: 12) {
                        Dado(valor: "\(Int(t.calorias))", nome: "kcal", menor: true)
                        Coracao()
                    }
                    Text(t.cross?.atual.map { "agora: \($0.nome) · \(tempoCurto(agora - $0.ini))" } ?? "tempo total")
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(Cor.apagado)
                }
                .lineLimit(1)
                .minimumScaleFactor(0.5)
            }
            Spacer(minLength: 2)
            HStack(spacing: 6) {
                Button { marcando = true } label: {
                    Image(systemName: "plus")
                        .font(.system(size: 17, weight: .heavy))
                        .foregroundStyle(Cor.neon)
                        .frame(width: 42, height: 42)
                        .background(Circle().fill(Cor.cartao))
                }
                .buttonStyle(.plain)
                .accessibilityLabel("Nova parte")
                BotaoCross(titulo: "COMEÇAR WOD") { escolhendo = true }
            }
            .disabled(t.fase == .pausado)
        }
        .padding(.horizontal, 6)
        .padding(.bottom, 10)
        .sheet(isPresented: $escolhendo) {
            NavigationStack {
                List {
                    ListaWods { w in
                        t.crossComecar(w)
                        escolhendo = false
                    }
                }
            }
        }
        .sheet(isPresented: $marcando) {
            List {
                ForEach(SessaoCross.tipos, id: \.tipo) { p in
                    Button(p.nome) {
                        t.crossParte(p.tipo, p.nome)
                        marcando = false
                    }
                    .listRowBackground(RoundedRectangle(cornerRadius: 14).fill(Cor.cartao))
                }
            }
        }
    }
}

struct WodAgora: View {
    @EnvironmentObject var t: Treino

    var body: some View {
        if let s = t.cross, let p = s.atual, let w = p.wod {
            TimelineView(.periodic(from: Date(), by: 0.25)) { c in
                let agora = t.tempo(em: c.date)
                if p.acabou(agora) { FimDoWod(parte: p, soWod: s.soWod) } else { valendo(s, p, w, agora) }
            }
        }
    }

    private func valendo(_ s: SessaoCross, _ p: ParteCross, _ w: Wod, _ agora: Double) -> some View {
        let e = p.tempoWod(agora)
        let est = w.estado(e)
        let contagem = e < 0
        let blocos = w.formato == .emom || w.formato == .tabata
        return VStack(spacing: 0) {
            HStack(spacing: 6) {
                if !s.soWod {
                    Text(tempoCurto(agora))
                        .font(.system(size: 13, weight: .heavy).monospacedDigit())
                        .padding(.horizontal, 7)
                        .padding(.vertical, 2)
                        .background(Capsule().fill(Cor.cartao))
                }
                Text(t.fase == .pausado ? "PAUSADO" : blocos ? "\(w.formato.nome) · \(est.bloco) de \(est.blocos)" : w.nome)
                    .font(.system(size: 14, weight: .heavy))
                    .foregroundStyle(t.fase == .pausado ? Cor.alerta : Cor.neon)
            }
            Text(contagem ? "\(Int((-e).rounded(.up)))" : tempoCurto(Double(est.grande)))
                .font(numeroGrande)
                .foregroundStyle(contagem ? Cor.alerta : est.descanso ? Color(red: 0.36, green: 0.62, blue: 1) : .white)
                .padding(.vertical, -5)
            if contagem {
                Text("prepara…").font(.headline).foregroundStyle(Cor.apagado)
            } else if blocos {
                Text(est.descanso ? "DESCANSO" : est.mov?.curto ?? (w.formato == .tabata ? "FORTE" : "bloco \(est.bloco)")).font(.system(size: 19, weight: .heavy))
                Text(est.prox.map { "depois: \($0.curto)" } ?? (est.bloco == est.blocos ? "último" : " ")).font(.system(size: 12, weight: .semibold)).foregroundStyle(Cor.apagado)
                HStack {
                    ProgressView(value: Double(est.bloco), total: Double(est.blocos)).tint(Cor.neon)
                    Coracao()
                }
                .padding(.top, 2)
            } else {
                HStack(spacing: 12) {
                    if w.contaRounds { Dado(valor: w.formato == .fortime ? "\(p.rounds.count)/\(w.rounds)" : "\(p.rounds.count)", nome: "rounds", menor: true) }
                    Coracao()
                }
                Text(w.movs.isEmpty ? w.titulo : w.movs.map(\.curto).joined(separator: " · "))
                    .font(.system(size: 13, weight: .semibold))
                    .foregroundStyle(Cor.apagado)
                    .multilineTextAlignment(.center)
                    .lineLimit(2)
                    .minimumScaleFactor(0.8)
                    .fixedSize(horizontal: false, vertical: true)
            }
            Spacer(minLength: 2)
            if !blocos {
                BotaoCross(titulo: w.contaRounds && !(w.formato == .fortime && p.rounds.count + 1 >= w.rounds) ? "+1 ROUND" : "TERMINEI") { t.crossMarcar() }
                    .disabled(contagem || t.fase == .pausado)
                    .opacity(contagem ? 0.35 : 1)
            }
        }
        .lineLimit(1)
        .minimumScaleFactor(0.5)
        .padding(.horizontal, 6)
        .padding(.bottom, 10)
    }
}

struct FimDoWod: View {
    @EnvironmentObject var t: Treino
    let parte: ParteCross
    let soWod: Bool
    private var perguntaReps: Bool {
        guard let w = parte.wod else { return false }
        return w.formato == .amrap || (w.formato == .fortime && !w.completo(parte.tempoWod(t.tempo())))
    }

    var body: some View {
        ScrollView {
            VStack(spacing: 6) {
                Text(parte.nome).font(.system(size: 14, weight: .heavy)).foregroundStyle(Cor.neon)
                Text(parte.placar(t.tempo()))
                    .font(.system(size: 34, weight: .black, design: .rounded).monospacedDigit())
                    .minimumScaleFactor(0.5)
                if perguntaReps {
                    Text("Repetições a mais").font(.caption2).foregroundStyle(Cor.apagado)
                    Stepper(value: Binding(get: { parte.reps }, set: { t.crossReps($0) }), in: 0...999) { Text("\(parte.reps)").font(.title3.weight(.heavy).monospacedDigit()) }
                }
                if soWod {
                    Button("Salvar treino") { t.finalizar() }
                        .buttonStyle(.borderedProminent)
                        .tint(Cor.neon)
                        .foregroundStyle(.black)
                    Button("Continuar treinando") { t.crossVoltar() }.buttonStyle(.bordered)
                } else {
                    Button("Voltar ao treino") { t.crossVoltar() }
                        .buttonStyle(.borderedProminent)
                        .tint(Cor.neon)
                        .foregroundStyle(.black)
                }
            }
            .lineLimit(1)
            .padding(.horizontal, 6)
        }
    }
}

struct PartesCross: View {
    @EnvironmentObject var t: Treino

    var body: some View {
        if let s = t.cross {
            List {
                if let w = s.atual?.wod, !w.movs.isEmpty {
                    ForEach(Array(w.movs.enumerated()), id: \.offset) { _, m in
                        HStack {
                            Text(m.curto)
                            Spacer()
                            Text(m.carga).foregroundStyle(Cor.apagado)
                        }
                        .font(.footnote)
                        .listRowBackground(RoundedRectangle(cornerRadius: 12).fill(Cor.cartao))
                    }
                }
                if !s.soWod {
                    LinhasCross(partes: s.partes, agora: t.tempo())
                }
                if s.partes.isEmpty { Text("As partes do treino aparecem aqui.").font(.footnote).foregroundStyle(Cor.apagado) }
            }
        }
    }
}

struct LinhasCross: View {
    let partes: [ParteCross]
    let agora: Double

    var body: some View {
        ForEach(Array(partes.enumerated()), id: \.offset) { _, p in
            HStack {
                Text(p.nome)
                Spacer()
                Text(p.wod != nil ? p.placar(p.fim ?? agora) : tempoCurto((p.fim ?? agora) - p.ini)).foregroundStyle(Cor.neon)
            }
            .font(.footnote.monospacedDigit())
            .lineLimit(1)
            .minimumScaleFactor(0.6)
            .listRowBackground(RoundedRectangle(cornerRadius: 12).fill(Cor.cartao))
        }
    }
}

struct ResumoCross: View {
    @EnvironmentObject var t: Treino
    let s: SessaoCross

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(tempoCurto(t.tempoFinal))
                .font(.system(size: 44, weight: .black, design: .rounded).monospacedDigit())
                .lineLimit(1)
                .minimumScaleFactor(0.6)
            LinhasCross(partes: s.partes, agora: t.tempoFinal)
        }
    }
}
