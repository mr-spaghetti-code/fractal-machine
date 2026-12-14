import UIKit

private final class Rosette: UIView {
    override func draw(_ rect: CGRect) {
        guard let c = UIGraphicsGetCurrentContext() else { return }
        c.translateBy(x: bounds.midX, y: bounds.midY)
        c.scaleBy(x: bounds.width / 48, y: bounds.height / 48)
        c.setStrokeColor(UIColor.white.cgColor)
        c.setLineWidth(0.94)
        for _ in 0..<16 {
            c.strokeEllipse(in: CGRect(x: -10.4, y: -22, width: 20.8, height: 38.4))
            c.rotate(by: .pi / 8)
        }
    }
}

final class Guide: UIView {
    private let shade = CAGradientLayer()
    private let name = UILabel()
    private let heading = UILabel()
    var listening = false
    private let audio = UILabel()
    private let transport = UILabel()
    private let pace = UILabel()
    private let row = UIStackView()
    private var dismiss: DispatchWorkItem?
    private(set) var shown = false

    init() {
        super.init(frame: .zero)
        alpha = 0
        isUserInteractionEnabled = false
        isAccessibilityElement = true
        accessibilityIdentifier = "guide"
        shade.colors = [UIColor.clear.cgColor, UIColor.black.withAlphaComponent(0.56).cgColor,
                        UIColor.black.withAlphaComponent(0.84).cgColor]
        layer.addSublayer(shade)

        let mark = Rosette()
        mark.backgroundColor = .clear
        mark.widthAnchor.constraint(equalToConstant: 83).isActive = true
        mark.heightAnchor.constraint(equalTo: mark.widthAnchor).isActive = true
        heading.font = .systemFont(ofSize: 20, weight: .bold)
        heading.textColor = UIColor(white: 0.86, alpha: 1)
        heading.text = "F R A C T A L   M A C H I N E"
        name.font = .systemFont(ofSize: 53, weight: .semibold)
        name.textColor = .white
        name.adjustsFontSizeToFitWidth = true
        name.minimumScaleFactor = 0.65
        let titles = UIStackView(arrangedSubviews: [heading, name])
        titles.axis = .vertical
        titles.spacing = 4

        let flames = UILabel()
        flames.text = "Flames"
        func command(_ icon: String, _ title: UILabel) -> UIStackView {
            let config = UIImage.SymbolConfiguration(pointSize: 27, weight: .semibold)
            let glyph = UIImageView(image: UIImage(systemName: icon, withConfiguration: config))
            glyph.tintColor = .white
            glyph.contentMode = .scaleAspectFit
            title.font = .systemFont(ofSize: 29, weight: .medium)
            title.textColor = .white
            title.setContentCompressionResistancePriority(.required, for: .horizontal)
            let item = UIStackView(arrangedSubviews: [glyph, title])
            item.alignment = .center
            item.spacing = 15
            return item
        }
        let gap = UIView()
        gap.setContentHuggingPriority(.defaultLow, for: .horizontal)
        let keys = UIStackView(arrangedSubviews: [
            command("arrow.left.and.right", flames),
            command("arrow.up.and.down", pace),
            command("playpause.fill", transport)
        ])
        if #available(tvOS 17.0, *) {
            keys.addArrangedSubview(command("mic.fill", audio))
        }
        keys.spacing = 44
        for item in [mark, titles, gap, keys] { row.addArrangedSubview(item) }
        row.alignment = .center
        row.spacing = 26
        addSubview(row)
    }
    required init?(coder: NSCoder) { fatalError() }

    override func layoutSubviews() {
        super.layoutSubviews()
        let s = min(bounds.width / 1920, bounds.height / 1080)
        shade.frame = CGRect(x: 0, y: bounds.height - 375*s, width: bounds.width, height: 375*s)
        row.bounds = CGRect(x: 0, y: 0, width: 1696, height: 106)
        row.center = CGPoint(x: bounds.midX, y: bounds.height - 137*s)
        row.transform = CGAffineTransform(scaleX: s, y: s)
    }

    func show(_ show: Evolution, duration: Double = 4) {
        dismiss?.cancel()
        shown = true
        name.text = show.name
        pace.text = "Pace · " + show.pace.title
        transport.text = show.paused ? "Play" : "Pause"
        audio.text = listening ? "Hold center to stop" : "Hold center"
        audio.textColor = listening ? UIColor(red: 0.82, green: 1, blue: 0.4, alpha: 1) : .white
        var message = "\(show.name). Left or right changes the flame. Up or down changes pace. \(show.pace.title). Play Pause to \(show.paused ? "play" : "pause")."
        if #available(tvOS 17.0, *) {
            message += listening ? " Listening. Hold center to stop." : " Hold center for room audio."
        }
        accessibilityLabel = message
        if UIAccessibility.isVoiceOverRunning {
            UIAccessibility.post(notification: .announcement, argument: message)
        }
        fade(1)
        let item = DispatchWorkItem { [weak self] in self?.hide() }
        dismiss = item
        DispatchQueue.main.asyncAfter(deadline: .now() + duration, execute: item)
    }

    func hide() {
        dismiss?.cancel()
        shown = false
        fade(0)
    }
    private func fade(_ value: CGFloat) {
        let duration = UIAccessibility.isReduceMotionEnabled ? 0 : (value == 0 ? 0.65 : 0.2)
        UIView.animate(withDuration: duration, delay: 0, options: [.beginFromCurrentState, .allowUserInteraction]) {
            self.alpha = value
        }
    }
}
