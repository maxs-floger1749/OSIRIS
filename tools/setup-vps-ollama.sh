#!/usr/bin/env bash
set -euo pipefail

echo "=== Установка OSIRIS v2 (Ollama + автоулучшение) ==="
sudo apt-get update -y
sudo apt-get install -y curl git build-essential ca-certificates python3

if ! command -v node >/dev/null 2>&1; then
  curl -fsSL https://deb.nodesource.com/setup_22.x | sudo -E bash -
  sudo apt-get install -y nodejs
fi

if ! command -v ollama >/dev/null 2>&1; then
  curl -fsSL https://ollama.com/install.sh | sh
fi

sudo systemctl enable --now ollama || true
BASE_MODEL="${OLLAMA_BASE_MODEL:-qwen2.5:3b}"
ollama pull "$BASE_MODEL"

npm install
npm run build
bash tools/train-ollama-from-dataset.sh

echo "Готово! Для автообновления модели каждую ночь добавь в crontab -e:"
echo "  0 4 * * * cd $(pwd) && bash tools/train-ollama-from-dataset.sh >> .osiris_data/train.log 2>&1"
