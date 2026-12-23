import Foundation

/// Treino montado no iPhone. O pacote vem de src/lib/watch-plan.ts.
struct EtapaPlano: Codable, Equatable {
    let tipo: String // warmup, work, rest, cooldown, run, station
    let nome: String
    let metros: Double?
    let segundos: Double?
    /// s/km
    let pace: Double?
    let detalhe: String?
    let estacao: String?

    var quanto: String {
        if let d = detalhe, tipo == "station" { return d }
        if let m = metros { return Self.distancia(m) }
        if let s = segundos { return Self.duracao(s) }
        return ""
    }
    static func distancia(_ m: Double) -> String {
        guard m >= 1000 else { return "\(Int(m.rounded())) m" }
        let km = (m / 100).rounded() / 10
        return (km == km.rounded() ? "\(Int(km))" : String(format: "%.1f", km).replacingOccurrences(of: ".", with: ",")) + " km"
    }
    static func duracao(_ s: Double) -> String {
        let t = Int(s.rounded())
        return t % 60 == 0 ? "\(t / 60) min" : String(format: "%d:%02d", t / 60, t % 60)
    }
}

struct Plano: Codable, Equatable, Identifiable {
    let chave: String
    let nome: String
    /// Folga do pace (s/km)
    let tolerancia: Double
    let etapas: [EtapaPlano]
    var id: String { chave }
    /// Com estação no meio, cada etapa termina no toque, como no HYROX.
    var temEstacao: Bool { etapas.contains { $0.tipo == "station" } }
    var resumo: String {
        let m = etapas.reduce(0) { $0 + ($1.metros ?? 0) }
        let n = etapas.count == 1 ? "1 etapa" : "\(etapas.count) etapas"
        return m > 0 ? "\(n) · \(EtapaPlano.distancia(m))" : n
    }

    static func ler(_ json: String) -> [Plano]? {
        guard let j = try? JSONSerialization.jsonObject(with: Data(json.utf8)) as? [String: Any],
              (j["v"] as? NSNumber)?.intValue == 1, let w = j["w"] as? [[String: Any]] else { return nil }
        return w.compactMap { p in
            guard let k = p["k"] as? String, let n = p["n"] as? String, let s = p["s"] as? [[Any]] else { return nil }
            let e: [EtapaPlano] = s.compactMap { x in
                guard x.count >= 7, let tipo = x[0] as? String, let nome = x[1] as? String else { return nil }
                let num = { (i: Int) -> Double? in (x[i] as? NSNumber)?.doubleValue }
                return EtapaPlano(tipo: tipo, nome: nome, metros: num(2), segundos: num(3), pace: num(4), detalhe: x[5] as? String, estacao: x[6] as? String)
            }
            return e.isEmpty || e.count != s.count ? nil : Plano(chave: k, nome: n, tolerancia: (p["t"] as? NSNumber)?.doubleValue ?? 5, etapas: e)
        }
    }

    /// Texto que vai junto do treino no app Saúde: [tipo, nome, pace alvo, segundos, metros, estação]
    static func marca(chave: String, nome: String, linhas: [[Any?]]) -> String? {
        let l = linhas.map { $0.map { $0 ?? NSNull() } }
        guard let d = try? JSONSerialization.data(withJSONObject: ["v": 1, "k": chave, "n": nome, "l": l] as [String: Any], options: [.sortedKeys]) else { return nil }
        return String(data: d, encoding: .utf8)
    }
}

struct TrechoGuia: Codable, Equatable {
    let etapa: Int
    let segundos: Double
    let metros: Double
}

enum AvisoGuia: Equatable { case etapa, fim, regressiva, acelere, segure, noRitmo }

/// Guia do treino: sabe em que etapa você está e quando trocar. Só contas (testado em ios-watch-teste/GuiaTeste.swift).
struct Guia: Codable {
    let plano: Plano
    private(set) var trechos: [TrechoGuia] = []
    private(set) var inicioT = 0.0
    private(set) var inicioD = 0.0
    private(set) var alerta: String? // "rapido", "lento", "ok"
    private var antT = 0.0
    private var antD = 0.0
    private var alertaT = -999.0
    private var bip = 0

    init(_ p: Plano) { plano = p }

    var indice: Int { trechos.count }
    var atual: EtapaPlano? { indice < plano.etapas.count ? plano.etapas[indice] : nil }
    var proxima: EtapaPlano? { indice + 1 < plano.etapas.count ? plano.etapas[indice + 1] : nil }
    var terminou: Bool { indice >= plano.etapas.count }

    /// Quanto falta na etapa: metros ou segundos
    func falta(t: Double, d: Double) -> Double {
        guard let e = atual else { return 0 }
        if let m = e.metros { return max(0, m - (d - inicioD)) }
        return max(0, (e.segundos ?? 0) - (t - inicioT))
    }

    func parte(t: Double, d: Double) -> Double {
        guard let e = atual else { return 1 }
        let total = e.metros ?? e.segundos ?? 0
        return total > 0 ? min(1, max(0, 1 - falta(t: t, d: d) / total)) : 0
    }

    /// t = segundos de treino (sem pausas), d = metros, vel = m/s agora
    mutating func tick(t: Double, d: Double, vel: Double) -> [AvisoGuia] {
        var avisos: [AvisoGuia] = []
        defer { antT = t; antD = max(antD, d) }
        while let e = atual {
            if let m = e.metros {
                let alvo = inicioD + m
                guard d >= alvo else { break }
                // a medida chega aos pulos: calcula a hora exata em que a distância foi completada
                let f = d > antD ? min(1, max(0, (alvo - antD) / (d - antD))) : 1
                fechar(t: max(inicioT, antT + f * (t - antT)), d: alvo)
            } else if let s = e.segundos, s > 0 {
                let alvo = inicioT + s
                guard t >= alvo else { break }
                let f = t > antT ? min(1, max(0, (alvo - antT) / (t - antT))) : 1
                fechar(t: alvo, d: max(inicioD, antD + f * max(0, d - antD)))
            } else {
                break // etapa sem fim marcado: só no toque
            }
            avisos = [terminou ? .fim : .etapa]
        }
        guard avisos.isEmpty, let e = atual else { return avisos }

        if e.metros == nil, let s = e.segundos {
            let r = Int((s - (t - inicioT)).rounded(.up))
            if (1...3).contains(r), r != bip { bip = r; avisos.append(.regressiva) }
        }
        // pace fora do alvo: depois de 20 s e 50 m na etapa, no máximo a cada 25 s
        guard let alvo = e.pace, vel > 0.5, t - inicioT >= 20, d - inicioD >= 50 else { return avisos }
        let pace = 1000 / vel
        let estado = pace > alvo + plano.tolerancia ? "lento" : pace < alvo - plano.tolerancia ? "rapido" : "ok"
        if estado == "ok" {
            if alerta == "lento" || alerta == "rapido" { avisos.append(.noRitmo) }
            alerta = "ok"
        } else if t - alertaT >= 25 {
            alerta = estado
            alertaT = t
            avisos.append(estado == "lento" ? .acelere : .segure)
        }
        return avisos
    }

    mutating func pular(t: Double, d: Double) {
        guard !terminou else { return }
        fechar(t: max(inicioT, t), d: max(inicioD, d))
        antT = t
        antD = d
    }

    mutating func fecharParcial(t: Double, d: Double) {
        guard !terminou, d - inicioD > 10 || t - inicioT > 5 else { return }
        fechar(t: max(inicioT, t), d: max(inicioD, d))
    }

    private mutating func fechar(t: Double, d: Double) {
        trechos.append(TrechoGuia(etapa: indice, segundos: t - inicioT, metros: d - inicioD))
        inicioT = t
        inicioD = d
        alerta = nil
        alertaT = t
        bip = 0
    }

    var paraSaude: String? {
        Plano.marca(chave: plano.chave, nome: plano.nome, linhas: trechos.map {
            let e = plano.etapas[$0.etapa]
            return [e.tipo, e.nome, e.pace, ($0.segundos * 10).rounded() / 10, $0.metros.rounded(), e.estacao]
        })
    }

    private static let lugar = "guiaTreino"
    func guardar() { UserDefaults.standard.set(try? JSONEncoder().encode(self), forKey: Self.lugar) }
    static func guardada() -> Guia? {
        UserDefaults.standard.data(forKey: lugar).flatMap { try? JSONDecoder().decode(Guia.self, from: $0) }
    }
    static func esquecer() { UserDefaults.standard.removeObject(forKey: lugar) }
}
