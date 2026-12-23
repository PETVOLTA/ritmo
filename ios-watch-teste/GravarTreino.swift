import XCTest

/// Robô do simulador: aceita as permissões e grava um treino inteiro, como uma pessoa faria.
final class GravarTreino: XCTestCase {
    let app = XCUIApplication()

    func foto(_ nome: String) {
        let a = XCTAttachment(screenshot: XCUIScreen.main.screenshot())
        a.name = nome
        a.lifetime = .keepAlways
        add(a)
    }

    func testCorrida() throws {
        continueAfterFailure = false
        app.launch()
        app.buttons["Corrida"].firstMatch.tap()

        let vivo = app.staticTexts["bpm"]
        let nomes = ["Revisar", "Review", "Avançar", "Seguinte", "Next", "Permitir Durante o Uso do App", "Allow While Using App", "Permitir", "Allow", "Concluído", "Done", "OK", "Corrida"]
        let carousel = XCUIApplication(bundleIdentifier: "com.apple.Carousel")
        for volta in 0..<25 where !vivo.exists {
            sleep(2)
            print("[robo] volta \(volta)\n\(app.debugDescription)")
            foto("permissao-\(volta)")
            let aviso = app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH 'Libere' OR label BEGINSWITH 'Não deu'")).firstMatch
            if aviso.exists { print("[robo] AVISO: \(aviso.label)") }
            var tocou = false
            for origem in [app, carousel] where !tocou {
                // primeira chave = "todos os dados"
                let s = origem.switches.firstMatch
                if !tocou, s.exists, (s.value as? String) == "0", s.isHittable {
                    print("[robo] liga \(s.label)")
                    s.tap(); tocou = true
                }
                for n in nomes where !tocou {
                    let b = origem.buttons[n].firstMatch
                    let c = origem.cells[n].firstMatch
                    let e = b.exists ? b : c
                    if e.exists, e.isEnabled, e.isHittable {
                        print("[robo] toca \(n)")
                        e.tap(); tocou = true
                    }
                }
            }
            if !tocou, !vivo.exists {
                // o pedido de localização é uma tela do sistema, não do app
                if carousel.buttons["Allow While Using App"].exists { carousel.swipeUp() } else { app.swipeUp() }
            }
        }
        XCTAssertTrue(vivo.waitForExistence(timeout: 10), "a gravação não começou")
        sleep(45)
        foto("gravando")
        print("[robo] gravando\n\(app.debugDescription)")

        app.swipeRight()
        app.buttons["Pausar"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["PAUSADO"].waitForExistence(timeout: 10))
        foto("pausado")
        app.swipeRight()
        app.buttons["Continuar"].firstMatch.tap()
        sleep(15)
        app.swipeRight()
        app.buttons["Finalizar"].firstMatch.tap()
        app.buttons["Salvar treino"].firstMatch.tap()
        let salvou = app.staticTexts["Treino salvo"].waitForExistence(timeout: 60)
        foto("fim")
        print("[robo] fim\n\(app.debugDescription)")
        XCTAssertTrue(salvou, "não salvou")
        let volta = app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH 'SALVO'")).firstMatch
        XCTAssertTrue(volta.waitForExistence(timeout: 30))
        print("[robo] \(volta.label)")
        foto("salvo")
        print("[robo] salvo\n\(app.debugDescription)")
    }
}
