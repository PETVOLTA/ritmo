import Foundation

/// HYROX no relógio. Nomes, cargas e chaves são os mesmos do iPhone (src/lib/hyrox.ts);
/// tests/watch-hyrox.test.ts confere se as duas listas continuam iguais.
enum Divisao: String, CaseIterable, Identifiable, Codable {
    case openM = "open-m", openF = "open-f", proM = "pro-m", proF = "pro-f"
    var id: String { rawValue }
    var nome: String {
        switch self {
        case .openM: return "Open masculino"
        case .openF: return "Open feminino"
        case .proM: return "Pro masculino"
        case .proF: return "Pro feminino"
        }
    }
}

enum FormatoHyrox: String, CaseIterable, Identifiable, Codable {
    case completo, meio, estacoes
    var id: String { rawValue }
    var nome: String {
        switch self {
        case .completo: return "Prova completa"
        case .meio: return "Meio HYROX"
        case .estacoes: return "Só as estações"
        }
    }
    var descricao: String {
        switch self {
        case .completo: return "8 × 1 km + 8 estações"
        case .meio: return "8 × 500 m + metade"
        case .estacoes: return "As 8, sem corrida"
        }
    }
}

struct Estacao {
    let chave: String
    let nome: String
    let qtd: Int
    let unidade: String
    /// Open M, Open F, Pro M, Pro F
    var cargas: [String] = []

    static let todas: [Estacao] = [
        Estacao(chave: "ski", nome: "SkiErg", qtd: 1000, unidade: "m"),
        Estacao(chave: "push", nome: "Sled Push", qtd: 50, unidade: "m", cargas: ["152 kg", "102 kg", "202 kg", "152 kg"]),
        Estacao(chave: "pull", nome: "Sled Pull", qtd: 50, unidade: "m", cargas: ["103 kg", "78 kg", "153 kg", "103 kg"]),
        Estacao(chave: "burpee", nome: "Burpee Broad Jump", qtd: 80, unidade: "m"),
        Estacao(chave: "row", nome: "Remo", qtd: 1000, unidade: "m"),
        Estacao(chave: "farmers", nome: "Farmers Carry", qtd: 200, unidade: "m", cargas: ["2 × 24 kg", "2 × 16 kg", "2 × 32 kg", "2 × 24 kg"]),
        Estacao(chave: "lunges", nome: "Sandbag Lunges", qtd: 100, unidade: "m", cargas: ["20 kg", "10 kg", "30 kg", "20 kg"]),
        Estacao(chave: "wallballs", nome: "Wall Balls", qtd: 100, unidade: "reps", cargas: ["6 kg", "4 kg", "9 kg", "6 kg"]),
    ]
}

struct Etapa: Identifiable, Codable {
    let id: Int
    let chave: String // "run" ou a chave da estação
    let nome: String
    let detalhe: String
    /// Só nas corridas (m)
    let metros: Double
    /// Tipo da etapa quando vem de um treino montado no iPhone
    var tipo: String?
    var corrida: Bool { chave == "run" }
}

struct Trecho: Codable, Equatable {
    let chave: String
    let segundos: Double
    let metros: Double
}

/// Estado da prova. Só contas: quem grava é o Treino.
struct Prova: Codable {
    let divisao: Divisao
    let formato: FormatoHyrox
    var trechos: [Trecho] = []
    var inicioTempo: Double = 0
    var inicioDistancia: Double = 0
    /// Para desfazer um toque sem querer
    var inicios: [[Double]] = []

    /// Treino com estações montado no iPhone
    var plano: Plano?

    init(plano p: Plano) {
        divisao = .openM
        formato = .completo
        plano = p
    }

    init(divisao: Divisao, formato: FormatoHyrox) {
        self.divisao = divisao
        self.formato = formato
    }

    var etapas: [Etapa] {
        if let plano {
            return plano.etapas.enumerated().map { i, e in
                Etapa(id: i, chave: e.tipo == "station" ? e.estacao ?? "estacao" : e.metros != nil ? "run" : "tempo", nome: e.nome, detalhe: e.quanto, metros: e.metros ?? 0, tipo: e.tipo)
            }
        }
        let meio = formato == .meio
        let d = Divisao.allCases.firstIndex(of: divisao) ?? 0
        var lista: [Etapa] = []
        for (i, e) in Estacao.todas.enumerated() {
            if formato != .estacoes {
                lista.append(Etapa(id: lista.count, chave: "run", nome: "Corrida \(i + 1)", detalhe: meio ? "500 m" : "1 km", metros: meio ? 500 : 1000))
            }
            let q = meio ? e.qtd / 2 : e.qtd
            let quanto = "\(q) \(e.unidade)" + (e.cargas.isEmpty ? "" : " · \(e.cargas[d])")
            lista.append(Etapa(id: lista.count, chave: e.chave, nome: e.nome, detalhe: quanto, metros: 0))
        }
        return lista
    }

    var atual: Etapa? { trechos.count < etapas.count ? etapas[trechos.count] : nil }
    var proxima: Etapa? { trechos.count + 1 < etapas.count ? etapas[trechos.count + 1] : nil }
    var terminou: Bool { trechos.count >= etapas.count }
    var tempoCorrida: Double { trechos.filter { $0.chave == "run" }.reduce(0) { $0 + $1.segundos } }
    var tempoEstacoes: Double { trechos.filter { $0.chave != "run" }.reduce(0) { $0 + $1.segundos } }
    var metros: Double { trechos.reduce(0) { $0 + $1.metros } }

    /// Fecha a etapa atual. `distancia` é a medida pelo relógio desde o começo do treino.
    mutating func avancar(tempo: Double, distancia: Double) {
        guard let e = atual else { return }
        let medido = max(0, distancia - inicioDistancia)
        // Dentro do ginásio o relógio estima pela passada. Se a medida é plausível, vale a distância oficial.
        // Se ele não mediu quase nada (sensor sem sinal), vale a oficial quando o tempo é possível (até 2'30 por km).
        let semMedida = medido < e.metros * 0.05 && tempo - inicioTempo >= e.metros * 0.15
        let m = !e.corrida ? 0 : medido >= e.metros * 0.6 || semMedida ? e.metros : medido
        inicios.append([inicioTempo, inicioDistancia])
        trechos.append(Trecho(chave: e.chave, segundos: max(0, tempo - inicioTempo), metros: m))
        inicioTempo = tempo
        inicioDistancia = distancia
    }

    mutating func desfazer() {
        guard !trechos.isEmpty, let i = inicios.popLast() else { return }
        trechos.removeLast()
        inicioTempo = i[0]
        inicioDistancia = i[1]
    }

    /// Parou no meio: guarda o pedaço da etapa atual (nunca com mais metros do que o relógio mediu).
    mutating func fecharParcial(tempo: Double, distancia: Double) {
        guard let e = atual, tempo - inicioTempo > 5 else { return }
        let medido = max(0, distancia - inicioDistancia)
        trechos.append(Trecho(chave: e.chave, segundos: tempo - inicioTempo, metros: e.corrida ? min(medido, e.metros) : 0))
    }

    /// Texto que vai junto do treino no app Saúde e o iPhone lê (src/lib/watch-hyrox.ts).
    var paraSaude: String {
        let l = trechos.map { String(format: "[\"%@\",%.1f,%.0f]", locale: Locale(identifier: "en_US_POSIX"), $0.chave, $0.segundos, $0.metros) }
        return "{\"v\":1,\"d\":\"\(divisao.rawValue)\",\"f\":\"\(formato.rawValue)\",\"l\":[\(l.joined(separator: ","))]}"
    }

    /// Marca que vai no treino: HYROX da casa ou treino montado
    var marcas: [String: Any] {
        guard let plano else { return ["FlowritmoHyrox": paraSaude] }
        let l: [[Any?]] = zip(plano.etapas, trechos).map { e, r in [e.tipo, e.nome, e.pace, (r.segundos * 10).rounded() / 10, r.metros.rounded(), e.estacao] }
        return Plano.marca(chave: plano.chave, nome: plano.nome, linhas: l).map { ["FlowritmoPlano": $0] } ?? [:]
    }

    // MARK: sobreviver se o app cair no meio da prova

    private static let lugar = "provaHyrox"
    func guardar() { UserDefaults.standard.set(try? JSONEncoder().encode(self), forKey: Self.lugar) }
    static func guardada() -> Prova? {
        UserDefaults.standard.data(forKey: lugar).flatMap { try? JSONDecoder().decode(Prova.self, from: $0) }
    }
    static func esquecer() { UserDefaults.standard.removeObject(forKey: lugar) }
}
