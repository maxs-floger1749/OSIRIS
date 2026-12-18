#!/data/data/com.termux/files/usr/bin/bash
cd "$HOME/osiris" || exit 1
mkdir -p .osiris_data/ultimate
if [ -f .osiris_data/ultimate/daemon.pid ] &&
   kill -0 "$(cat .osiris_data/ultimate/daemon.pid)" 2>/dev/null; then
 echo "OSIRIS ULTIMATE already running"
 exit 0
fi
nohup bash -c '
cd "$HOME/osiris" || exit 1
while true; do
 node tools/osiris-ultimate.mjs cycle \
  >> .osiris_data/ultimate/daemon.log 2>&1
 sleep 21600
done
' </dev/null >/dev/null 2>&1 &
echo $! > .osiris_data/ultimate/daemon.pid
echo "OSIRIS ULTIMATE PID: $(cat .osiris_data/ultimate/daemon.pid)"
