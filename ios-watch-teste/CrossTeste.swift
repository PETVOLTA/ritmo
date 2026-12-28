import XCTest

/// Confere as contas do Cross com as do iPhone (casos gerados por tests/cross.test.ts).
final class ACrossTeste: XCTestCase {
    private func json(_ s: String) -> Any { try! JSONSerialization.jsonObject(with: Data(s.utf8)) }

    func testMesmasContasDoIPhone() {
        for c in json(CrossCasos.casos) as! [[String: Any]] {
            let w = Wod(c["w"] as! [String: Any])!
            XCTAssertEqual(w.titulo, c["n"] as! String)
            XCTAssertEqual(NSDictionary(dictionary: w.paraJSON), NSDictionary(dictionary: c["w"] as! [String: Any]))
            for l in c["e"] as! [[Any]] {
                let t = (l[0] as! NSNumber).doubleValue, e = w.estado(t)
                let meu: [Any] = [t, e.acabou, e.grande, e.desce, e.bloco, e.blocos, e.descanso, e.mov?.nome ?? "", e.prox?.nome ?? ""]
                XCTAssertEqual(meu as NSArray, l as NSArray, "\(w.titulo) em \(t)")
            }
            var avisos = ""
            for i in 0..<Int(((w.duracao ?? 400) + 2) * 4) { avisos += w.aviso(Double(i) / 4, Double(i + 1) / 4).map { String($0.rawValue.prefix(1)) } ?? "" }
            XCTAssertEqual(avisos, c["a"] as! String, w.titulo)
        }
    }

    func testMesmoResultado() {
        let casos = json(CrossCasos.casos) as! [[String: Any]]
        let wod = { (i: Int) in Wod(casos[i]["w"] as! [String: Any])! }
        var s = SessaoCross()
        s.novaParte("aquecimento", "Aquecimento", 0)
        s.comecarWod(wod(0), 310)
        for t in [315, 420, 520.5, 640] { s.maisRound(t) }
        s.menosRound()
        s.mudarReps(8)
        XCTAssertEqual(s.atual?.placar(900), "2 rounds + 8")
        s.comecarWod(wod(3), 1100)
        for t in [1200, 1300, 1422.5, 1430] { s.maisRound(t) }
        XCTAssertEqual(s.atual?.placar(1431), "5:12")
        s.comecarWod(wod(5), 1500)
        s.terminar(1505)
        s.terminar(1802.5)
        s.novaParte("alongamento", "Alongamento", 1900)
        XCTAssertEqual(json(s.paraSaude(2200)!) as! NSDictionary, json(CrossCasos.saude) as! NSDictionary)
        s.comecarWod(wod(5), 2201)
        s.desistir()
        XCTAssertNil(s.atual)
        XCTAssertEqual(s.partes.count, 5)
    }
}
