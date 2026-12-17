#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
mkdir -p .osiris_data

# 1. Автозапуск локального ядра Ollama (если установлено)
if command -v ollama >/dev/null 2>&1; then
  if ! curl -fsS http://127.0.0.1:11434/api/tags >/dev/null 2>&1; then
    nohup ollama serve > .osiris_data/ollama.log 2>&1 &
    for i in $(seq 1 15); do
      curl -fsS http://127.0.0.1:11434/api/tags >/dev/null 2>&1 && break
      sleep 1
    done
  fi
fi

# 2. Автозапуск фонового самообучения (если ещё не запущено)
if [ -f "tools/master-trainer.mjs" ] && ! pgrep -f "tools/master-trainer.mjs" >/dev/null 2>&1; then
  MASTER_TRAIN_INTERVAL_MIN=5 nohup node tools/master-trainer.mjs > .osiris_data/master-bg.log 2>&1 &
  echo "Фоновое самообучение запущено (каждые 5 мин)."
fi

# 3. Запуск самого OSIRIS
if [ -n "${TERMUX_VERSION:-}" ] || [ "$(uname -o 2>/dev/null || true)" = "Android" ]; then
  exec npm run dev -- --webpack
else
  exec npm start
fi
