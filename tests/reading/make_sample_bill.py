import sys, random
from PIL import Image, ImageDraw, ImageFont, ImageFilter
out = sys.argv[1]
F = "/System/Library/Fonts/Supplemental/"
f = lambda n, s: ImageFont.truetype(F + n, s)
reg, bold, big, small = f("Arial Unicode.ttf", 26), f("Arial Bold.ttf", 26), f("Arial Bold.ttf", 44), f("Arial Unicode.ttf", 21)
W, H = 1654, 2339  # A4 at 200 dpi
img = Image.new("RGB", (W, H), "white"); d = ImageDraw.Draw(img)
d.text((110, 90), "Landhandel Grünau eG", font=big, fill="#1f4d2b")
d.text((110, 150), "Raiffeisenweg 4 · 94999 Grünau · Tel. 0999 12345", font=small, fill="#333")
d.text((110, 180), "USt-IdNr. DE000000000", font=small, fill="#333")
d.rectangle((1120, 80, 1580, 150), outline="#b00", width=4)
d.text((1138, 92), "MUSTER · SAMPLE", font=big, fill="#b00")
d.text((1150, 160), "keine echte Rechnung · not a real bill", font=small, fill="#b00")
d.text((110, 290), "Landwirtschaftlicher Betrieb", font=reg, fill="black")
d.text((110, 325), "Josef Beispiel", font=reg, fill="black")
d.text((110, 360), "Hofstraße 7, 94999 Grünau", font=reg, fill="black")
d.text((1000, 290), "Rechnung Nr.   R-2026-11873", font=reg, fill="black")
d.text((1000, 325), "Rechnungsdatum   20.11.2026", font=reg, fill="black")
d.text((1000, 360), "Kunden-Nr.   40217", font=reg, fill="black")
d.text((110, 450), "RECHNUNG", font=big, fill="black")
cols = [110, 260, 900, 1100, 1300, 1450]
y = 540
for x, t in zip(cols, ["Art.-Nr.", "Bezeichnung", "Menge", "Einh.", "Preis €", "Betrag €"]):
    d.text((x, y), t, font=bold, fill="black")
d.line((110, y + 40, 1560, y + 40), fill="black", width=2)
rows = [
  ("10234", ["Fungizid Feldschutz Duo", "Zul.-Nr. 099901-60, Kanister 5 l"], "2", "Kan.", "189,00", "378,00"),
  ("10871", ["Herbizid Unkrautfrei 500", "Kanister 10 l"], "1", "Kan.", "142,50", "142,50"),
  ("20555", ["NPK-Dünger 15-15-15", "lose, Lieferung frei Hof"], "1,5", "t", "610,00", "915,00"),
  ("20410", ["Kalkammonsalpeter KAS 27 % N", "Sack 25 kg"], "40", "Sack", "11,90", "476,00"),
  ("30120", ["Z-Saatgut Winterweizen", "Sack 50 kg"], "4", "Sack", "48,00", "192,00"),
  ("90001", ["Pfand Kanister"], "3", "Stk", "5,00", "15,00"),
  ("90010", ["Lieferpauschale"], "1", "", "35,00", "35,00"),
]
y += 65
for art, desc, qty, unit, price, amt in rows:
    d.text((cols[0], y), art, font=reg, fill="black")
    for i, line in enumerate(desc):
        d.text((cols[1], y + i * 34), line, font=reg if i == 0 else small, fill="black" if i == 0 else "#444")
    d.text((cols[2], y), qty, font=reg, fill="black"); d.text((cols[3], y), unit, font=reg, fill="black")
    d.text((cols[4], y), price, font=reg, fill="black"); d.text((cols[5], y), amt, font=reg, fill="black")
    y += 34 * max(2, len(desc)) + 22
d.line((110, y, 1560, y), fill="black", width=2); y += 25
net = 378 + 142.5 + 915 + 476 + 192 + 15 + 35
for label, val in [("Summe netto", net), ("zzgl. 19 % MwSt.", round(net * 0.19, 2)), ("Rechnungsbetrag", round(net * 1.19, 2))]:
    d.text((1000, y), label, font=bold if label == "Rechnungsbetrag" else reg, fill="black")
    d.text((1450, y), f"{val:,.2f}".replace(",", "X").replace(".", ",").replace("X", "."), font=bold if label == "Rechnungsbetrag" else reg, fill="black")
    y += 40
y += 60
d.text((110, y), "Pflanzenschutzmittel nur für berufliche Anwender mit Sachkundenachweis.", font=small, fill="#333")
d.text((110, y + 32), "Zahlbar innerhalb 30 Tagen ohne Abzug. Vielen Dank für Ihren Einkauf.", font=small, fill="#333")
img.save(out + "-clean.png")
# photo-like copy: a little rotated, uneven light, soft, JPEG
random.seed(7)
ph = img.rotate(-2.5, resample=Image.BICUBIC, expand=True, fillcolor="#6b5a45")
shade = Image.linear_gradient("L").resize(ph.size).rotate(35, expand=False)
ph = Image.composite(ph, Image.new("RGB", ph.size, "#8a8470"), shade.point(lambda v: 255 - v // 3))
ph = ph.filter(ImageFilter.GaussianBlur(1.1)).resize((ph.width * 3 // 4, ph.height * 3 // 4))
ph.save(out + "-photo.jpg", quality=70)
print(net, round(net * 1.19, 2))
