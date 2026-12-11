#!/bin/bash
# Apre il Brain Test a schermo intero in Chrome con l'audio libero (nessun clic necessario). Doppio clic per avviare.
URL="https://brain-test.brain-test.workers.dev"
open -na "Google Chrome" --args --kiosk --autoplay-policy=no-user-gesture-required --user-data-dir="$HOME/.brain-test-totem" "$URL"
