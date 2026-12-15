# Integration durch einen Codex-Agenten

## Auftrag
Integriere den Motorsound aus `integration/engine-audio.ts` in das vorhandene Rennspiel. Verwende dessen echte Fahrzeugdaten und vorhandene Spielschleife. Die Demo dient als Referenz für Sound und Instrumente.

## Inhalt
- `integration/engine-audio.ts`: eigenständig verwendbare Audio-Engine ohne UI- oder Laufzeitbibliotheken.
- `src/`, `index.html`: vollständige Referenz-App mit Gas, Bremse, Automatik und Instrumenten.
- `public/audio/mittel/`: die ausgewählten zehn Motor-WAVs (22.050 Hz, 16 Bit, Mono; insgesamt 174.614 Bytes).
- `public/audio/sfx/`: Schaltung, Blow-off und vier Auspuffknaller.
- Paketdateien und TypeScript-Konfiguration für den Start der Demo.

## Einbindung
1. Kopiere `integration/engine-audio.ts` ins Zielprojekt und die Inhalte von `public/audio/` in dessen statische Assets. Die Engine lädt aktuell absolute URLs unter `/audio/mittel/` und `/audio/sfx/`. Passe diese URLs bei Unterpfad-Deployments oder anderem Asset-System an.
2. Importiere `EngineAudio` und erzeuge einmalig eine Instanz.
3. Rufe `await engineAudio.start()` direkt aus einer Nutzerinteraktion auf (Startbutton, Tastendruck). Browser benötigen diese Freigabe für Audio.
4. Rufe pro Frame `engineAudio.update(dtSeconds, carState)` auf. RPM sind Umdrehungen pro Minute, Geschwindigkeit ist km/h, Gas und Bremse liegen zwischen 0 und 1. `shifting` ist die verbleibende Schaltzeit in Sekunden; `limiter` zeigt den aktiven Drehzahlbegrenzer an.
5. Rufe bei einem Gangwechsel einmal `engineAudio.gearShift()` auf. `engineAudio.setMuted(true/false)` steuert Stummschaltung.
6. Die Referenz verwendet 1.300 RPM Leerlauf und 7.200 RPM Maximaldrehzahl. Die Fahrphysik und Automatik der Demo sind vereinfachte Beispiele; verbinde die Audio-Engine mit der Physik des Zielspiels.

```ts
import { EngineAudio } from './engine-audio';
const engineAudio = new EngineAudio();
startButton.addEventListener('click', () => void engineAudio.start());
// Im vorhandenen Spiel-Loop:
engineAudio.update(dtSeconds, {
  throttle, brake, speedKmh, rpm, gear,
  shifting: remainingShiftSeconds,
  limiter: revLimiterActive,
});
```

## Klangaufbau
Sechs Gas-Samples, drei Schubbetriebs-Samples und ein Leerlauf-Sample laufen als Schleifen. Benachbarte Drehzahlbereiche werden mit Sinus-/Kosinus-Gewichten überblendet; Pitch, Lautstärke und Filter folgen Drehzahl und Gasstellung. Turbo-Pfeifen und Rauschen sowie Getriebe-Pfeifen werden synthetisch ergänzt. Blow-off, Schaltung und Auspuffknallen verwenden separate MP3s. Die aktive Auswahl ist fest „Mittel“; es gibt keine Qualitätsauswahl mehr.

## Grenzen und Herkunft
Die Audioaufnahmen wurden vom Nutzer bereitgestellt. Die WAVs wurden mit FFmpeg verkleinert. Verwendungslizenzen der Aufnahmen sind durch den Mitschnitt nicht belegt. Der Nutzer meinte jedoch CC 0.
Die Engine ist auf eine langlebige Instanz ausgelegt und besitzt derzeit keine Dispose-/Pause-API. Ergänze bei Bedarf das Anhalten und Freigeben aller Audio-Nodes beim Szenenwechsel, passend zum Lebenszyklus des Zielspiels.
Die Demo hat TypeScript-Prüfung und Vite-Build bestanden. Die Integration in das Zielspiel muss dort geprüft werden.

## Demo starten
`npm ci`, danach `npm run dev`. Mit W/Pfeil hoch Gas geben, mit S/Pfeil runter bremsen.
