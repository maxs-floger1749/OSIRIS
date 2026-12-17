#!/usr/bin/env bash
set -euo pipefail

BASE_MODEL="${OLLAMA_BASE_MODEL:-qwen2.5:3b}"
CUSTOM_MODEL="${OLLAMA_MODEL:-osiris-jarvis}"
DATA_DIR="$(pwd)/.osiris_data"
BRAIN_FILE="$DATA_DIR/brain.json"
VERIFIED_FILE="$DATA_DIR/training_pairs_verified.jsonl"
MODELFILE="$DATA_DIR/Modelfile.osiris"

mkdir -p "$DATA_DIR"

python3 - "$BRAIN_FILE" "$VERIFIED_FILE" "$BASE_MODEL" "$MODELFILE" << 'PYEOF'
import json, os, sys

brain_path, verified_path, base_model, out_path = sys.argv[1:5]
memories, knowledge, pairs = [], [], []

if os.path.exists(brain_path):
    try:
        data = json.load(open(brain_path, encoding="utf-8"))
        memories = [m.get("text", "") for m in data.get("memories", [])[-25:] if m.get("text")]
        knowledge = [k.get("fact", "") for k in data.get("knowledge", [])[-30:] if k.get("fact")]
    except Exception:
        pass

if os.path.exists(verified_path):
    try:
        with open(verified_path, encoding="utf-8") as f:
            lines = [l.strip() for l in f if l.strip()]
        for line in lines[-12:]:
            obj = json.loads(line)
            msgs = obj.get("messages", [])
            if len(msgs) >= 3:
                pairs.append((msgs[1]["content"], msgs[2]["content"]))
    except Exception:
        pass

system_lines = [
    "Ты — OSIRIS, автономный персональный ИИ-ассистент в стиле Джарвиса.",
    "Отвечай по-русски, кратко, точно и по делу.",
]
if memories:
    system_lines.append("\nДолгая память пользователя:")
    system_lines.extend(f"- {m}" for m in memories)
if knowledge:
    system_lines.append("\nНакопленный и проверенный опыт:")
    system_lines.extend(f"- {k}" for k in knowledge)

system_text = "\n".join(system_lines).replace('"""', "'\"'\"'")

parts = [
    f"FROM {base_model}",
    "PARAMETER temperature 0.5",
    f'SYSTEM """{system_text}"""',
]

for q, a in pairs:
    q_clean = q.replace('"""', "'").strip()[:400]
    a_clean = a.replace('"""', "'").strip()[:600]
    parts.append(f'MESSAGE user """{q_clean}"""')
    parts.append(f'MESSAGE assistant """{a_clean}"""')

with open(out_path, "w", encoding="utf-8") as out:
    out.write("\n".join(parts) + "\n")

print(f"Modelfile created: {out_path} (memories={len(memories)}, knowledge={len(knowledge)}, examples={len(pairs)})")
PYEOF

if command -v ollama >/dev/null 2>&1; then
  echo "Собираю обновлённую локальную модель: $CUSTOM_MODEL ..."
  ollama create "$CUSTOM_MODEL" -f "$MODELFILE"
  echo "Готово! Укажи OLLAMA_MODEL=$CUSTOM_MODEL в .env и перезапусти OSIRIS."
else
  echo "Ollama не установлена. Modelfile сохранён в $MODELFILE"
fi
