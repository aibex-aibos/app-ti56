# Intent — TI-56 für macOS

**Version:** 1.0
**Status:** Umgesetzt (0.1.0), auf dem Mac gebaut und geprüft
**Datum:** 2026-12-17

## Lesart

„TI56“ ist als Texas Instruments **SR-56** (1976) gelesen: programmierbar, algebraische Eingabe mit Vorrang (AOS), 100 Programmschritte, 10 Speicher. Die App ist eine eigenständige Nachbildung, kein ROM-Emulator; Tastenbelegung und Codes folgen dem TI-Schema (Zeile·Spalte, Zweitfunktion Spalte+5), die genaue Lage einzelner Zweitfunktionen kann vom Original abweichen.

## Umfang 0.1.0

- Rechnen: + − × ÷ yˣ ˣ√y mit Vorrang, 9 Klammerebenen; lnx, log, eˣ, 10ˣ, x², √x, 1/x, sin/cos/tan und Umkehrung, π, x!, |x|, Int/Bruchteil, D.MS, P→R/R→P, Deg/Rad/Grd, Fix 0–9, EE.
- Speicher 0–9: STO, RCL, SUM (INV: abziehen), Prd (INV: teilen), Exc; t-Register mit x⇄t; Statistik Σ+, Σ−, x̄, σ.
- Programm: LRN, SST, BST, Ins, Del, GTO nn, SBR nn / rtn (2 Ebenen), RST, R/S, Pause, Nop, x=t nn, x≥t nn (INV: ≠, <), Dsz nn über Speicher 0, CP.
- Mac: eigenes Fenster mit festem Seitenverhältnis, Tastatur des Mac, ⌘C/⌘V, Programmliste (⌘L), Bedienhilfe, Zustand bleibt über Neustarts erhalten.

## Grenzen

- Kein Drucker, keine Magnetkarten, keine Bibliotheksmodule.
- Rechnen in Gleitkomma doppelter Genauigkeit, auf 13 Stellen gerundet; das Original rechnete BCD mit 12 Stellen.
