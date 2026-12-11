@echo off
rem Apre il Brain Test a schermo intero in Chrome con l audio libero (nessun clic necessario).
start "" "C:\Program Files\Google\Chrome\Application\chrome.exe" --kiosk --autoplay-policy=no-user-gesture-required --user-data-dir="%USERPROFILE%\.brain-test-totem" https://brain-test.brain-test.workers.dev
