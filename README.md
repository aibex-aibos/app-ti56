# TI-56 für macOS

[![Build](https://github.com/aibex-aibos/app-ti56/actions/workflows/build.yml/badge.svg)](https://github.com/aibex-aibos/app-ti56/actions/workflows/build.yml)

TI-56 für macOS: ein programmierbarer Rechner nach dem Vorbild des Texas Instruments SR-56 (1976) als eigenständige App. Aufbau wie NMC-Calcador: Swift-Hülle mit WKWebView, Rechenwerk und Oberfläche als Seite in `Resources/`.

- Bauen und starten: `make -C @App/ti56-mac run` → `@App/ti56-mac/build/TI-56.app`
- Nur bauen: `make -C @App/ti56-mac build`
- Rechenwerk testen (Node): `make -C @App/ti56-mac test`
- Absicht und Umfang: `@Plan/Intent.md`

## Aufbau

| Datei | Inhalt |
|---|---|
| `@App/ti56-mac/Resources/engine.js` | Rechenwerk ohne DOM: AOS, Speicher, Statistik, Programmspeicher, Lernmodus |
| `@App/ti56-mac/Resources/ti56.html` | Oberfläche: rote 7-Segment-Anzeige, Tastenfeld 8 × 5, Programmliste, Hilfe |
| `@App/ti56-mac/Sources/TI56/` | Hülle: Fenster, Menü, Sichern des Zustands, Kopieren/Einfügen |
| `@App/ti56-mac/scripts/` | Bauskript, Symbol, Entitlements |
| `@App/ti56-mac/test/engine.test.js` | 84 Prüfungen des Rechenwerks |

Der Zustand (Speicher, t, Programm, Winkelmodus, Fix) liegt in `~/Library/Containers/at.aibex.ti56/Data/Library/Application Support/TI56/state.json`.

## Bauen

Voraussetzung: macOS 13 oder neuer mit Xcode (für `swift build` als Universal-Binary); Node.js für die Tests des Rechenwerks.

Jeder Push baut die App in GitHub Actions auf einem macOS-Runner, führt die Tests aus und legt `TI-56.zip` als Artefakt des Laufs ab. Die App ist nur ad hoc signiert: Nach dem Herunterladen öffnet sie macOS erst mit Rechtsklick → Öffnen.

## Lizenz

Apache-2.0, siehe `LICENSE` und `NOTICE`. TI-56 ist eine eigenständige Nachbildung nach dem Vorbild des Texas Instruments SR-56 und nicht mit Texas Instruments verbunden.
