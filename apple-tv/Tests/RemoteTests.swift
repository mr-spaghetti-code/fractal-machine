import XCTest

final class RemoteTests: XCTestCase {
    @MainActor
    func testRemote() throws {
        let app = XCUIApplication()
        app.launch()
        let remote = XCUIRemote.shared
        let guide = app.descendants(matching: .any)["guide"].firstMatch
        func expect(_ part: String, line: UInt = #line) {
            let check = NSPredicate(format: "label CONTAINS %@", part)
            let seen = XCTNSPredicateExpectation(predicate: check, object: guide)
            XCTAssertEqual(XCTWaiter.wait(for: [seen], timeout: 3), .completed, line: line)
        }
        remote.press(.playPause)
        expect("to play")
        let original = guide.label
        remote.press(.right)
        remote.press(.select)
        expect("to play")
        XCTAssertNotEqual(original, guide.label)
        remote.press(.left)
        remote.press(.select)
        expect("to play")
        XCTAssertEqual(original, guide.label)
        remote.press(.up)
        expect("Surge")
        remote.press(.down)
        expect("Flow")
        remote.press(.playPause)
        expect("to pause")
        remote.press(.menu)
        XCTAssertTrue(guide.waitForNonExistence(timeout: 4))
        XCTAssertEqual(app.state, .runningForeground)
        if #available(tvOS 17.0, *) {
            remote.press(.select, forDuration: 1.1)
            let cancel = app.buttons["Cancel"].firstMatch
            XCTAssertTrue(cancel.waitForExistence(timeout: 4))
            remote.press(.menu)
            XCTAssertTrue(cancel.waitForNonExistence(timeout: 4))
            XCTAssertEqual(app.state, .runningForeground)
        }
    }
}
