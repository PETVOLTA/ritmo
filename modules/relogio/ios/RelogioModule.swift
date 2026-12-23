import ExpoModulesCore

public class RelogioModule: Module {
  public func definition() -> ModuleDefinition {
    Name("Relogio")

    Function("enviarTreinos") { (json: String) in
      Ponte.shared.enviar(json)
    }
  }
}
