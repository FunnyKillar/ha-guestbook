# Agent.md – Projektregeln & Architektur-Leitlinien

Dieses Dokument definiert die verbindlichen Regeln für die Entwicklung des **Elektronischen Gästebuchs** für Home Assistant.

## 1. Dokumentations- & Änderungsregeln
- **Changelog-Pflicht:** Jede relevante Änderung am Code, an der Konfiguration oder an den Regeln **muss** in `Changelog.md` unter `[Unreleased]` (oder der jeweiligen Version) dokumentiert werden.
- **Einfachheit (`/ponytail`):** Immer die kleinste, sauberste Lösung wählen, die das Problem vollständig löst. Keine unnötigen Abstraktionen, keine überflüssigen Abhängigkeiten.
- **Code-Qualität:** Jede nicht-triviale Logik (API-Endpunkte, Validierung, Persistenz) erhält mindestens einen kleinen automatisierten Test oder Selbstcheck.
- **Wissensgraph (`/graphify`):** Sobald Code vorhanden ist, bei Architekturfragen zuerst `graphify-out/` prüfen bzw. aktuell halten.

## 2. Architektur & Home Assistant Integration
- **Marketplace-Kompatibilität:** Das Projekt muss über den Home Assistant Marketplace (bzw. HACS-kompatibles Repository-Layout unter `custom_components/guestbook/` + `manifest.json` + `hacs.json`) installierbar sein.
- **Zwei getrennte Bereiche:**
  - **User-Bereich (Gästebuch-Webseite):** Frei im lokalen WLAN aufrufbar (ohne Home Assistant Login), responsiv für Smartphone/Tablet/Kiosk.
  - **Admin-Bereich (Menüleiste in HA):** Direkt in der Home Assistant Seitenleiste integriert, geschützt durch die reguläre Home Assistant Authentifizierung.
- **Dashboard-Integration:** Bereitstellung von Entities (z. B. Anzahl Einträge, letzte 5 Einträge) und einer einbindbaren Lovelace-Karte für Home Assistant Dashboards.
- **Stile / Themes:** Mindestens drei umschaltbare Designs:
  - **Klo / WC** (lustig, augenzwinkernd)
  - **Hochzeit** (leger, elegant)
  - **Party** (bunt, feierlich)

## 3. Netzwerk, DNS & Sicherheit
- **Keine feste Domain:** Die Anwendung darf niemals auf eine feste Domain oder Hostname verdrahtet sein. Alle Links/API-Aufrufe im Frontend müssen relativ sein; der Server lauscht flexibel (z. B. `0.0.0.0`), sodass lokale DNS-Umschreibungen (Pi-hole, AdGuard, Router) problemlos funktionieren.
- **Nur internes WLAN:** Ausgelegt für den Betrieb im lokalen Netzwerk.
- **Eingabe-Validierung & XSS-Schutz:** Alle Gästebuch-Einträge müssen serverseitig validiert, bereinigt und sicher gespeichert werden (kein ungeschütztes HTML/Script-Rendering).
- **Datensicherheit:** Atomares Schreiben oder SQLite/JSON-Locking, damit bei gleichzeitigen Einträgen keine Daten verloren gehen.
