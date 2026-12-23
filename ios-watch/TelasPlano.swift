import SwiftUI
import WatchKit

extension EtapaPlano {
    var cor: Color {
        switch tipo {
        case "work", "run": return Cor.neon
        case "rest": return Color(red: 0.36, green: 0.62, blue: 1)
        case "station": return Color(red: 1, green: 0.76, blue: 0.3)
        default: return .white
        }
    }
}

struct MeusTreinos: View {
    @EnvironmentObject var t: Treino
    @ObservedObject private var ponte = PontePlanos.shared
    @AppStorage("planoNaEsteira") private var esteira = false

    var body: some View {
        Group {
            if ponte.planos.isEmpty {
                ScrollView {
                    Text("Monte seus treinos no FLOWRITMO do iPhone. Eles aparecem aqui sozinhos.")
                        .font(.footnote)
                        .multilineTextAlignment(.center)
                        .foregroundStyle(Cor.apagado)
                        .padding()
                }
            } else {
                List {
                    ForEach(ponte.planos) { p in
                        Button { t.preparar(plano: p, esteira: esteira) } label: {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(p.nome).font(.headline).foregroundStyle(Cor.neon).lineLimit(2)
                                Text(p.resumo).font(.caption2).foregroundStyle(Cor.apagado)
                            }
                            .padding(.vertical, 6)
                        }
                        .listRowBackground(RoundedRectangle(cornerRadius: 14).fill(Cor.cartao))
                    }
                    Toggle("Na esteira", isOn: $esteira).tint(Cor.neon)
                }
            }
        }
        .navigationTitle("Meus treinos")
    }
}

struct AoVivoGuia: View {
    @EnvironmentObject var t: Treino
    @State private var aba = 1

    init(aba: Int = 1) { _aba = State(initialValue: aba) }

    var body: some View {
        TabView(selection: $aba) {
            Controles(aba: $aba).tag(0)
            GuiaAgora().tag(1)
            Numeros().tag(2)
            ListaGuia().tag(3)
        }
        .tabViewStyle(.page)
    }
}

struct GuiaAgora: View {
    @EnvironmentObject var t: Treino

    var body: some View {
        if let g = t.guia {
            TimelineView(.periodic(from: Date(), by: 1)) { c in
                let agora = t.tempo(em: c.date), d = t.distanciaAgora
                VStack(alignment: .leading, spacing: 1) {
                    HStack {
                        Text(Formato.tempo(agora))
                            .font(.system(size: 19, weight: .bold, design: .rounded).monospacedDigit())
                            .foregroundStyle(t.fase == .pausado ? Cor.alerta : .white)
                        Text(t.fase == .pausado ? "PAUSADO" : g.terminou ? "FIM" : "\(g.indice + 1)/\(g.plano.etapas.count)")
                            .font(.system(size: 12, weight: .heavy))
                            .foregroundStyle(t.fase == .pausado ? Cor.alerta : Cor.apagado)
                        Spacer(minLength: 2)
                        Dado(valor: t.batimento > 0 ? "\(Int(t.batimento))" : "--", nome: "bpm", cor: Cor.batimento, menor: true)
                    }
                    if let e = g.atual {
                        Text(e.nome).font(.system(size: 21, weight: .black, design: .rounded)).foregroundStyle(e.cor)
                        falta(g, e, agora, d)
                        ProgressView(value: g.parte(t: agora, d: d)).tint(e.cor)
                        ritmo(g, e)
                        Text(g.proxima.map { "Depois: \($0.nome) · \($0.quanto)" } ?? "Última etapa")
                            .font(.system(size: 12, weight: .semibold))
                            .foregroundStyle(Cor.apagado)
                    } else {
                        Text("Treino concluído").font(.system(size: 24, weight: .black, design: .rounded)).foregroundStyle(Cor.neon)
                        Text("Continua gravando até você finalizar.").font(.footnote).foregroundStyle(Cor.apagado).lineLimit(2)
                        Dado(valor: Formato.km(t.distancia), nome: "km")
                    }
                }
                .lineLimit(1)
                .minimumScaleFactor(0.55)
                .padding(.horizontal, 6)
                .padding(.bottom, 10)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
            }
        }
    }

    private func falta(_ g: Guia, _ e: EtapaPlano, _ agora: Double, _ d: Double) -> some View {
        let f = g.falta(t: agora, d: d)
        let km = e.metros != nil && f >= 1000
        return HStack(alignment: .firstTextBaseline, spacing: 4) {
            Text(e.metros == nil ? Formato.tempo(f.rounded(.up)) : km ? Formato.km(f) : "\(Int(f.rounded(.up)))")
                .font(.system(size: 50, weight: .black, design: .rounded).monospacedDigit())
                .padding(.vertical, -5)
            if e.metros != nil { Text(km ? "km" : "m").font(.headline) }
        }
    }

    private func ritmo(_ g: Guia, _ e: EtapaPlano) -> some View {
        let fora = g.alerta == "lento" || g.alerta == "rapido"
        return HStack(alignment: .firstTextBaseline, spacing: 4) {
            Dado(valor: Formato.pace(t.velocidadeAgora), nome: "/km", cor: fora ? Cor.alerta : .white, menor: true)
            if let p = e.pace {
                Text(g.alerta == "lento" ? "acelere" : g.alerta == "rapido" ? "segure" : "alvo")
                    .font(.system(size: 12, weight: .heavy))
                    .foregroundStyle(fora ? Cor.alerta : Cor.apagado)
                Text(Formato.pace(1000 / p)).font(.system(size: 16, weight: .bold, design: .rounded)).foregroundStyle(Cor.neon)
            }
        }
    }
}

struct LinhaGuia: View {
    let etapa: EtapaPlano
    let trecho: TrechoGuia

    var body: some View {
        HStack {
            Text(etapa.nome).foregroundStyle(etapa.cor)
            Spacer()
            VStack(alignment: .trailing, spacing: 0) {
                Text(Formato.tempo(trecho.segundos)).font(.headline.monospacedDigit())
                if trecho.metros > 20, trecho.segundos > 0 {
                    Text(Formato.pace(trecho.metros / trecho.segundos) + " /km").font(.caption2).foregroundStyle(Cor.apagado)
                }
            }
        }
        .font(.footnote)
        .lineLimit(1)
        .minimumScaleFactor(0.7)
    }
}

struct ListaGuia: View {
    @EnvironmentObject var t: Treino

    var body: some View {
        if let g = t.guia, !g.trechos.isEmpty {
            List {
                ForEach(g.trechos.reversed(), id: \.etapa) { r in
                    LinhaGuia(etapa: g.plano.etapas[r.etapa], trecho: r)
                        .listRowBackground(RoundedRectangle(cornerRadius: 12).fill(Cor.cartao))
                }
            }
        } else {
            Text("O tempo de cada etapa aparece aqui.").font(.footnote).foregroundStyle(Cor.apagado).padding()
        }
    }
}
