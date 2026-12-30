#!/bin/sh
set -e
python3 scripts/build-all.py "$@"
mkdir -p dist/LICENSES
cp LICENSE THIRD_PARTY_NOTICES.md dist/LICENSES/
cp licenses/*.txt dist/LICENSES/
