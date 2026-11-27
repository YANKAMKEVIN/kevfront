#!/usr/bin/env bash
# Génère toutes les illustrations de Kevfront une par une avec Codex.
cd "$(dirname "$0")"
for id in titre carte m1 m2 m3 m4 m5 m6; do
  [[ -f out/$id.png ]] && continue
  ./generer.sh "$id" "prompts/$id.txt" >> logs/run.log 2>&1 || echo "ECHEC $id" >> logs/run.log
done
echo TERMINE >> logs/run.log
