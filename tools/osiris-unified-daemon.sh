#!/data/data/com.termux/files/usr/bin/bash
cd "$HOME/osiris" || exit 1
mkdir -p .osiris_data/ultimate
PIDFILE=.osiris_data/ultimate/unified-daemon.pid

if [ -f "$PIDFILE" ] && kill -0 "$(cat "$PIDFILE")" 2>/dev/null; then
 echo "Unified daemon already running: $(cat "$PIDFILE")"
 exit 0
fi

# Never start another scheduler beside an existing Core/background daemon.
if [ -f .osiris_data/osiris-core.lock ] ||
   [ -f .osiris_data/background/daemon.json ] ||
   { [ -f .osiris_data/ultimate/daemon.pid ] &&
     kill -0 "$(cat .osiris_data/ultimate/daemon.pid)" 2>/dev/null; }; then
 echo "Existing OSIRIS daemon detected. No second daemon started."
 exit 0
fi

nohup bash -c '
cd "$HOME/osiris" || exit 1
while true; do
 node tools/osiris-unified.mjs cycle >> .osiris_data/ultimate/unified-daemon.log 2>&1
 sleep 21600
done
' </dev/null >/dev/null 2>&1 &
echo $! > "$PIDFILE"
echo "Unified daemon started: $!"
