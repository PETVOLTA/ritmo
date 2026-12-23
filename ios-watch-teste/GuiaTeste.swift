import XCTest

/// Contas do treino guiado (Planos.swift entra neste alvo também).
final class AGuiaTeste: XCTestCase {
    func plano() -> Plano {
        let e = { (t: String, n: String, m: Double?, s: Double?, p: Double?) in EtapaPlano(tipo: t, nome: n, metros: m, segundos: s, pace: p, detalhe: nil, estacao: nil) }
        return Plano(chave: "x:1", nome: "Tiros \"teste\"", tolerancia: 5, etapas: [e("warmup", "Aquecimento", nil, 60, nil), e("work", "Tiro 1 de 2", 400, nil, 240), e("rest", "Descanso 1 de 2", nil, 30, nil), e("work", "Tiro 2 de 2", 400, nil, 240)])
    }

    func testEtapasExatas() {
        var g = Guia(plano())
        var avisos: [AvisoGuia] = []
        // 4 m/s medidos aos pulos de 5 s: as etapas têm que fechar no ponto exato mesmo assim
        var t = 0.0
        while !g.terminou, t < 1000 { t += 5; avisos += g.tick(t: t, d: t * 4, vel: 4) }
        XCTAssertEqual(g.trechos.map { $0.segundos.rounded() }, [60, 100, 30, 100])
        XCTAssertEqual(g.trechos.map { $0.metros.rounded() }, [240, 400, 120, 400])
        XCTAssertEqual(avisos.filter { $0 == .etapa }.count, 3)
        XCTAssertEqual(avisos.last, .fim)
        XCTAssertTrue(g.paraSaude!.contains("\"Tiros \\\"teste\\\"\""))
        XCTAssertTrue(g.paraSaude!.contains("[\"work\",\"Tiro 1 de 2\",240,100,400,null]"), g.paraSaude!)
    }

    func testAvisos() {
        var g = Guia(plano())
        var avisos: [AvisoGuia] = []
        for t in 1...60 { avisos += g.tick(t: Double(t), d: Double(t) * 2, vel: 2) }
        XCTAssertEqual(avisos, [.regressiva, .regressiva, .regressiva, .etapa])
        avisos = []
        // tiro a 5'33 com alvo de 4'00: avisa aos 25 s e repete no máximo a cada 25 s
        for t in 61...120 { avisos += g.tick(t: Double(t), d: 120 + Double(t - 60) * 3, vel: 3) }
        XCTAssertEqual(avisos, [.acelere, .acelere])
        XCTAssertEqual(g.tick(t: 121, d: 304, vel: 1000 / 240), [.noRitmo])
        g.pular(t: 125, d: 320)
        XCTAssertEqual(g.atual?.nome, "Descanso 1 de 2")
        XCTAssertEqual(g.falta(t: 135, d: 330), 20)
        g.fecharParcial(t: 140, d: 340)
        XCTAssertEqual(g.trechos.count, 3)
        XCTAssertEqual(try JSONDecoder().decode(Guia.self, from: JSONEncoder().encode(g)).trechos, g.trechos)
    }
}
