import Foundation

/// Cross no relógio. As contas são as mesmas do iPhone (src/lib/cross-plan.ts);
/// ios-watch-teste/CrossTeste.swift confere com os casos gerados por tests/cross.test.ts.
enum FormatoCross: String, CaseIterable, Identifiable, Codable {
    case fortime, amrap, emom, tabata
    var id: String { rawValue }
    var nome: String {
        switch self {
        case .fortime: return "For Time"
        case .amrap: return "AMRAP"
        case .emom: return "EMOM"
        case .tabata: return "Tabata"
        }
    }
    var descricao: String {
        switch self {
        case .fortime: return "termine no menor tempo"
        case .amrap: return "máximo de rounds"
        case .emom: return "a cada minuto"
        case .tabata: return "20 s forte, 10 s leve"
        }
    }
}

struct MovCross: Codable, Equatable {
    let qtd: String
    let nome: String
    let carga: String
    var curto: String { qtd.isEmpty ? nome : "\(qtd) \(nome)" }
}

struct EstadoWod: Equatable {
    var acabou = false
    var grande = 0
    var desce = false
    var bloco = 1
    var blocos = 1
    var descanso = false
    var mov: MovCross?
    var prox: MovCross?
}

enum AvisoWod: String { case tres = "3", dois = "2", um = "1", bloco, descanso, minuto, fim }

struct Wod: Codable, Equatable, Identifiable {
    var chave = ""
    var nome = ""
    var formato: FormatoCross
    var minutos = 0
    var rounds = 1
    var cada = 60
    var forte = 20
    var leve = 10
    var nivel = "Rx"
    var movs: [MovCross] = []
    /// Melhor resultado, já em texto, que o iPhone mandou
    var melhor: String?
    var id: String { chave.isEmpty ? nome + titulo : chave }

    /// Cronômetro puro, começado direto no relógio
    static func rapido(_ f: FormatoCross, minutos: Int = 0) -> Wod {
        var w = Wod(formato: f)
        w.minutos = minutos
        if f == .tabata { w.rounds = 8 }
        w.nome = w.titulo
        return w
    }

    init(formato f: FormatoCross) { formato = f }

    init?(_ j: [String: Any]) {
        guard let f = (j["f"] as? String).flatMap(FormatoCross.init(rawValue:)), let n = j["n"] as? String else { return nil }
        let num = { (k: String, d: Int) -> Int in (j[k] as? NSNumber)?.intValue ?? d }
        formato = f
        chave = j["k"] as? String ?? ""
        nome = n
        minutos = max(0, num("m", 0))
        rounds = max(1, num("r", 1))
        cada = max(5, num("c", 60))
        forte = max(1, num("t", 20))
        leve = max(0, num("d", 10))
        nivel = j["v"] as? String ?? "Rx"
        melhor = j["b"] as? String
        movs = (j["x"] as? [[Any]] ?? []).compactMap { m in
            guard m.count >= 3, let q = m[0] as? String, let n = m[1] as? String, let c = m[2] as? String else { return nil }
            return MovCross(qtd: q, nome: n, carga: c)
        }
        if (formato == .amrap || formato == .emom) && minutos < 1 { return nil }
    }

    /// A lista vem no mesmo pacote dos treinos montados
    static func ler(_ json: String) -> [Wod] {
        let j = (try? JSONSerialization.jsonObject(with: Data(json.utf8))) as? [String: Any]
        return (j?["c"] as? [[String: Any]] ?? []).compactMap(Wod.init)
    }

    var paraJSON: [String: Any] {
        ["k": chave, "n": nome, "f": formato.rawValue, "m": minutos, "r": rounds, "c": cada, "t": forte, "d": leve, "v": nivel, "x": movs.map { [$0.qtd, $0.nome, $0.carga] }]
    }

    var titulo: String {
        switch formato {
        case .fortime: return formato.nome + (rounds > 1 ? " · \(rounds) rounds" : "") + (minutos > 0 ? " · limite \(minutos) min" : "")
        case .tabata: return "\(formato.nome) · \(rounds) rounds"
        case .amrap, .emom: return "\(formato.nome) \(minutos) min"
        }
    }

    /// Segundos; nil = só acaba no toque
    var duracao: Double? {
        if formato == .tabata { return Double(max(1, rounds) * max(1, movs.count) * (forte + leve) - leve) }
        return minutos > 0 ? Double(minutos * 60) : nil
    }

    /// `e` = segundos desde o começo do WOD
    func estado(_ e: Double) -> EstadoWod {
        let total = duracao
        var r = EstadoWod()
        r.acabou = total.map { e >= $0 } ?? false
        let t = max(0, total.map { min(e, $0) } ?? e)
        if formato == .fortime { r.grande = Int(t); return r }
        let fim = total ?? 0
        r.desce = true
        if formato == .amrap { r.grande = Int((fim - t).rounded(.up)); return r }
        let ciclo = Double(formato == .emom ? max(5, cada) : forte + leve)
        r.blocos = formato == .emom ? max(1, Int((fim / ciclo).rounded(.up))) : max(1, rounds) * max(1, movs.count)
        let i = min(r.blocos - 1, Int(t / ciclo))
        let dentro = t - Double(i) * ciclo
        r.bloco = i + 1
        r.descanso = formato == .tabata && dentro >= Double(forte) && !r.acabou
        let fimBloco = formato == .emom ? min(ciclo, fim - Double(i) * ciclo) : r.descanso ? ciclo : Double(forte)
        r.grande = r.acabou ? 0 : Int((fimBloco - dentro).rounded(.up))
        r.mov = movimento(i, r.blocos)
        r.prox = movimento(i + 1, r.blocos)
        return r
    }

    /// No Tabata, faz todas as voltas de um movimento e passa para o seguinte
    private func movimento(_ k: Int, _ blocos: Int) -> MovCross? {
        guard !movs.isEmpty, k < blocos else { return nil }
        return movs[formato == .emom ? k % movs.count : k / max(1, rounds)]
    }

    /// O que aconteceu entre dois instantes. Pulo grande avisa só o mais novo.
    func aviso(_ antes: Double, _ agora: Double) -> AvisoWod? {
        guard agora > antes else { return nil }
        let a = estado(antes), b = estado(agora)
        if a.acabou { return nil }
        if b.acabou { return .fim }
        if formato == .emom || formato == .tabata {
            if b.bloco != a.bloco { return .bloco }
            if b.descanso, !a.descanso { return .descanso }
            return b.grande != a.grande ? AvisoWod(rawValue: "\(b.grande)") : nil
        }
        guard let total = duracao else { return nil }
        let falta = Int((total - agora).rounded(.up)), faltava = Int((total - antes).rounded(.up))
        if falta == faltava { return nil }
        if falta <= 60, faltava > 60, total > 120 { return .minuto }
        return AvisoWod(rawValue: "\(falta)")
    }

    var contaRounds: Bool { formato == .amrap || (formato == .fortime && rounds > 1) }
}

struct ParteCross: Codable, Equatable {
    let tipo: String // aquecimento, forca, wod, alongamento, livre
    let nome: String
    let ini: Double
    var fim: Double?
    var wod: Wod?
    var rounds: [Double] = []
    var reps = 0
    var parou: Double?

    /// Segundos de WOD; negativo na contagem para começar
    func tempoWod(_ t: Double) -> Double {
        if let parou { return parou }
        let e = t - ini - SessaoCross.preparo
        return min(e, wod?.duracao ?? e)
    }
    func acabou(_ t: Double) -> Bool {
        guard let wod else { return false }
        return parou != nil || wod.estado(tempoWod(t)).acabou
    }

    /// Mesmo texto do iPhone
    func placar(_ t: Double) -> String {
        guard let wod else { return tempoCurto(t - ini) }
        let s = max(0, tempoWod(t))
        let texto = "\(rounds.count) round\(rounds.count == 1 ? "" : "s")" + (reps > 0 ? " + \(reps)" : "")
        let completo = wod.completo(s)
        switch wod.formato {
        case .amrap: return texto
        case .fortime: return completo ? tempoCurto(s) : "limite · " + (!rounds.isEmpty || wod.rounds > 1 ? texto : "\(reps) reps")
        case .emom, .tabata: return completo ? "completo" : tempoCurto(s)
        }
    }
}

extension Wod {
    func completo(_ s: Double) -> Bool {
        guard let d = duracao else { return true }
        return formato == .fortime ? s < d : s >= d
    }
}

/// O treino inteiro. Os tempos são do cronômetro do relógio, que já desconta as pausas.
struct SessaoCross: Codable, Equatable {
    static let preparo = 10.0
    static let tipos: [(tipo: String, nome: String)] = [("aquecimento", "Aquecimento"), ("forca", "Força"), ("livre", "Técnica"), ("alongamento", "Alongamento")]

    var soWod: Bool
    private(set) var partes: [ParteCross] = []

    init(soWod: Bool = false) { self.soWod = soWod }
    init(wod: Wod) {
        soWod = true
        partes = [ParteCross(tipo: "wod", nome: wod.nome, ini: 0, wod: wod)]
    }

    var atual: ParteCross? { partes.last.flatMap { $0.fim == nil ? $0 : nil } }

    mutating func fecharParte(_ t: Double) {
        guard var p = atual else { return }
        if p.wod != nil, p.parou == nil { p.parou = max(0, p.tempoWod(t)) }
        p.fim = max(p.ini, t)
        partes[partes.count - 1] = p
    }
    mutating func novaParte(_ tipo: String, _ nome: String, _ t: Double) {
        fecharParte(t)
        partes.append(ParteCross(tipo: tipo, nome: nome, ini: t))
    }
    mutating func comecarWod(_ w: Wod, _ t: Double) {
        fecharParte(t)
        partes.append(ParteCross(tipo: "wod", nome: w.nome, ini: t, wod: w))
    }
    mutating func maisRound(_ t: Double) {
        guard let p = atual, let w = p.wod, w.contaRounds, !p.acabou(t), p.tempoWod(t) > 0 else { return }
        let i = partes.count - 1
        partes[i].rounds.append((p.tempoWod(t) * 10).rounded() / 10)
        if w.formato == .fortime, partes[i].rounds.count >= w.rounds { partes[i].parou = p.tempoWod(t) }
    }
    mutating func menosRound() {
        guard let p = atual, let w = p.wod, !p.rounds.isEmpty else { return }
        let i = partes.count - 1
        partes[i].rounds.removeLast()
        if w.formato == .fortime { partes[i].parou = nil }
    }
    mutating func terminar(_ t: Double) {
        guard let p = atual, p.wod != nil, !p.acabou(t), p.tempoWod(t) > 0 else { return }
        partes[partes.count - 1].parou = p.tempoWod(t)
    }
    /// Parou ainda na contagem: como se não tivesse começado
    mutating func desistir() { if atual?.wod != nil { partes.removeLast() } }
    mutating func mudarReps(_ n: Int) { if atual?.wod != nil { partes[partes.count - 1].reps = min(9999, max(0, n)) } }

    /// Vai junto do treino no app Saúde; o iPhone lê em src/lib/cross-plan.ts (crossDoRelogio).
    func paraSaude(_ total: Double) -> String? {
        var s = self
        s.fecharParte(total)
        let linhas: [[Any]] = s.partes.compactMap { p -> [Any]? in
            let seg = (p.fim ?? total) - p.ini
            if let w = p.wod {
                let r = p.parou ?? 0
                guard r > 0 else { return nil }
                let placar: [Any] = [p.rounds.count, p.reps, (r * 10).rounded() / 10, w.completo(r)]
                return [p.tipo, p.nome, Int(r.rounded()), w.paraJSON, placar] as [Any]
            }
            return seg >= 5 ? [p.tipo, p.nome, Int(seg.rounded()), NSNull(), NSNull()] as [Any] : nil
        }
        let j: [String: Any] = ["v": 1, "t": Int(total.rounded()), "s": soWod, "p": linhas]
        return (try? JSONSerialization.data(withJSONObject: j, options: [.sortedKeys])).flatMap { String(data: $0, encoding: .utf8) }
    }

    // MARK: sobreviver se o app cair no meio do treino

    private static let lugar = "treinoCross"
    func guardar() { UserDefaults.standard.set(try? JSONEncoder().encode(self), forKey: Self.lugar) }
    static func guardada() -> SessaoCross? {
        UserDefaults.standard.data(forKey: lugar).flatMap { try? JSONDecoder().decode(SessaoCross.self, from: $0) }
    }
    static func esquecer() { UserDefaults.standard.removeObject(forKey: lugar) }
}

/// "7:24", igual ao iPhone
func tempoCurto(_ s: Double) -> String {
    let t = max(0, Int(s))
    return t >= 3600 ? String(format: "%d:%02d:%02d", t / 3600, (t % 3600) / 60, t % 60) : String(format: "%d:%02d", t / 60, t % 60)
}
