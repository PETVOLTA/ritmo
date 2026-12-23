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

    /// Toca no treino e responde aos pedidos de permissão até a gravação começar.
    func comecar(_ toques: [String]) {
        continueAfterFailure = false
        app.launch()
        for x in toques { app.buttons.containing(NSPredicate(format: "label BEGINSWITH %@", x)).firstMatch.tap() }

        let vivo = app.staticTexts["bpm"]
        let nomes = ["Revisar", "Review", "Avançar", "Seguinte", "Next", "Permitir Durante o Uso do App", "Allow While Using App", "Permitir", "Allow", "Concluído", "Done", "OK"] + toques
        let carousel = XCUIApplication(bundleIdentifier: "com.apple.Carousel")
        for volta in 0..<25 where !vivo.exists {
            sleep(2)
            print("[robo] volta \(volta)")
            let aviso = app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH 'Libere' OR label BEGINSWITH 'Não deu'")).firstMatch
            if aviso.exists { print("[robo] AVISO: \(aviso.label)") }
            var tocou = false
            // pedido de localização: é uma tela do sistema, e o toque comum às vezes não pega
            let local = carousel.buttons.containing(NSPredicate(format: "label BEGINSWITH 'Allow While'")).firstMatch
            if local.exists {
                print("[robo] libera a localização")
                local.coordinate(withNormalizedOffset: CGVector(dx: 0.5, dy: 0.5)).tap()
                tocou = true
            }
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
    }

    /// HYROX só com as estações: passa etapa por etapa, desfaz um toque e termina a prova.
    func testHyrox() throws {
        comecar(["HYROX", "Só as estações"])
        let proximo = app.buttons.containing(NSPredicate(format: "label BEGINSWITH 'Próximo'")).firstMatch
        XCTAssertTrue(app.staticTexts["SkiErg"].exists)
        foto("hyrox-1")
        proximo.tap()
        XCTAssertTrue(app.staticTexts["Sled Push"].waitForExistence(timeout: 10))
        sleep(3)
        proximo.tap()
        XCTAssertTrue(app.staticTexts["Sled Pull"].waitForExistence(timeout: 10))
        app.swipeRight()
        app.buttons["Voltar etapa"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["Sled Push"].waitForExistence(timeout: 10), "não desfez")
        for nome in ["Sled Pull", "Burpee Broad Jump", "Remo", "Farmers Carry", "Sandbag Lunges", "Wall Balls"] {
            sleep(3)
            proximo.tap()
            XCTAssertTrue(app.staticTexts[nome].waitForExistence(timeout: 10), "não chegou em \(nome)")
        }
        foto("hyrox-8")
        sleep(3)
        app.buttons["Terminar prova"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["PROVA COMPLETA"].waitForExistence(timeout: 10))
        foto("hyrox-completa")
        app.buttons["Salvar treino"].firstMatch.tap()
        XCTAssertTrue(app.staticTexts["Treino salvo"].waitForExistence(timeout: 60), "não salvou")
        foto("hyrox-salvo")
        app.swipeUp()
        let volta = app.staticTexts.containing(NSPredicate(format: "label BEGINSWITH 'SALVO'")).firstMatch
        XCTAssertTrue(volta.waitForExistence(timeout: 30))
        print("[robo] \(volta.label)")
        XCTAssertTrue(volta.label.contains("wallballs"), "os trechos não foram junto")
    }

    func testCorrida() throws {
        comecar(["Corrida"])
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
        XCTAssertFalse(volta.label.contains("rotas=[]"), "salvou sem o trajeto")
        foto("salvo")
        print("[robo] salvo\n\(app.debugDescription)")
    }
}
