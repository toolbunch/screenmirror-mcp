#!/bin/bash
# pack.sh - build the Claude Desktop extension: dist/screenmirror-mcp-<version>.mcpb
# Stages only the files the extension needs, so nothing else in the repo ends up in it.
set -euo pipefail
cd "$(dirname "$0")/.."

node scripts/sync-version.mjs
VERSION="$(node -p 'require("./package.json").version')"
STAGE="$(mktemp -d)"
trap 'rm -rf "$STAGE"' EXIT

cp server.js package.json manifest.json LICENSE "$STAGE/"
cp assets/ScreenMirror.png "$STAGE/ScreenMirror.png"
mkdir -p dist
npx -y @anthropic-ai/mcpb pack "$STAGE" "dist/screenmirror-mcp-$VERSION.mcpb"
