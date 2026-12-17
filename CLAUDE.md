# TI-56 für macOS

Programmierbarer Rechner nach dem Vorbild des SR-56 als Swift-App: eine Hülle mit WKWebView (`@App/ti56-mac/Sources/TI56/`) zeigt die Seite `@App/ti56-mac/Resources/ti56.html`; das Rechenwerk steht ohne DOM in `@App/ti56-mac/Resources/engine.js`.

## Befehle (von der Wurzel des Repos)

- Rechenwerk testen: `make -C @App/ti56-mac test` (Node, `test/engine.test.js`)
- App bauen: `make -C @App/ti56-mac build` → `@App/ti56-mac/build/TI-56.app` (universal, ad hoc signiert; führt die Tests vorher aus)
- Aufräumen: `make -C @App/ti56-mac clean`

## Regeln

- Nach jeder Änderung bauen und testen; ein Fehler im Swift-Build oder ein fehlgeschlagener Test ist nicht fertig.
- Neues Verhalten des Rechenwerks bekommt eine Prüfung in `test/engine.test.js`.
- Texte in der App, Kommentare und Commit-Nachrichten auf Deutsch.
- Das Repo ist öffentlich: keine Namen, E-Mail-Adressen, Schlüssel oder internen Pfade einchecken.
