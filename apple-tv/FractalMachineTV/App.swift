import UIKit

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?
    private var art: Gallery?

    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        let gallery = Gallery()
        let screen = UIWindow(frame: UIScreen.main.bounds)
        screen.rootViewController = gallery
        window = screen
        art = gallery
        screen.makeKeyAndVisible()
        return true
    }

    func applicationDidBecomeActive(_ application: UIApplication) { art?.active(true) }
    func applicationDidEnterBackground(_ application: UIApplication) { art?.stopListening() }
    func applicationWillResignActive(_ application: UIApplication) { art?.active(false) }
}

private final class Gallery: UIViewController {
    private var player: Evolution
    private var framing = Framing()
    private let renderer: Renderer
    private let guide = Guide()
    private var link: CADisplayLink?
    private var previous: CFTimeInterval?
    private var lastDraw: CFTimeInterval?
    private var needsClear = true
    private var foreground = false
    private var lastArrow: (UIPress.PressType, CFTimeInterval)?
    private var listener: Listener?
    private var hold: DispatchWorkItem?
    private var held = false
    private var handledMenu = false
    private let welcome: Bool

    init() {
        let defaults = UserDefaults.standard
        welcome = !defaults.bool(forKey: "opened")
        var show = Evolution(seed: UInt64.random(in: .min ... .max), first: welcome)
        if let pace = defaults.object(forKey: "pace") as? Int {
            show.pace = Pace(rawValue: pace) ?? .flow
        }
        if UIAccessibility.isReduceMotionEnabled { show.togglePause() }
        player = show
        do {
            if let gpu = try MetalRenderer() {
                renderer = gpu
                NSLog("Fractal Machine • Metal")
            } else {
                renderer = ReferenceRenderer()
                NSLog("Fractal Machine • software")
            }
        } catch {
            NSLog("Metal unavailable • %@", error.localizedDescription)
            renderer = ReferenceRenderer()
        }
        super.init(nibName: nil, bundle: nil)
    }
    required init?(coder: NSCoder) { fatalError() }
    override var canBecomeFirstResponder: Bool { true }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .black
        if #available(tvOS 17.0, *) {
            let mic = RoomMic()
            mic.owner = self
            mic.changed = { [weak self] live in
                guard let self else { return }
                self.guide.listening = live
                if live && self.player.paused {
                    self.player.togglePause()
                    self.previous = nil
                    self.link?.isPaused = false
                    self.updateIdleTimer()
                }
                if self.foreground { self.guide.show(self.player, duration: 4) }
            }
            listener = mic
        }
        for layer in [renderer.view, guide] {
            layer.frame = view.bounds
            layer.autoresizingMask = [.flexibleWidth, .flexibleHeight]
            view.addSubview(layer)
        }
        for direction: UISwipeGestureRecognizer.Direction in [.left, .right, .up, .down] {
            let swipe = UISwipeGestureRecognizer(target: self, action: #selector(swiped))
            swipe.direction = direction
            swipe.allowedPressTypes = []
            view.addGestureRecognizer(swipe)
        }
        NotificationCenter.default.addObserver(self, selector: #selector(motionChanged),
            name: UIAccessibility.reduceMotionStatusDidChangeNotification, object: nil)
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        becomeFirstResponder()
        if welcome || player.paused {
            guide.show(player, duration: 6)
            UserDefaults.standard.set(true, forKey: "opened")
        }
    }

    func active(_ yes: Bool) {
        foreground = yes
        if !yes {
            hold?.cancel()
            hold = nil
            if listener?.live == true { stopListening() }
        }
        previous = nil
        lastDraw = nil
        link?.invalidate()
        link = nil
        if yes {
            let timer = CADisplayLink(target: self, selector: #selector(tick))
            timer.preferredFramesPerSecond = renderer.fps
            timer.add(to: .main, forMode: .common)
            link = timer
        }
        updateIdleTimer()
    }

    func stopListening() { listener?.stop() }

    private func updateIdleTimer() {
        UIApplication.shared.isIdleTimerDisabled = foreground && !player.paused
    }

    @objc private func motionChanged() {
        if UIAccessibility.isReduceMotionEnabled && !player.paused { perform(.playPause) }
    }

    @objc private func tick(_ timer: CADisplayLink) {
        let now = timer.timestamp
        let dt = min(0.2, now - (previous ?? now))
        previous = now
        let sound = listener?.sound ?? RoomSound()
        if !player.paused { framing.advance(dt, sound: sound) }
        player.advance(seconds: dt * (1 + Double(sound.energy) * 0.62))
        let elapsed = min(0.25, now - (lastDraw ?? now))
        if renderer.draw(framing.apply(sound.illuminate(player.sample())), elapsed: elapsed, reset: needsClear) {
            lastDraw = now
            needsClear = false
            timer.isPaused = player.paused
        }
    }

    @objc private func swiped(_ gesture: UISwipeGestureRecognizer) {
        switch gesture.direction {
        case .left: perform(.leftArrow)
        case .right: perform(.rightArrow)
        case .up: perform(.upArrow)
        case .down: perform(.downArrow)
        default: break
        }
    }

    private func perform(_ key: UIPress.PressType) {
        switch key {
        case .leftArrow, .rightArrow, .upArrow, .downArrow:
            let now = CACurrentMediaTime()
            if let last = lastArrow, last.0 == key && now - last.1 < 0.23 { return }
            lastArrow = (key, now)
            if key == .leftArrow || key == .rightArrow {
                let jump = player.paused || UIAccessibility.isReduceMotionEnabled
                player.step(key == .leftArrow ? -1 : 1, immediate: jump)
                needsClear = jump
                link?.isPaused = false
                guide.hide()
            } else {
                player.pace = player.pace.changed(by: key == .upArrow ? 1 : -1)
                UserDefaults.standard.set(player.pace.rawValue, forKey: "pace")
                guide.show(player, duration: 2.5)
            }
        case .playPause:
            player.togglePause()
            if player.paused { stopListening() }
            previous = nil
            lastDraw = nil
            link?.isPaused = player.paused && !needsClear
            updateIdleTimer()
            guide.show(player, duration: 2.5)
        case .select:
            if guide.shown { guide.hide() } else { guide.show(player, duration: 6) }
        case .menu: guide.hide()
        default: break
        }
    }

    override func pressesBegan(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        for press in presses {
            switch press.type {
            case .select:
                held = false
                guard listener != nil else { break }
                let action = DispatchWorkItem { [weak self] in
                    guard let self else { return }
                    self.held = true
                    self.guide.hide()
                    self.listener?.choose()
                }
                hold = action
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.72, execute: action)
            case .leftArrow, .rightArrow, .upArrow, .downArrow, .playPause:
                perform(press.type)
            case .menu where guide.shown:
                handledMenu = true
                perform(.menu)
            default: super.pressesBegan([press], with: event)
            }
        }
    }

    override func pressesCancelled(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        if presses.contains(where: { $0.type == .select }) {
            hold?.cancel()
            hold = nil
        }
        super.pressesCancelled(presses, with: event)
    }

    override func pressesEnded(_ presses: Set<UIPress>, with event: UIPressesEvent?) {
        for press in presses {
            switch press.type {
            case .select:
                hold?.cancel()
                hold = nil
                if !held { perform(.select) }
                held = false
            case .leftArrow, .rightArrow, .upArrow, .downArrow, .playPause: break
            case .menu where handledMenu: handledMenu = false
            default: super.pressesEnded([press], with: event)
            }
        }
    }
}
