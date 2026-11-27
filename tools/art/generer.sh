#!/usr/bin/env bash
# Génère une image avec Codex (abonnement ChatGPT de Kevin) et la copie dans out/<id>.png.
# Usage : ./generer.sh IDENTIFIANT prompts/fichier.txt
set -euo pipefail
cd "$(dirname "$0")"
CODEX="${CODEX:-/Applications/ChatGPT.app/Contents/Resources/codex-cli/bin/codex}"
[[ -x "$CODEX" ]] || CODEX="$(command -v codex)"
ID="$1"; PROMPT="$(pwd)/$2"
TRAVAIL="$(mktemp -d)"
{ echo "Utilise ton outil de génération d'images pour produire UNE image. N'écris pas de code et ne lance aucune commande. Quand l'image est produite, réponds seulement : FAIT."; echo; cat "$PROMPT"; } > "$TRAVAIL/prompt.txt"
if ! ( cd "$TRAVAIL" && "$CODEX" exec --skip-git-repo-check -s read-only --json - < prompt.txt > sortie.jsonl ); then
  echo "Codex en échec ($ID) : $(grep -o '"message":"[^"]*"' "$TRAVAIL/sortie.jsonl" | tail -1)" >&2; exit 1
fi
SESSION="$(grep -o '"thread_id":"[^"]*"' "$TRAVAIL/sortie.jsonl" | head -1 | cut -d'"' -f4)"
IMAGE="$(ls -t "$HOME/.codex/generated_images/$SESSION"/*.png 2>/dev/null | head -1 || true)"
[[ -n "$IMAGE" ]] || { echo "Aucune image ($ID), journal $TRAVAIL/sortie.jsonl" >&2; exit 1; }
mkdir -p out; cp "$IMAGE" "out/$ID.png"; echo "OK $ID"
