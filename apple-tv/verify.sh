#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
mkdir -p build/artifacts
xcodebuild -version
xcrun clang++ -std=c++17 -O2 -c FractalMachineTV/Reference.cpp -o build/reference.o
xcrun swiftc -import-objc-header FractalMachineTV/Bridge.h FractalMachineTV/{Library,Evolution,RoomAnalysis}.swift Tests/main.swift build/reference.o -lc++ -o build/checks
./build/checks

build_app() {
    local target="$1"
    local platform="$2"
    local file="$3"
    xcodebuild -quiet -project FractalMachineTV.xcodeproj -scheme FractalMachineTV \
      -configuration Release -destination "generic/platform=$target" -derivedDataPath "$PWD/build" \
      CODE_SIGNING_ALLOWED=NO build
    ditto -c -k --keepParent "build/Build/Products/Release-$platform/FractalMachineTV.app" "build/artifacts/$file.zip"
}
build_app 'tvOS' appletvos Apple-TV-unsigned
build_app 'tvOS Simulator' appletvsimulator Apple-TV-Simulator

xcrun simctl list devices available | grep 'Apple TV'
tv=$(xcrun simctl list devices available -j | python3 -c '
import json,sys
devices = [d for platform,group in json.load(sys.stdin)["devices"].items() if "tvOS" in platform for d in group]
devices.sort(key=lambda d: (d["state"]!="Booted", "1080p" not in d["name"], "4K" not in d["name"]))
print(devices[0]["udid"])')
echo "Using simulator $tv"
xcrun simctl bootstatus "$tv" -b
bundle=xyz.fractalmachine.tv
xcrun simctl install "$tv" build/Build/Products/Release-appletvsimulator/FractalMachineTV.app
xcrun simctl launch "$tv" "$bundle"
sleep 3
xcrun simctl io "$tv" screenshot build/artifacts/Guide.png
sleep 7
xcrun simctl io "$tv" screenshot build/artifacts/Flame.png
xcrun simctl spawn "$tv" log show --style compact --last 30s --predicate 'process == "FractalMachineTV" AND eventMessage CONTAINS "Fractal Machine"' || true
xcrun simctl terminate "$tv" "$bundle"
if cmp -s build/artifacts/{Guide,Flame}.png; then
    echo "No motion was detected."
    exit 1
fi

xcodebuild -project FractalMachineTV.xcodeproj -scheme FractalMachineTV \
  -destination "platform=tvOS Simulator,id=$tv" -derivedDataPath "$PWD/build" \
  -parallel-testing-enabled NO -configuration Release test
