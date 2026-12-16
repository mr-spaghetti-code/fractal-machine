#!/bin/sh
# Run after sync-apple-tv.mjs. Only needed when the orbit or search changes.
set -eu
cd "$(dirname "$0")/.."
cxx=${CXX:-clang++}
"$cxx" -x c++ --target=wasm32-unknown-unknown -std=c++17 -O3 -mbulk-memory -nostdlib -fno-exceptions \
  -fno-rtti -Wno-pragma-once-outside-header -Wl,--no-entry,--strip-all,--allow-undefined \
  -Wl,--export=workspace,--export=evolve,--export-memory \
  ../apple-tv/FractalMachineTV/Discovery.h -o src/direction/discovery.wasm
chmod 644 src/direction/discovery.wasm
