"""Baut aus web/ eine einzige Datei, die per Doppelklick läuft (ohne Adresssuche und Wolkenvorhersage).
Aufruf: python3 werkzeuge/offline.py [Zieldatei]"""
import base64, pathlib, re, sys

web = pathlib.Path(__file__).resolve().parent.parent / "web"
ziel = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else "Sternstunden.html")
h = (web / "index.html").read_text("utf-8")
h = re.sub(r"url\((fonts/[\w.-]+)\)", lambda m: "url(data:font/woff2;base64," + base64.b64encode((web / m[1]).read_bytes()).decode() + ")", h)
h = re.sub(r'<link rel="(?:manifest|icon|apple-touch-icon)"[^>]*>\n?', "", h)
h = h.replace('<script src="app.js">', '<script src="orte.js"></script>\n<script src="app.js">')
h = re.sub(r'<script src="([\w.]+)"></script>',
           lambda m: "<script>" + (web / m[1]).read_text("utf-8").replace("</script", "<\\/script") + "</script>", h)
ziel.write_text(h, "utf-8")
print(ziel, len(h.encode()) // 1024, "KB")
