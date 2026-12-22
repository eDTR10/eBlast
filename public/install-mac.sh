#!/bin/bash
# eBlast installer for macOS. Run it with:  curl -fsSL https://edtr10.github.io/eBlast/install-mac.sh | bash
set -e
echo
echo " eBlast Installer (macOS)"
echo " ------------------------"
if [ "$(uname)" != "Darwin" ]; then echo " This installer is for macOS."; exit 1; fi

DIR="${EBLAST_DIR:-$HOME/Library/Application Support/eBlast-app}"
NODE_HOME="$HOME/.eblast/node"
PLIST="$HOME/Library/LaunchAgents/com.eblast.app.plist"
LOGDIR="$HOME/Library/Logs/eBlast"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT
trap 'echo; echo " Something went wrong (see the message above). Check your internet connection and run the command again."' ERR

# 1. Node.js (20 or newer). If it is missing, a private copy is put in ~/.eblast (no admin password needed).
if command -v node >/dev/null 2>&1 && node -e 'process.exit(+process.versions.node.split(".")[0]>=20?0:1)'; then
  echo "[1/4] Node.js is already installed."
else
  echo "[1/4] Installing Node.js (one time)..."
  ARCH="x64"; [ "$(uname -m)" = "arm64" ] && ARCH="arm64"
  BASE="https://nodejs.org/dist/latest-v22.x"
  FILE="$(curl -fsSL "$BASE/SHASUMS256.txt" | awk '{print $2}' | grep "darwin-$ARCH.tar.gz$" | head -n 1)"
  [ -n "$FILE" ] || { echo " Could not find Node.js. Install it from https://nodejs.org and run this again."; exit 1; }
  mkdir -p "$NODE_HOME"
  curl -fsSL "$BASE/$FILE" | tar -xz --strip-components=1 -C "$NODE_HOME"
  export PATH="$NODE_HOME/bin:$PATH"
fi
NODE="$(command -v node)"

# 2. Download eBlast
echo "[2/4] Downloading eBlast..."
curl -fsSL "https://github.com/eDTR10/eBlast/archive/refs/heads/main.zip" -o "$TMP/eblast.zip"
unzip -q -o "$TMP/eblast.zip" -d "$TMP"
mkdir -p "$DIR"
cp -R "$TMP/eBlast-main/." "$DIR/"

# 3. Install what it needs
echo "[3/4] Installing (this can take a minute)..."
( cd "$DIR" && PATH="$(dirname "$NODE"):$PATH" npm install --omit=dev --no-audit --no-fund --loglevel=error )

# 4. Start it now, and every time you log in
echo "[4/4] Starting eBlast..."
if [ "$EBLAST_NO_AUTOSTART" = "1" ]; then
  echo " (Auto-start skipped)"
else
  mkdir -p "$HOME/Library/LaunchAgents" "$LOGDIR"
  cat > "$PLIST" <<PL
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
  <key>Label</key><string>com.eblast.app</string>
  <key>ProgramArguments</key><array><string>$NODE</string><string>$DIR/server/index.js</string></array>
  <key>WorkingDirectory</key><string>$DIR</string>
  <key>EnvironmentVariables</key><dict><key>NO_OPEN</key><string>1</string><key>PORT</key><string>3000</string></dict>
  <key>RunAtLoad</key><true/>
  <key>StandardOutPath</key><string>$LOGDIR/server.log</string>
  <key>StandardErrorPath</key><string>$LOGDIR/server.log</string>
</dict></plist>
PL
  launchctl unload "$PLIST" >/dev/null 2>&1 || true
  launchctl load -w "$PLIST"
fi

echo
echo " ==========================================================="
echo "  Done! Go back to the eBlast page and click REFRESH."
echo " ==========================================================="
echo
