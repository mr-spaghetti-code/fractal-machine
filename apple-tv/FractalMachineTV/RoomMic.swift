import AVFoundation
import AVKit
import UIKit

// The audio callback owns the filters. Only the four envelopes cross threads.
// If the display thread is reading the last value, skip publishing this buffer.
private final class Meter {
    private var analysis = RoomAnalysis()
    private let lock = NSLock()
    private var last = RoomSound()
    private var at: Double = 0
    func receive(_ buffer: AVAudioPCMBuffer) {
        guard let channel = buffer.floatChannelData?[0] else { return }
        let frames = Int(buffer.frameLength)
        guard frames > 0 else { return }
        let count = (frames - 1) * buffer.stride + 1
        analysis.consume(UnsafeBufferPointer(start: channel, count: count),
                         rate: Float(buffer.format.sampleRate), stride: buffer.stride)
        guard lock.try() else { return }
        last = analysis.sound
        at = CACurrentMediaTime()
        lock.unlock()
    }
    func snapshot() -> (RoomSound, Double) {
        lock.lock()
        defer { lock.unlock() }
        return (last, at)
    }
}

@MainActor
protocol Listener: AnyObject {
    var live: Bool { get }
    var sound: RoomSound { get }
    func choose()
    func stop()
}

@available(tvOS 17.0, *)
@MainActor
final class RoomMic: NSObject, Listener, AVContinuityDevicePickerViewControllerDelegate {
    weak var owner: UIViewController?
    var changed: ((Bool) -> Void)?
    private let session = AVAudioSession.sharedInstance()
    private var engine: AVAudioEngine?
    private var meter: Meter?
    private var selectedIDs: Set<String>?
    private var activePort: String?
    private var task: Task<Void, Never>?
    private var activeSession = false
    private var startedAt: Double = 0
    var live: Bool { engine != nil }
    var sound: RoomSound {
        guard let pair = meter?.snapshot() else { return RoomSound() }
        let delay = CACurrentMediaTime() - max(pair.1, startedAt)
        if delay > 3 {
            stop()
            explain("The microphone stopped sending audio. Hold the center button to reconnect.")
        }
        return delay < 0.4 ? pair.0 : RoomSound()
    }

    func choose() {
        guard owner?.presentedViewController == nil else { return }
        if live { stop(); return }
        let alert = UIAlertController(title: "Listen to the room",
            message: "Let sound shape the flames. Audio is analyzed live and never saved. Hold the center button again to stop.",
            preferredStyle: .alert)
        if AVContinuityDevicePickerViewController.isSupported {
            alert.addAction(UIAlertAction(title: "iPhone or iPad", style: .default) { [weak self] _ in
                self?.request(phone: true)
            })
        }
        alert.addAction(UIAlertAction(title: "Connected microphone", style: .default) { [weak self] _ in
            self?.request(phone: false)
        })
        alert.addAction(UIAlertAction(title: "Cancel", style: .cancel))
        owner?.present(alert, animated: true)
    }

    private func request(phone: Bool) {
        task?.cancel()
        task = Task { [weak self] in
            let granted = await AVAudioApplication.requestRecordPermission()
            guard let self, !Task.isCancelled else { return }
            await waitForDismissal()
            guard !Task.isCancelled else { return }
            guard granted else {
                explain("Allow microphone access for Fractal Machine in Settings to use room audio.")
                return
            }
            if phone {
                let picker = AVContinuityDevicePickerViewController()
                picker.delegate = self
                owner?.present(picker, animated: true)
            } else {
                await start()
            }
        }
    }

    private func waitForDismissal() async {
        for _ in 0..<60 {
            if Task.isCancelled || (owner?.presentedViewController == nil && UIApplication.shared.applicationState == .active) { return }
            try? await Task.sleep(nanoseconds: 50_000_000)
        }
    }

    // AVKit and route notifications may call us outside the main actor.
    // Serialize all route changes with the play/pause and background handlers.
    nonisolated func continuityDevicePicker(_ picker: AVContinuityDevicePickerViewController,
                                            didConnect device: AVContinuityDevice) {
        let ids = Set(device.audioSessionInputs.map(\.uid))
        DispatchQueue.main.async { [weak self] in self?.connected(ids) }
    }

    private func connected(_ ids: Set<String>) {
        guard owner?.viewIfLoaded?.window != nil else { return }
        selectedIDs = ids
        task = Task { [weak self] in
            await self?.waitForDismissal()
            if !Task.isCancelled { await self?.start() }
        }
    }

    private func start() async {
        guard UIApplication.shared.applicationState == .active else { return }
        do {
            try session.setCategory(.playAndRecord, mode: .default, options: [.mixWithOthers, .allowBluetooth])
            try session.setActive(true)
            activeSession = true
            // Continuity may finish presenting the picker before tvOS has
            // exposed its input port. Wait for the selected device only.
            var chosen: AVAudioSessionPortDescription?
            for _ in 0..<50 {
                if Task.isCancelled { return }
                let inputs = session.availableInputs ?? []
                if let ids = selectedIDs {
                    // tvOS supports a single Continuity source at a time. If
                    // the picker had no ports yet, wait for that type of input.
                    chosen = inputs.first { port in
                        ids.isEmpty ? port.portType == .continuityMicrophone : ids.contains(port.uid)
                    }
                } else {
                    chosen = inputs.first
                }
                if chosen != nil { break }
                try await Task.sleep(nanoseconds: 100_000_000)
            }
            guard let port = chosen else {
                stop()
                explain("Connect a compatible microphone in Apple TV Settings, then try again. The Siri Remote cannot supply audio.")
                return
            }
            try session.setPreferredInput(port)
            for _ in 0..<25 {
                if session.currentRoute.inputs.contains(where: { $0.uid == port.uid }) { break }
                try await Task.sleep(nanoseconds: 100_000_000)
            }
            guard !Task.isCancelled, session.currentRoute.inputs.contains(where: { $0.uid == port.uid }) else {
                stop()
                explain("The microphone could not connect. Check the device and try again.")
                return
            }
            let source = AVAudioEngine()
            let input = source.inputNode
            let format = input.outputFormat(forBus: 0)
            guard format.channelCount > 0, format.sampleRate >= 8000 else {
                stop()
                explain("No usable audio input was found.")
                return
            }
            let sink = Meter()
            input.installTap(onBus: 0, bufferSize: 1024, format: nil) { buffer, _ in sink.receive(buffer) }
            source.prepare()
            try source.start()
            startedAt = CACurrentMediaTime()
            activePort = port.uid
            meter = sink
            engine = source
            NotificationCenter.default.addObserver(self, selector: #selector(checkRoute),
                name: AVAudioSession.routeChangeNotification, object: session)
            NotificationCenter.default.addObserver(self, selector: #selector(interrupted),
                name: AVAudioSession.interruptionNotification, object: session)
            changed?(true)
        } catch is CancellationError {
            return
        } catch {
            stop()
            explain("Couldn’t start the microphone. \(error.localizedDescription)")
        }
    }

    @objc nonisolated private func checkRoute() {
        DispatchQueue.main.async { [weak self] in
            guard let self, self.live else { return }
            if !self.session.currentRoute.inputs.contains(where: { $0.uid == self.activePort }) {
                self.stop()
            }
        }
    }
    @objc nonisolated private func interrupted() {
        DispatchQueue.main.async { [weak self] in self?.stop() }
    }

    func stop() {
        let wasLive = live
        task?.cancel()
        task = nil
        NotificationCenter.default.removeObserver(self)
        engine?.stop()
        engine?.inputNode.removeTap(onBus: 0)
        engine = nil
        meter = nil
        selectedIDs = nil
        activePort = nil
        if activeSession { try? session.setActive(false, options: .notifyOthersOnDeactivation) }
        activeSession = false
        if wasLive { changed?(false) }
    }

    private func explain(_ message: String) {
        let info = UIAlertController(title: "Room audio", message: message, preferredStyle: .alert)
        info.addAction(UIAlertAction(title: "OK", style: .default))
        owner?.present(info, animated: true)
    }
}
