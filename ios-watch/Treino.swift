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
    @Published var parciais: [Parcial] = []
    @Published var avisoKm: Parcial?
    @Published var tempoFinal: TimeInterval = 0
    @Published var erro: String?

    private let saude = HKHealthStore()
    private let gps = CLLocationManager()
    private var sessao: HKWorkoutSession?
    private var gravador: HKLiveWorkoutBuilder?
    private var rota: HKWorkoutRouteBuilder?
    private var janela: [(t: TimeInterval, d: Double)] = []
    private var tempoUltimoKm: TimeInterval = 0
    private var detalhe = ""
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

    func preparar(_ m: Modalidade) {
        guard fase == .parado else { return }
        limpar()
        modalidade = m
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
                if self.gps.authorizationStatus == .notDetermined { self.gps.requestWhenInUseAuthorization() }
                self.gps.startUpdatingLocation() // já vai achando o sinal durante a contagem
            }
            self.fase = .contagem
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
        let ler: Set<HKObjectType> = [
            HKQuantityType(.heartRate), HKQuantityType(.activeEnergyBurned),
            HKQuantityType(.distanceWalkingRunning), HKQuantityType(.distanceCycling), .workoutType(),
        ]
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
            b.dataSource = HKLiveWorkoutDataSource(healthStore: saude, workoutConfiguration: config)
            ligar(s, b)
            let agora = Date()
            s.startActivity(with: agora)
            fase = .ativo
            WKInterfaceDevice.current().play(.start)
            b.beginCollection(withStart: agora) { ok, e in
                guard !ok else { return }
                DispatchQueue.main.async { self.falhou(e) }
            }
        } catch {
            falhou(error)
        }
    }

    private func ligar(_ s: HKWorkoutSession, _ b: HKLiveWorkoutBuilder) {
        s.delegate = self
        b.delegate = self
        sessao = s
        gravador = b
        guard modalidade.usaGPS else { return }
        // ligada ao gravador: a rota é fechada junto com o treino e sobrevive se o app reiniciar
        rota = b.seriesBuilder(for: HKSeriesType.workoutRoute()) as? HKWorkoutRouteBuilder
        gps.allowsBackgroundLocationUpdates = true
        gps.startUpdatingLocation()
    }

    /// O sistema chama quando o app caiu no meio de um treino.
    func recuperar() {
        saude.recoverActiveWorkoutSession { s, _ in
            guard let s else { return }
            DispatchQueue.main.async {
                self.limpar()
                self.modalidade = Modalidade(config: s.workoutConfiguration)
                let b = s.associatedWorkoutBuilder()
                b.dataSource = HKLiveWorkoutDataSource(healthStore: self.saude, workoutConfiguration: s.workoutConfiguration)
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

    func finalizar() {
        guard let sessao, fase == .ativo || fase == .pausado else { return }
        tempoFinal = tempo()
        fase = .salvando
        sessao.stopActivity(with: Date()) // continua em .stopped, no delegate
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
        guard let s = sessao, let b = gravador else { return }
        gps.stopUpdatingLocation()
        do {
            try await b.endCollection(at: fim)
            atualizar(b)
            tempoFinal = b.elapsedTime(at: fim)
            try await b.addMetadata([
                HKMetadataKeyIndoorWorkout: !modalidade.usaGPS,
                "FlowritmoRelogio": "1",
                "FlowritmoPausas": pausas(b.workoutEvents, fim),
            ])
            _ = try await b.finishWorkout()
            s.end()
            WKInterfaceDevice.current().play(.success)
            fase = .resumo
        } catch {
            s.end()
            falhou(error)
        }
        sessao = nil
        gravador = nil
        rota = nil
    }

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
        guard km > (parciais.last?.km ?? 0) else { return }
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
        if let u = novos.last { precisaoGPS = u.horizontalAccuracy }
        guard fase == .ativo, let rota else { return }
        let bons = novos.filter { $0.horizontalAccuracy >= 0 && $0.horizontalAccuracy <= 50 && $0.timestamp.timeIntervalSinceNow > -10 }
        guard !bons.isEmpty else { return }
        rota.insertRouteData(bons) { _, _ in }
    }

    func locationManager(_ m: CLLocationManager, didFailWithError error: Error) {}
}
