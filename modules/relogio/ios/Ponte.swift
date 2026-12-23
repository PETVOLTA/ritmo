import Foundation
import WatchConnectivity

/// Conversa com o app do relógio. Guarda sempre o último pacote: se o relógio não estiver pronto
/// (ou o app ainda não estiver instalado nele), manda assim que ficar.
final class Ponte: NSObject, WCSessionDelegate {
  static let shared = Ponte()
  private var pacote: [String: Any]?
  private let fila = DispatchQueue(label: "flowritmo.relogio")

  func enviar(_ treinos: String) {
    guard WCSession.isSupported() else { return }
    fila.async {
      self.pacote = ["treinos": treinos]
      let s = WCSession.default
      if s.delegate !== self { s.delegate = self }
      if s.activationState == .activated { self.mandar(s) } else { s.activate() }
    }
  }

  private func mandar(_ s: WCSession) {
    guard s.isPaired, s.isWatchAppInstalled, let p = pacote else { return }
    do {
      try s.updateApplicationContext(p)
      pacote = nil
    } catch {
      // fica guardado para a próxima mudança de estado
    }
  }

  func session(_ session: WCSession, activationDidCompleteWith state: WCSessionActivationState, error: Error?) {
    fila.async { if state == .activated { self.mandar(session) } }
  }
  func sessionWatchStateDidChange(_ session: WCSession) {
    fila.async { if session.activationState == .activated { self.mandar(session) } }
  }
  func sessionDidBecomeInactive(_ session: WCSession) {}
  func sessionDidDeactivate(_ session: WCSession) { session.activate() } // trocou de relógio
}
