# Oyun alani raporunu (basit Markdown) PDF'e cevirir. Kullanim: python scripts/oyun/pdf.py girdi.md cikti.pdf
# Desteklenen: "# ", "## ", "### " basliklar, "- " madde, "> " not kutusu, "| a | b |" tablo, **kalin**, `kod`, bos satir = paragraf.
import re
import sys
from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (KeepTogether, ListFlowable, ListItem, Paragraph, SimpleDocTemplate, Spacer, Table,
                                TableStyle)

F = 'C:/Windows/Fonts/'
pdfmetrics.registerFont(TTFont('Govde', F + 'arial.ttf'))
pdfmetrics.registerFont(TTFont('Govde-B', F + 'arialbd.ttf'))
pdfmetrics.registerFont(TTFont('Govde-I', F + 'ariali.ttf'))
pdfmetrics.registerFont(TTFont('Kod', F + 'consola.ttf'))
pdfmetrics.registerFont(TTFont('Sembol', F + 'DejaVuSans.ttf'))  # Arial'de olmayan isaretler (✓ ✗) kutu cikiyordu
from reportlab.pdfbase.pdfmetrics import registerFontFamily
registerFontFamily('Govde', normal='Govde', bold='Govde-B', italic='Govde-I', boldItalic='Govde-B')

MUREKKEP = colors.HexColor('#1d2330')
SOLUK = colors.HexColor('#5b6475')
VURGU = colors.HexColor('#2f5d8a')
ZEMIN = colors.HexColor('#f1f4f8')
CIZGI = colors.HexColor('#d5dbe4')

S = {
    'h1': ParagraphStyle('h1', fontName='Govde-B', fontSize=20, leading=25, textColor=MUREKKEP, spaceAfter=4),
    'alt': ParagraphStyle('alt', fontName='Govde', fontSize=10, leading=14, textColor=SOLUK, spaceAfter=14),
    'h2': ParagraphStyle('h2', fontName='Govde-B', fontSize=14, leading=18, textColor=VURGU, spaceBefore=14, spaceAfter=6),
    'h3': ParagraphStyle('h3', fontName='Govde-B', fontSize=11, leading=15, textColor=MUREKKEP, spaceBefore=8, spaceAfter=3),
    'p': ParagraphStyle('p', fontName='Govde', fontSize=9.5, leading=13.5, textColor=MUREKKEP, spaceAfter=5, alignment=TA_LEFT),
    'li': ParagraphStyle('li', fontName='Govde', fontSize=9.5, leading=13, textColor=MUREKKEP),
    'not': ParagraphStyle('not', fontName='Govde', fontSize=9.5, leading=13.5, textColor=MUREKKEP),
    'td': ParagraphStyle('td', fontName='Govde', fontSize=8.5, leading=11, textColor=MUREKKEP),
    'th': ParagraphStyle('th', fontName='Govde-B', fontSize=8.5, leading=11, textColor=colors.white),
}


def satir_ici(t):
    t = t.replace('&', '&amp;').replace('<', '&lt;').replace('>', '&gt;')
    t = re.sub(r'\*\*(.+?)\*\*', r'<b>\1</b>', t)
    t = re.sub(r'`(.+?)`', r'<font name="Kod" size="8.5">\1</font>', t)
    t = t.replace('✓', '<font name="Sembol" color="#2e7d4f">✓</font>').replace('✗', '<font name="Sembol" color="#b3261e">✗</font>')
    return t.replace('\\|', '|')


def kur(md):
    akis, maddeler, tablo, paragraf = [], [], [], []

    def bosalt():
        if paragraf:
            akis.append(Paragraph(satir_ici(' '.join(paragraf)), S['p']))
            paragraf.clear()
        if maddeler:
            akis.append(ListFlowable([ListItem(Paragraph(satir_ici(m), S['li']), leftIndent=12, value='•') for m in maddeler],
                                     bulletType='bullet', start='•', leftIndent=12, bulletFontSize=8, spaceAfter=5))
            maddeler.clear()
        if tablo:
            basliklar = tablo[0]
            n = len(basliklar)
            tablo[1:] = [(r + [''] * n)[:n] for r in tablo[1:]]  # eksik ya da fazla hucre tabloyu sayfadan tasirmasin
            veri = [[Paragraph(satir_ici(h), S['th']) for h in basliklar]] + \
                   [[Paragraph(satir_ici(h), S['td']) for h in r] for r in tablo[1:]]
            genislik = (A4[0] - 4 * cm)
            oran = [max(len(h), 6) for h in basliklar]
            for r in tablo[1:]:
                for i, h in enumerate(r[:len(oran)]):
                    oran[i] = max(oran[i], min(len(h), 60))
            top = sum(oran)
            t = Table(veri, colWidths=[genislik * o / top for o in oran], repeatRows=1)
            t.setStyle(TableStyle([
                ('BACKGROUND', (0, 0), (-1, 0), VURGU), ('VALIGN', (0, 0), (-1, -1), 'TOP'),
                ('ROWBACKGROUNDS', (0, 1), (-1, -1), [colors.white, ZEMIN]),
                ('GRID', (0, 0), (-1, -1), 0.4, CIZGI), ('TOPPADDING', (0, 0), (-1, -1), 4), ('BOTTOMPADDING', (0, 0), (-1, -1), 4),
            ]))
            akis.append(t)
            akis.append(Spacer(1, 8))
            tablo.clear()

    ilk_baslik = True
    for ham in md.splitlines():
        s = ham.rstrip()
        if s.startswith('|'):
            if paragraf or maddeler:
                b = list(tablo); tablo.clear(); bosalt(); tablo.extend(b)
            # Hucre icindeki kacisli boru (\|) sutun ayirmaz
            hucre = [h.strip().replace('\x00', '\\|') for h in s.strip().strip('|').replace('\\|', '\x00').split('|')]
            if all(re.fullmatch(r':?-{2,}:?', h) for h in hucre):
                continue
            tablo.append(hucre)
            continue
        if tablo:
            bosalt()
        if not s.strip():
            bosalt(); continue
        if s.startswith('# '):
            bosalt(); akis.append(Paragraph(satir_ici(s[2:]), S['h1'])); continue
        if s.startswith('## '):
            bosalt(); akis.append(Paragraph(satir_ici(s[3:]), S['h2'])); continue
        if s.startswith('### '):
            bosalt(); akis.append(Paragraph(satir_ici(s[4:]), S['h3'])); continue
        if s.startswith('_') and s.endswith('_') and ilk_baslik:
            bosalt(); akis.append(Paragraph(satir_ici(s.strip('_')), S['alt'])); ilk_baslik = False; continue
        if s.startswith('> '):
            bosalt()
            t = Table([[Paragraph(satir_ici(s[2:]), S['not'])]], colWidths=[A4[0] - 4 * cm])
            t.setStyle(TableStyle([('BACKGROUND', (0, 0), (-1, -1), ZEMIN), ('LINEBEFORE', (0, 0), (0, -1), 3, VURGU),
                                   ('LEFTPADDING', (0, 0), (-1, -1), 10), ('TOPPADDING', (0, 0), (-1, -1), 6), ('BOTTOMPADDING', (0, 0), (-1, -1), 6)]))
            akis.append(t); akis.append(Spacer(1, 6)); continue
        if s.lstrip().startswith('- '):
            if paragraf:
                p = list(paragraf); paragraf.clear(); akis.append(Paragraph(satir_ici(' '.join(p)), S['p']))
            maddeler.append(s.lstrip()[2:]); continue
        if maddeler and ham.startswith('  '):
            maddeler[-1] += ' ' + s.strip(); continue
        if maddeler:
            bosalt()
        paragraf.append(s.strip())
    bosalt()
    return akis


def sayfa(c, doc):
    c.saveState()
    c.setFont('Govde', 8)
    c.setFillColor(SOLUK)
    c.drawString(2 * cm, 1.2 * cm, ALT)
    c.drawRightString(A4[0] - 2 * cm, 1.2 * cm, str(doc.page))
    c.restoreState()


ALT = 'Seneschal · Oyun alanı · kurgusal kullanıcı, gerçek veri yok'

if __name__ == '__main__':
    girdi, cikti = sys.argv[1], sys.argv[2]
    if len(sys.argv) > 3:  # kullanim: pdf.py girdi.md cikti.pdf "Persona 2"
        ALT = f'Seneschal · Oyun alanı · kurgusal kullanıcı ({sys.argv[3]}), gerçek veri yok'
    md = open(girdi, encoding='utf-8').read()
    doc = SimpleDocTemplate(cikti, pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm, topMargin=1.8 * cm, bottomMargin=2 * cm,
                            title='Seneschal haftalık simülasyon raporu', author='Oyun alanı')
    doc.build(kur(md), onFirstPage=sayfa, onLaterPages=sayfa)
    print('ok', cikti)
