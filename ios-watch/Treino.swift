import CoreLocation
import Foundation
import HealthKit
import WatchKit

struct Parcial: Identifiable {
    let km: Int
    let segundos: TimeInterval
    var id: Int { km }
}

/// Grava o treino no relógio. Tudo vai para o app Saúde, que o próprio sistema sincroniza com o iPhone;
/// lá o FLOWRITMO importa com mapa, parciais e batimentos (src/lib/health.ts).
final class Treino: NSObject, ObservableObject {
    static let shared = Treino()

    enum Fase { case parado, contagem, ativo, pausado, salvando, resumo }

    @Published var fase: Fase = .parado
    @Published var modalidade: Modalidade = .corrida
    @Published var distancia: Double = 0
    @Published var batimento: Double = 0
    @Published var batimentoMedio: Double = 0
    @Published var calorias: Double = 0
    @Published var velocidadeAgora: Double = 0
    @Published var precisaoGPS: Double = -1
    /// A pessoa negou a localização: o treino grava, só que sem mapa.
    @Published var semLocalizacao = false
    @Published var parciais: [Parcial] = []
    @Published var avisoKm: Parcial?
    @Published var tempoFinal: TimeInterval = 0
    /// Já mostramos o resumo, mas o relógio ainda está terminando de salvar
    @Published var salvandoAinda = false
    /// Só no HYROX
    @Published var prova: Prova?
    /// Só nos treinos montados no iPhone (tiros, intervalados)
    @Published var guia: Guia?
    /// Só no Cross
    @Published var cross: SessaoCross?
    /// HYROX livre: só o tempo, sem etapas
    var hyroxLivre: Bool { modalidade == .hyrox && prova == nil && cross == nil }
    private static let lugarLivre = "hyroxLivre"
    private var crossAntes: Double?
    @Published var erro: String?

    private let saude = HKHealthStore()
    private let gps = CLLocationManager()
    private var sessao: HKWorkoutSession?
    private var gravador: HKLiveWorkoutBuilder?
    private var rota: HKWorkoutRouteBuilder?
    private var janela: [(t: TimeInterval, d: Double)] = []
    private var tempoUltimoKm: TimeInterval = 0
    private var detalhe = ""
    private var jaSalvando = false
    /// Em que ponto do salvamento está (aparece nos testes)
    private(set) var passo = ""
    private var ultimoToque = Date.distantPast
    private var relogio: Timer?
    private var medidaEm = Date.distantPast
    private var velGPS = 0.0
    private var velGPSEm = Date.distantPast
    private var maiorEstimativa = 0.0
    /// Muda a cada treino: evita que uma contagem cancelada comece um treino atrasado.
    private var ficha = UUID()

    /// Só nas imagens de teste (nunca em uso real).
    var tempoDemo: TimeInterval?

    override init() {
        super.init()
        gps.delegate = self
        gps.desiredAccuracy = kCLLocationAccuracyBest
        gps.activityType = .fitness
    }

    var velocidadeMedia: Double {
        let t = fase == .resumo ? tempoFinal : tempo()
        return t > 0 ? distancia / t : 0
    }

    /// Tempo em movimento: o sistema já desconta as pausas.
    func tempo(em data: Date = Date()) -> TimeInterval { tempoDemo ?? gravador?.elapsedTime(at: data) ?? 0 }

    // MARK: começar

    func preparar(plano p: Plano, esteira: Bool) {
        if p.temEstacao { preparar(.hyrox, prova: Prova(plano: p)) } else { preparar(esteira ? .esteira : .corrida, guia: Guia(p)) }
    }

    func preparar(_ m: Modalidade, prova nova: Prova? = nil, guia novo: Guia? = nil, cross sessaoCross: SessaoCross? = nil) {
        guard fase == .parado else { return }
        limpar()
        modalidade = m
        prova = nova
        guia = novo
        cross = sessaoCross
        fase = .salvando // tela de espera enquanto pede as permissões
        let minha = ficha
        Task { @MainActor in
            guard await self.pedirPermissao() else {
                self.fase = .parado
                self.erro = "Libere o FLOWRITMO no app Ajustes do relógio, em Saúde › Apps, e tente de novo."
                #if targetEnvironment(simulator)
                self.erro! += " [\(self.detalhe)]"
                #endif
                return
            }
            guard self.ficha == minha else { return }
            if m.usaGPS {
                if self.gps.authorizationStatus == .notDetermined {
                    // espera a resposta: a contagem não pode começar atrás da pergunta
                    self.gps.requestWhenInUseAuthorization()
                    for _ in 0..<600 where self.gps.authorizationStatus == .notDetermined {
                        try? await Task.sleep(for: .milliseconds(200))
                    }
                    guard self.ficha == minha else { return }
                    if self.gps.authorizationStatus == .notDetermined { // ninguém respondeu: não começa sozinho
                        self.limpar()
                        self.fase = .parado
                        return
                    }
                }
                let st = self.gps.authorizationStatus
                self.semLocalizacao = st != .authorizedWhenInUse && st != .authorizedAlways
                self.gps.startUpdatingLocation() // já vai achando o sinal durante a contagem
            }
            self.fase = .contagem
            if self.cross != nil { self.comecar() } // o WOD tem a contagem dele; o treino inteiro começa na hora
        }
    }

    func cancelarContagem() {
        gps.stopUpdatingLocation()
        limpar()
        fase = .parado
    }

    @MainActor private func pedirPermissao() async -> Bool {
        guard HKHealthStore.isHealthDataAvailable() else { return false }
        let gravar: Set<HKSampleType> = [
            .workoutType(), HKSeriesType.workoutRoute(),
            HKQuantityType(.activeEnergyBurned), HKQuantityType(.distanceWalkingRunning), HKQuantityType(.distanceCycling),
        ]
        var ler: Set<HKObjectType> = [
            HKQuantityType(.heartRate), HKQuantityType(.activeEnergyBurned),
            HKQuantityType(.distanceWalkingRunning), HKQuantityType(.distanceCycling), .workoutType(),
        ]
        #if targetEnvironment(simulator)
        ler.insert(HKSeriesType.workoutRoute())
        #endif
        do { try await saude.requestAuthorization(toShare: gravar, read: ler) } catch {
            detalhe = "\(error)"
            return false
        }
        // logo depois do "Concluído" o sistema às vezes ainda responde com o valor antigo
        for _ in 0..<15 {
            if saude.authorizationStatus(for: .workoutType()) == .sharingAuthorized { return true }
            try? await Task.sleep(for: .milliseconds(200))
        }
        let st = saude.authorizationStatus(for: .workoutType())
        detalhe = "status \(st.rawValue)"
        return false
    }

    func comecar() {
        guard fase == .contagem else { return }
        let config = HKWorkoutConfiguration()
        config.activityType = modalidade.tipoSaude
        config.locationType = modalidade.usaGPS ? .outdoor : .indoor
        do {
            let s = try HKWorkoutSession(healthStore: saude, configuration: config)
            let b = s.associatedWorkoutBuilder()
            b.dataSource = fonte(config)
            ligar(s, b)
            let agora = Date()
            s.startActivity(with: agora)
            fase = .ativo
            prova?.guardar()
            guia?.guardar()
            cross?.guardar()
            if hyroxLivre { UserDefaults.standard.set(true, forKey: Self.lugarLivre) }
            WKInterfaceDevice.current().play(.start)
            b.beginCollection(withStart: agora) { ok, e in
                guard !ok else { return }
                DispatchQueue.main.async { self.falhou(e) }
            }
        } catch {
            falhou(error)
        }
    }

    private func fonte(_ config: HKWorkoutConfiguration) -> HKLiveWorkoutDataSource {
        let f = HKLiveWorkoutDataSource(healthStore: saude, workoutConfiguration: config)
        // no treino funcional o sistema não mede distância sozinho; as corridas do HYROX precisam dela
        if modalidade == .hyrox { f.enableCollection(for: HKQuantityType(.distanceWalkingRunning), predicate: nil) }
        return f
    }

    private func ligar(_ s: HKWorkoutSession, _ b: HKLiveWorkoutBuilder) {
        s.delegate = self
        b.delegate = self
        sessao = s
        gravador = b
        ligarGuia()
        guard modalidade.usaGPS else { return }
        gps.allowsBackgroundLocationUpdates = true
        gps.startUpdatingLocation()
    }

    // MARK: treino guiado

    private func ligarGuia() {
        relogio?.invalidate()
        if cross != nil {
            let r = Timer(timeInterval: 0.2, repeats: true) { [weak self] _ in self?.guiarCross() }
            RunLoop.main.add(r, forMode: .common)
            relogio = r
            return
        }
        guard guia != nil else { return }
        let r = Timer(timeInterval: 1, repeats: true) { [weak self] _ in self?.guiar() }
        RunLoop.main.add(r, forMode: .common)
        relogio = r
    }

    /// A distância do sistema chega a cada poucos segundos; entre uma e outra, completa com a velocidade do GPS.
    var distanciaAgora: Double {
        guard tempoDemo == nil, fase == .ativo, Date().timeIntervalSince(velGPSEm) < 4 else { return max(distancia, maiorEstimativa) }
        return max(maiorEstimativa, distancia + min(3, max(0, Date().timeIntervalSince(medidaEm))) * velGPS)
    }

    private func guiar() {
        guard fase == .ativo, var g = guia, !g.terminou else { return }
        maiorEstimativa = distanciaAgora
        let avisos = g.tick(t: tempo(), d: maiorEstimativa, vel: velocidadeAgora)
        guia = g
        let r = WKInterfaceDevice.current()
        for a in avisos {
            switch a {
            case .etapa: trocouEtapa()
            case .fim: r.play(.success); g.guardar()
            case .regressiva: r.play(.click)
            case .acelere: r.play(.directionUp)
            case .segure: r.play(.directionDown)
            case .noRitmo: r.play(.click)
            }
        }
    }

    private func trocouEtapa() {
        guia?.guardar()
        janela = [] // o ritmo da etapa nova não mistura com o da anterior
        velocidadeAgora = 0
        WKInterfaceDevice.current().play(guia?.atual?.tipo == "rest" ? .stop : .start)
    }

    func pularEtapa() {
        guard fase == .ativo, guia?.terminou == false else { return }
        guia?.pular(t: tempo(), d: distanciaAgora)
        trocouEtapa()
    }

    /// O sistema chama quando o app caiu no meio de um treino.
    func recuperar() {
        saude.recoverActiveWorkoutSession { s, _ in
            guard let s else { return }
            DispatchQueue.main.async {
                let guardada = Prova.guardada(), guiada = Guia.guardada(), doCross = SessaoCross.guardada()
                let livre = UserDefaults.standard.bool(forKey: Self.lugarLivre)
                self.limpar()
                self.modalidade = Modalidade(config: s.workoutConfiguration)
                if self.modalidade == .hyrox, guardada == nil, let doCross {
                    self.modalidade = .cross
                    self.cross = doCross
                    doCross.guardar()
                }
                let b = s.associatedWorkoutBuilder()
                b.dataSource = self.fonte(s.workoutConfiguration)
                if self.modalidade == .corrida || self.modalidade == .esteira, let guiada {
                    self.guia = guiada
                    guiada.guardar()
                }
                if self.modalidade == .hyrox, livre {
                    UserDefaults.standard.set(true, forKey: Self.lugarLivre)
                } else if self.modalidade == .hyrox {
                    self.prova = guardada ?? Prova(divisao: .openM, formato: .completo)
                    self.prova?.guardar()
                }
                self.ligar(s, b)
                self.atualizar(b)
                // sem as voltas antigas: conta a partir do próximo quilômetro cheio
                self.tempoUltimoKm = -1
                self.fase = s.state == .paused ? .pausado : .ativo
            }
        }
    }

    // MARK: durante

    func alternarPausa() {
        if fase == .ativo { sessao?.pause() } else if fase == .pausado { sessao?.resume() }
    }

    func proximaEtapa() {
        // 2 s de folga: suor e toque duplo não pulam duas etapas
        guard fase == .ativo, prova?.atual != nil, Date().timeIntervalSince(ultimoToque) > 2 else { return }
        ultimoToque = Date()
        prova?.avancar(tempo: tempo(), distancia: distancia)
        prova?.guardar()
        if prova?.terminou == true {
            WKInterfaceDevice.current().play(.success)
            sessao?.pause() // o tempo da prova para aqui; falta só confirmar
        } else {
            WKInterfaceDevice.current().play(.notification)
        }
    }

    /// Desfaz o último toque: a etapa anterior continua de onde estava.
    func voltarEtapa() {
        guard let p = prova, !p.trechos.isEmpty else { return }
        let acabou = p.terminou
        prova?.desfazer()
        prova?.guardar()
        WKInterfaceDevice.current().play(.click)
        if acabou, fase == .pausado { sessao?.resume() }
    }

    // MARK: Cross

    private func guiarCross() {
        guard fase == .ativo, let p = cross?.atual, let w = p.wod, p.parou == nil else { crossAntes = nil; return }
        let e = p.tempoWod(tempo())
        defer { crossAntes = e }
        guard let antes = crossAntes, e > antes else { return }
        let r = WKInterfaceDevice.current()
        if antes < 0 {
            let falta = Int((-e).rounded(.up))
            if e >= 0 { r.play(.start) } else if falta <= 3, falta != Int((-antes).rounded(.up)) { r.play(.click) }
            return
        }
        switch w.aviso(antes, e) {
        case .bloco: r.play(.start)
        case .descanso: r.play(.stop)
        case .minuto: r.play(.notification)
        case .tres, .dois, .um: r.play(.click)
        case .fim: crossAcabou()
        case nil: break
        }
    }

    /// Só o WOD: o tempo do treino para junto, como no HYROX; falta só confirmar.
    private func crossAcabou() {
        WKInterfaceDevice.current().play(.success)
        cross?.guardar()
        if cross?.soWod == true { sessao?.pause() }
    }

    /// +1 round ou terminei
    func crossMarcar() {
        guard fase == .ativo, let p = cross?.atual, let w = p.wod, !p.acabou(tempo()), Date().timeIntervalSince(ultimoToque) > 1 else { return }
        ultimoToque = Date()
        if w.contaRounds { cross?.maisRound(tempo()) } else { cross?.terminar(tempo()) }
        if cross?.atual?.acabou(tempo()) == true { crossAcabou() } else {
            WKInterfaceDevice.current().play(.directionUp)
            cross?.guardar()
        }
    }

    func crossMenosRound() {
        guard let p = cross?.atual, !p.rounds.isEmpty else { return }
        cross?.menosRound()
        cross?.guardar()
        WKInterfaceDevice.current().play(.click)
        if p.parou != nil, cross?.soWod == true, fase == .pausado { sessao?.resume() }
    }

    func crossParar() {
        guard fase == .ativo, let p = cross?.atual, p.wod != nil, !p.acabou(tempo()) else { return }
        if p.tempoWod(tempo()) > 0 {
            cross?.terminar(tempo())
            crossAcabou()
        } else {
            cross?.desistir()
            cross?.soWod = false
            cross?.guardar()
        }
    }

    func crossReps(_ n: Int) {
        cross?.mudarReps(n)
        cross?.guardar()
    }

    /// Fecha o WOD e volta para o tempo do treino inteiro
    func crossVoltar() {
        cross?.fecharParte(tempo())
        cross?.soWod = false
        cross?.guardar()
        if fase == .pausado { sessao?.resume() }
    }

    func crossParte(_ tipo: String, _ nome: String) {
        guard fase == .ativo else { return }
        cross?.novaParte(tipo, nome, tempo())
        cross?.guardar()
        WKInterfaceDevice.current().play(.click)
    }

    func crossComecar(_ w: Wod) {
        guard fase == .ativo else { return }
        cross?.comecarWod(w, tempo())
        cross?.guardar()
        WKInterfaceDevice.current().play(.click)
    }

    func finalizar() {
        guard let sessao, fase == .ativo || fase == .pausado else { return }
        tempoFinal = tempo()
        prova?.fecharParcial(tempo: tempoFinal, distancia: distancia)
        guia?.fecharParcial(t: tempoFinal, d: max(distancia, maiorEstimativa))
        cross?.fecharParte(tempoFinal)
        fase = .salvando
        let fim = Date()
        sessao.stopActivity(with: fim) // continua em .stopped, no delegate
        // garantia: se o sistema não avisar que parou, salva assim mesmo
        DispatchQueue.main.asyncAfter(deadline: .now() + 6) {
            guard sessao === self.sessao, !self.jaSalvando else { return }
            Task { @MainActor in await self.salvar(fim) }
        }
    }

    func descartar() {
        let s = sessao, b = gravador
        sessao = nil
        gps.stopUpdatingLocation()
        s?.end()
        b?.discardWorkout()
        limpar()
        fase = .parado
    }

    func fecharResumo() {
        limpar()
        fase = .parado
    }

    @MainActor private func salvar(_ fim: Date) async {
        guard let s = sessao, let b = gravador, !jaSalvando else { return }
        jaSalvando = true
        gps.stopUpdatingLocation()
        let minha = ficha
        vigiarSalvamento(s, minha)
        do {
            passo = "fechando"
            try await b.endCollection(at: fim)
            atualizar(b)
            tempoFinal = b.elapsedTime(at: fim)
            // sem a marca o treino ainda aparece no Saúde: não vale perder o treino por ela
            passo = "marcando"
            var marcas: [String: Any] = [
                HKMetadataKeyIndoorWorkout: !modalidade.usaGPS,
                "FlowritmoRelogio": "1",
                "FlowritmoPausas": pausas(b.workoutEvents, fim),
            ]
            if let prova { marcas.merge(prova.marcas) { $1 } }
            if hyroxLivre { marcas["FlowritmoHyroxLivre"] = "1" }
            if let m = cross?.paraSaude(tempoFinal) { marcas["FlowritmoCross"] = m }
            if let g = guia, !g.trechos.isEmpty, let m = g.paraSaude { marcas["FlowritmoPlano"] = m }
            try? await b.addMetadata(marcas)
            passo = "salvando"
            let salvo = try await b.finishWorkout()
            passo = "salvo"
            guard ficha == minha else { return } // a pessoa já saiu da tela
            salvandoAinda = false
            #if targetEnvironment(simulator)
            if let salvo { conferir(salvo) }
            #endif
            s.end()
            WKInterfaceDevice.current().play(.success)
            fase = .resumo
        } catch {
            s.end()
            guard ficha == minha else { return }
            falhou(error)
        }
        sessao = nil
        gravador = nil
        rota = nil
    }

    /// O sistema pode demorar para fechar o treino. A tela nunca fica presa: o treino continua sendo salvo por trás.
    private func vigiarSalvamento(_ s: HKWorkoutSession, _ minha: UUID) {
        DispatchQueue.main.asyncAfter(deadline: .now() + 15) {
            guard self.ficha == minha, self.fase == .salvando else { return }
            s.end() // encerrar a sessão costuma destravar
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 30) {
            guard self.ficha == minha, self.fase == .salvando else { return }
            self.salvandoAinda = true
            self.fase = .resumo
        }
    }

    #if targetEnvironment(simulator)
    @Published var conferencia = ""
    /// Teste: lê de volta do Saúde o que foi salvo.
    private func conferir(_ w: HKWorkout) {
        let q = HKSampleQuery(sampleType: HKSeriesType.workoutRoute(), predicate: HKQuery.predicateForObjects(from: w), limit: 0, sortDescriptors: nil) { _, r, e in
            let pontos = (r as? [HKWorkoutRoute])?.map(\.count) ?? []
            DispatchQueue.main.async {
                self.conferencia = "SALVO rotas=\(pontos) dur=\(Int(w.duration)) meta=\(w.metadata ?? [:]) app=\(w.sourceRevision.source.bundleIdentifier) erro=\(e.map { "\($0)" } ?? "-")"
            }
        }
        saude.execute(q)
    }
    #endif

    /// "início-fim;início-fim" em milissegundos: o iPhone usa para não somar a pausa nos parciais.
    private func pausas(_ eventos: [HKWorkoutEvent], _ fim: Date) -> String {
        var desde: Date?
        var partes: [String] = []
        let ms = { (d: Date) in String(Int64(d.timeIntervalSince1970 * 1000)) }
        for e in eventos.sorted(by: { $0.dateInterval.start < $1.dateInterval.start }) {
            if e.type == .pause, desde == nil { desde = e.dateInterval.start }
            if e.type == .resume, let d = desde {
                partes.append(ms(d) + "-" + ms(e.dateInterval.start))
                desde = nil
            }
        }
        if let d = desde { partes.append(ms(d) + "-" + ms(fim)) }
        return partes.joined(separator: ";")
    }

    private func atualizar(_ b: HKLiveWorkoutBuilder) {
        let bpm = HKUnit.count().unitDivided(by: .minute())
        if let e = b.statistics(for: HKQuantityType(.heartRate)) {
            batimento = e.mostRecentQuantity()?.doubleValue(for: bpm) ?? batimento
            batimentoMedio = e.averageQuantity()?.doubleValue(for: bpm) ?? batimentoMedio
        }
        if let e = b.statistics(for: HKQuantityType(.activeEnergyBurned)) {
            calorias = e.sumQuantity()?.doubleValue(for: .kilocalorie()) ?? calorias
        }
        if let d = b.statistics(for: modalidade.tipoDistancia)?.sumQuantity()?.doubleValue(for: .meter()), d > distancia {
            distancia = d
            medidaEm = Date()
            novaDistancia(d, b.elapsedTime(at: Date()))
        }
    }

    private func novaDistancia(_ d: Double, _ t: TimeInterval) {
        // ritmo de agora = média dos últimos 30 s
        janela.append((t, d))
        janela.removeAll { t - $0.t > 30 }
        if let p = janela.first, t - p.t >= 8 { velocidadeAgora = (d - p.d) / (t - p.t) }

        let km = Int(d / 1000)
        if tempoUltimoKm < 0 { // treino recuperado
            tempoUltimoKm = t
            if km > 0 { parciais = [Parcial(km: km, segundos: 0)] }
            return
        }
        guard prova == nil, guia == nil, cross == nil, !hyroxLivre, km > (parciais.last?.km ?? 0) else { return } // no HYROX e nos treinos guiados quem conta são as etapas
        let p = Parcial(km: km, segundos: t - tempoUltimoKm)
        tempoUltimoKm = t
        parciais.append(p)
        guard fase == .ativo else { return }
        WKInterfaceDevice.current().play(.notification)
        avisoKm = p
        DispatchQueue.main.asyncAfter(deadline: .now() + 5) {
            if self.avisoKm?.km == p.km { self.avisoKm = nil }
        }
    }

    private func falhou(_ e: Error?) {
        gps.stopUpdatingLocation()
        sessao?.end()
        limpar()
        fase = .parado
        erro = "Não deu para gravar o treino. \(e?.localizedDescription ?? "")"
    }

    private func limpar() {
        ficha = UUID()
        sessao = nil
        gravador = nil
        rota = nil
        distancia = 0
        batimento = 0
        batimentoMedio = 0
        calorias = 0
        velocidadeAgora = 0
        precisaoGPS = -1
        parciais = []
        avisoKm = nil
        tempoFinal = 0
        janela = []
        tempoUltimoKm = 0
        jaSalvando = false
        salvandoAinda = false
        passo = ""
        semLocalizacao = false
        prova = nil
        guia = nil
        cross = nil
        crossAntes = nil
        SessaoCross.esquecer()
        UserDefaults.standard.removeObject(forKey: Self.lugarLivre)
        relogio?.invalidate()
        relogio = nil
        medidaEm = .distantPast
        velGPS = 0
        velGPSEm = .distantPast
        maiorEstimativa = 0
        Guia.esquecer()
        ultimoToque = .distantPast
        Prova.esquecer()
    }
}

extension Treino: HKWorkoutSessionDelegate {
    func workoutSession(_ s: HKWorkoutSession, didChangeTo novo: HKWorkoutSessionState, from antigo: HKWorkoutSessionState, date: Date) {
        DispatchQueue.main.async {
            guard s === self.sessao else { return }
            switch novo {
            case .running:
                self.janela = []
                if self.fase == .pausado { self.fase = .ativo }
            case .paused:
                self.velocidadeAgora = 0
                if self.fase == .ativo { self.fase = .pausado }
            case .stopped:
                Task { @MainActor in await self.salvar(date) }
            default: break
            }
        }
    }

    func workoutSession(_ s: HKWorkoutSession, didFailWithError error: Error) {
        DispatchQueue.main.async {
            guard s === self.sessao else { return }
            // tenta salvar o que já foi gravado
            if self.fase == .ativo || self.fase == .pausado {
                self.fase = .salvando
                Task { @MainActor in await self.salvar(Date()) }
            } else if self.fase != .salvando {
                self.falhou(error)
            }
        }
    }
}

extension Treino: HKLiveWorkoutBuilderDelegate {
    func workoutBuilder(_ b: HKLiveWorkoutBuilder, didCollectDataOf tipos: Set<HKSampleType>) {
        DispatchQueue.main.async {
            guard b === self.gravador else { return }
            self.atualizar(b)
        }
    }

    func workoutBuilderDidCollectEvent(_ b: HKLiveWorkoutBuilder) {}
}

extension Treino: CLLocationManagerDelegate {
    func locationManager(_ m: CLLocationManager, didUpdateLocations novos: [CLLocation]) {
        if let u = novos.last {
            precisaoGPS = u.horizontalAccuracy
            if u.speed >= 0, u.horizontalAccuracy >= 0, u.horizontalAccuracy <= 25 { velGPS = u.speed; velGPSEm = Date() }
        }
        guard fase == .ativo, let gravador else { return }
        let bons = novos.filter { $0.horizontalAccuracy >= 0 && $0.horizontalAccuracy <= 50 && $0.timestamp.timeIntervalSinceNow > -10 }
        guard !bons.isEmpty else { return }
        // Ligada ao gravador: a rota é fechada junto com o treino e sobrevive se o app reiniciar.
        // Só nasce com o primeiro ponto: rota vazia pode atrapalhar a hora de salvar.
        if rota == nil { rota = gravador.seriesBuilder(for: HKSeriesType.workoutRoute()) as? HKWorkoutRouteBuilder }
        rota?.insertRouteData(bons) { _, _ in }
    }

    /// Liberou (ou tirou) a localização com o treino já correndo: o mapa volta a gravar daqui.
    func locationManagerDidChangeAuthorization(_ m: CLLocationManager) {
        guard modalidade.usaGPS, fase == .ativo || fase == .pausado else { return }
        let liberado = m.authorizationStatus == .authorizedWhenInUse || m.authorizationStatus == .authorizedAlways
        semLocalizacao = !liberado
        if liberado { m.startUpdatingLocation() }
    }

    func locationManager(_ m: CLLocationManager, didFailWithError error: Error) {}
}
