#!/bin/bash
# Apre il Brain Test in una finestra normale di Chrome con l'audio libero (parte da solo, senza clic). Per le prove sul computer. Doppio clic per avviare.
URL="https://brain-test.brain-test.workers.dev"
open -na "Google Chrome" --args --autoplay-policy=no-user-gesture-required --user-data-dir="$HOME/.brain-test-prova" --new-window "$URL"
