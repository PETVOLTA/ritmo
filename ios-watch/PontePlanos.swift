import Foundation
import WatchConnectivity

/// Recebe do iPhone os treinos montados e guarda no relógio: depois disso funcionam sem o iPhone por perto.
final class PontePlanos: NSObject, ObservableObject, WCSessionDelegate {
    static let shared = PontePlanos()
    @Published private(set) var planos: [Plano] = []
    /// WODs do Cross: os da pessoa e os clássicos
    @Published private(set) var wods: [Wod] = []
    private let lugar = "planosDoIPhone"

    override init() {
        super.init()
        if let j = UserDefaults.standard.string(forKey: lugar) { planos = Plano.ler(j) ?? []; wods = Wod.ler(j) }
        #if targetEnvironment(simulator)
        if UserDefaults.standard.bool(forKey: "planoTeste") { planos = Plano.ler(Self.exemplo) ?? []; wods = Wod.ler(Self.exemploWods) }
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
        let w = Wod.ler(j)
        DispatchQueue.main.async { self.planos = p; self.wods = w }
    }

    func session(_ s: WCSession, activationDidCompleteWith estado: WCSessionActivationState, error: Error?) { receber(s.receivedApplicationContext) }
    func session(_ s: WCSession, didReceiveApplicationContext c: [String: Any]) { receber(c) }

    #if targetEnvironment(simulator)
    static let exemploWods = #"{"c":[{"k":"seg","n":"WOD de segunda","f":"amrap","m":12,"r":1,"c":60,"t":20,"d":10,"v":"Rx","x":[["10","Thruster","43 kg"]]},{"k":"fran","n":"Fran","f":"fortime","m":0,"r":1,"c":60,"t":20,"d":10,"v":"Rx","x":[["21-15-9","Thruster","43 kg"],["21-15-9","Pull-up",""]],"b":"4:52"},{"k":"cindy","n":"Cindy","f":"amrap","m":20,"r":1,"c":60,"t":20,"d":10,"v":"Rx","x":[["5","Pull-up",""],["10","Push-up",""],["15","Air Squat",""]]},{"k":"grace","n":"Grace","f":"fortime","m":0,"r":1,"c":60,"t":20,"d":10,"v":"Rx","x":[["30","Clean and Jerk","61 kg"]]},{"k":"helen","n":"Helen","f":"fortime","m":0,"r":3,"c":60,"t":20,"d":10,"v":"Rx","x":[["400 m","Corrida",""],["21","Kettlebell Swing","24 kg"],["12","Pull-up",""]]},{"k":"annie","n":"Annie","f":"fortime","m":0,"r":1,"c":60,"t":20,"d":10,"v":"Rx","x":[["50-40-30-20-10","Double Under",""],["50-40-30-20-10","Sit-up",""]]}]}"#
    /// Só para o teste no simulador; tests/watch-plan.test.ts confere que é igual ao que o iPhone manda.
    static let exemplo = #"{"v":1,"w":[{"k":"teste:8ds9y7","n":"Teste curto","t":5,"s":[["warmup","Aquecimento",null,60,null,null,null],["work","Tiro 1 de 2",150,null,330,null,null],["rest","Descanso 1 de 2",null,45,null,null,null],["work","Tiro 2 de 2",150,null,330,null,null]]}]}"#
    #endif
}
