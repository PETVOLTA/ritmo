import Foundation
import WatchConnectivity

/// Recebe do iPhone os treinos montados e guarda no relógio: depois disso funcionam sem o iPhone por perto.
final class PontePlanos: NSObject, ObservableObject, WCSessionDelegate {
    static let shared = PontePlanos()
    @Published private(set) var planos: [Plano] = []
    private let lugar = "planosDoIPhone"

    override init() {
        super.init()
        if let j = UserDefaults.standard.string(forKey: lugar) { planos = Plano.ler(j) ?? [] }
        #if targetEnvironment(simulator)
        if UserDefaults.standard.bool(forKey: "planoTeste") { planos = Plano.ler(Self.exemplo) ?? [] }
        #endif
    }

    func ligar() {
        guard WCSession.isSupported() else { return }
        WCSession.default.delegate = self
        WCSession.default.activate()
    }

    private func receber(_ c: [String: Any]) {
        guard let j = c["treinos"] as? String, let p = Plano.ler(j) else { return }
        UserDefaults.standard.set(j, forKey: lugar)
        DispatchQueue.main.async { self.planos = p }
    }

    func session(_ s: WCSession, activationDidCompleteWith estado: WCSessionActivationState, error: Error?) { receber(s.receivedApplicationContext) }
    func session(_ s: WCSession, didReceiveApplicationContext c: [String: Any]) { receber(c) }

    #if targetEnvironment(simulator)
    /// Só para o teste no simulador; tests/watch-plan.test.ts confere que é igual ao que o iPhone manda.
    static let exemplo = #"{"v":1,"w":[{"k":"teste:8ds9y7","n":"Teste curto","t":5,"s":[["warmup","Aquecimento",null,60,null,null,null],["work","Tiro 1 de 2",150,null,330,null,null],["rest","Descanso 1 de 2",null,45,null,null,null],["work","Tiro 2 de 2",150,null,330,null,null]]}]}"#
    #endif
}
