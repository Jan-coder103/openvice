# Rally Engine Lab

Eine kleine TypeScript-App mit Gas, Bremse, Drehzahlmesser und Geschwindigkeitsanzeige. Die App verwendet ausschließlich das Soundpack „Mittel“ unter `public/audio/mittel` (22,05 kHz, 16 Bit, Mono). Die Motoraufnahmen und Effekte unter `public/audio/sfx` stammen aus der bereitgestellten Datei. Die übrigen Motorpacks liegen archiviert unter `not used` und werden nicht ausgeliefert.

## Starten

```bash
npm install
npm run dev
```

Gas und Bremse lassen sich mit der Maus bzw. dem Touchscreen halten oder mit `W`/`↑` und `S`/`↓` bedienen. Der Sound startet nach der ersten Eingabe, weil Browser Audio erst nach einer Nutzerinteraktion freigeben.

Die Motorlogik ist an den Mitschnitt angelehnt: Samples für Leerlauf, Gas und Schubbetrieb laufen als Schleifen. Benachbarte Drehzahlbereiche werden weich überblendet; Wiedergabegeschwindigkeit, Filter, Gasanteil, Turbo-/Pfeifschicht und kurze Gangwechsel-/Blow-off-Effekte ändern sich mit der simulierten Fahrt.
