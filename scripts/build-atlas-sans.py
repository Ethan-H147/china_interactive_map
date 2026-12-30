"""Build Atlas Sans from IBM Plex Sans 3.201. Requires fonttools and brotli.

Download SOURCE_URL to artifacts/IBMPlexSans-variable.ttf before the first
build. The optional --ttf path also produces an installable variable font.
"""
import argparse
import hashlib
import unicodedata
from copy import deepcopy
from pathlib import Path

from fontTools import subset
from fontTools.pens.ttGlyphPen import TTGlyphPen
from fontTools.ttLib import TTFont
from fontTools.ttLib.tables.TupleVariation import TupleVariation
from fontTools.varLib.instancer import instantiateVariableFont

VENDOR = Path(__file__).resolve().parents[1] / "dist" / "vendor"
SOURCE = VENDOR.parents[1] / "artifacts" / "IBMPlexSans-variable.ttf"
SOURCE_URL = "https://raw.githubusercontent.com/google/fonts/main/ofl/ibmplexsans/IBMPlexSans%5Bwdth%2Cwght%5D.ttf"
SOURCE_SHA256 = "3b031aa4216174205bd8471f88a49b91f093169e9e87bd5262242bc5967fe2e3"
OUTPUT = VENDOR / "atlas-sans-latin.woff2"


def capital_b(stem, inside, rim, shoulder, waist, vertical, horizontal):
    # The lower bowl projects a little farther, but both counters have the
    # same height. Keep the short upright section of the Plex curves.
    pen = TTGlyphPen(None)
    pen.moveTo((stem, 0))
    pen.lineTo((stem, 698))
    pen.lineTo((shoulder - 9, 698))
    pen.qCurveTo((rim - 94, 698), (rim - 10, 605), (rim - 10, 523))
    pen.qCurveTo((rim - 10, 451), (rim - 68, 369), (waist, 352))
    pen.lineTo((waist, 346))
    pen.qCurveTo((rim - 58, 331), (rim, 247), (rim, 175))
    pen.qCurveTo((rim, 93), (rim - 84, 0), (shoulder, 0))
    pen.closePath()
    for bottom, top, edge in [(horizontal, 349 - horizontal // 2, rim - vertical),
                              (349 + horizontal // 2, 698 - horizontal, rim - vertical - 10)]:
        radius = (top - bottom - 32) // 2
        start = edge - radius
        k = round(radius * .44)
        pen.moveTo((inside, top))
        pen.lineTo((inside, bottom))
        pen.lineTo((start, bottom))
        pen.qCurveTo((start + k, bottom), (edge, bottom + radius - k), (edge, bottom + radius))
        pen.lineTo((edge, top - radius))
        pen.qCurveTo((edge, top - radius + k), (start + k, top), (start, top))
        pen.closePath()
    return pen.glyph()


def capital_e(stem, inside, end, middle, stroke):
    # Keep the shorter middle arm but make the two openings equal.
    pen = TTGlyphPen(None)
    low = (698 - stroke) // 2
    high = 698 - low
    pen.moveTo((stem, 0))
    for point in [(stem, 698), (end, 698), (end, 698 - stroke),
                  (inside, 698 - stroke), (inside, high), (middle, high),
                  (middle, low), (inside, low), (inside, stroke),
                  (end, stroke), (end, 0)]:
        pen.lineTo(point)
    pen.closePath()
    return pen.glyph()


def figure_eight(half_width, pinch, vertical, horizontal):
    # Mirror the control points around the digit axis. Narrow the upper
    # opening by just 5 units per side, leaving its center on the same axis.
    pen = TTGlyphPen(None)
    pen.moveTo((300, -12))
    for sign in (-1, 1):
        def x(distance):
            return 300 + sign * distance

        wide, narrow = x(half_width), x(half_width - 5)
        neck = x(pinch)
        outer = x(round(half_width * .48))
        inner = x(round((half_width - 5) * .48))
        if sign < 0:
            pen.qCurveTo((outer, -12), (wide, 87), (wide, 178))
            pen.qCurveTo((wide, 260), (x(half_width - 68), 331), (neck, 346))
            pen.lineTo((neck, 352))
            pen.qCurveTo((x(half_width - 73), 367), (narrow, 438), (narrow, 520))
            pen.qCurveTo((narrow, 611), (inner, 710), (300, 710))
        else:
            pen.qCurveTo((inner, 710), (narrow, 611), (narrow, 520))
            pen.qCurveTo((narrow, 438), (x(half_width - 73), 367), (neck, 352))
            pen.lineTo((neck, 346))
            pen.qCurveTo((x(half_width - 68), 331), (wide, 260), (wide, 178))
            pen.qCurveTo((wide, 87), (outer, -12), (300, -12))
    pen.closePath()
    for bottom, top, rx in [(horizontal - 12, 349 - horizontal // 2, half_width - vertical),
                            (349 + horizontal // 2, 710 - horizontal, half_width - vertical - 5)]:
        ry = (top - bottom - 16) // 2
        kx, ky = round(rx * .45), round(ry * .45)
        pen.moveTo((300, bottom))
        pen.qCurveTo((300 + kx, bottom), (300 + rx, bottom + ry - ky), (300 + rx, bottom + ry))
        pen.lineTo((300 + rx, top - ry))
        pen.qCurveTo((300 + rx, top - ry + ky), (300 + kx, top), (300, top))
        pen.qCurveTo((300 - kx, top), (300 - rx, top - ry + ky), (300 - rx, top - ry))
        pen.lineTo((300 - rx, bottom + ry))
        pen.qCurveTo((300 - rx, bottom + ry - ky), (300 - kx, bottom), (300, bottom))
        pen.closePath()
    return pen.glyph()


def replace_masters(font, name, light, regular, bold):
    variations = []
    for extreme, peak in [(light, -1), (bold, 1)]:
        assert extreme.endPtsOfContours == regular.endPtsOfContours
        assert extreme.flags == regular.flags
        deltas = list(extreme.coordinates - regular.coordinates)
        # Carry forward the four phantom points for unchanged spacing.
        original = next(v for v in font["gvar"].variations[name] if v.axes["wght"][1] == peak)
        variations.append(TupleVariation(original.axes, deltas + original.coordinates[-4:]))
    font["glyf"][name] = regular
    font["gvar"].variations[name] = variations


def latin_source():
    if not SOURCE.exists() or hashlib.sha256(SOURCE.read_bytes()).hexdigest() != SOURCE_SHA256:
        raise ValueError(f"Expected IBM Plex Sans 3.201 at {SOURCE} from {SOURCE_URL}")
    font = TTFont(SOURCE, recalcTimestamp=False)
    # Keep the original punctuation and all Latin forms, including Vietnamese
    # and mark anchors. Other writing systems retain their own fonts.
    with TTFont(VENDOR / "ibm-plex-sans-latin.woff2") as original:
        coverage = set(original.getBestCmap())
    coverage.update(cp for cp in font.getBestCmap() if cp < 0x370 or
                    "LATIN" in unicodedata.name(chr(cp), ""))
    options = subset.Options()
    options.glyph_names = True
    options.name_IDs = ["*"]
    options.layout_features = ["*"]
    subsetter = subset.Subsetter(options=options)
    subsetter.populate(unicodes=coverage, glyphs=["epsilon", "Sigma", "uni2032"])
    subsetter.subset(font)
    # The two Greek shapes are components of Latin phonetic letters only.
    for table in font["cmap"].tables:
        for letter in "εΣ":
            table.cmap.pop(ord(letter), None)
    instantiateVariableFont(font, {"wdth": 100}, inplace=True)
    return font


def extra_outlines(stroke):
    """Compatible outlines at the thin, regular and bold masters."""
    pen = TTGlyphPen(None)
    s = stroke

    def polygon(*points):
        pen.moveTo(points[0])
        for point in points[1:]:
            pen.lineTo(point)
        pen.closePath()

    def rect(x, y, w, h):
        polygon((x, y), (x, y + h), (x + w, y + h), (x + w, y))

    # Khoekhoe click letters. Use one contour for the crossed bar.
    t = round(.82 * s)
    rect(150 - t // 2, -138, t, 898)
    yield "ǀ", pen.glyph(), 300
    for x in (140, 340):
        rect(x - t // 2, -138, t, 898)
    yield "ǁ", pen.glyph(), 480
    l, r = 250 - t // 2, 250 + t // 2
    polygon((l, -138), (l, 230-t), (50, 230-t), (50, 230), (l, 230),
            (l, 410-t), (50, 410-t), (50, 410), (l, 410), (l, 760),
            (r, 760), (r, 410), (450, 410), (450, 410-t), (r, 410-t),
            (r, 230), (450, 230), (450, 230-t), (r, 230-t), (r, -138))
    yield "ǂ", pen.glyph(), 500

    # Ezh for Skolt Sámi. The lower bowl continues below the baseline.
    for letter, top, bottom in [("Ʒ", 698, -12), ("ʒ", 516, -205)]:
        y = bottom + 414
        pen.moveTo((57, top))
        pen.lineTo((469, top))
        pen.lineTo((469, top - t))
        join, diagonal = 266 + s // 2, round(s * 1.22)
        pen.lineTo((join, y))
        pen.qCurveTo((492, y), (492, bottom + 212))
        pen.qCurveTo((492, bottom), (253, bottom))
        pen.qCurveTo((103, bottom), (30, bottom + 100))
        pen.lineTo((30 + t, bottom + 100 + t // 2))
        pen.qCurveTo((143, bottom + t), (253, bottom + t))
        pen.qCurveTo((492-s, bottom + t), (492-s, bottom + 212))
        pen.qCurveTo((492-s, y-t), (257, y-t))
        pen.lineTo((150, y-t))
        pen.lineTo((150, y))
        pen.lineTo((join - diagonal, y))
        pen.lineTo((469 - diagonal, top - t))
        pen.lineTo((57, top - t))
        pen.closePath()
        yield letter, pen.glyph(), 550

    # Tap, esh and pharyngealization signs in transcription and aliases.
    pen.moveTo((86, 0))
    pen.lineTo((86, 254))
    pen.qCurveTo((86, 516), (346, 516))
    pen.lineTo((346, 516-s))
    pen.qCurveTo((86+s, 516-s), (86+s, 254))
    pen.lineTo((86+s, 0))
    pen.closePath()
    yield "ɾ", pen.glyph(), 381
    l, r = 195 - s // 2, 195 + s // 2
    pen.moveTo((22, -205))
    pen.lineTo((22, -205+t))
    pen.qCurveTo((l, -205+t), (l, -42))
    pen.lineTo((l, 564))
    pen.qCurveTo((l, 740), (368, 740))
    pen.lineTo((368, 740-t))
    pen.qCurveTo((r, 740-t), (r, 564))
    pen.lineTo((r, -42))
    pen.qCurveTo((r, -205), (22, -205))
    pen.closePath()
    yield "ʃ", pen.glyph(), 390
    pen.moveTo((234, 740))
    pen.qCurveTo((45, 740), (45, 576))
    pen.qCurveTo((45, 477), (153, 423))
    pen.lineTo((153 + t//2, 423 + t//2))
    pen.qCurveTo((45+t, 510), (45+t, 576))
    pen.qCurveTo((45+t, 740-t), (234, 740-t))
    pen.closePath()
    yield "ˁ", pen.glyph(), 283
    rect(-t // 2, 590, t, 175)
    yield "\u030d", pen.glyph(), 0
    t = round(s * .6)
    polygon((45, 765-t), (45, 765), (219, 765), (219, 604), (219-t, 604), (219-t, 765-t))
    yield "\u031a", pen.glyph(), 0


def add_geographic_letters(font):
    glyf = font["glyf"]
    widths = font["HVAR"].table.AdvWidthMap.mapping

    def register(letter, glyph, advance, base="uni0307"):
        name = f"uni{ord(letter):04X}"
        glyf[name] = glyph
        glyph.recalcBounds(glyf)
        font["hmtx"][name] = advance, glyph.xMin
        widths[name] = widths[base]
        for table in font["cmap"].tables:
            if table.isUnicode():
                table.cmap[ord(letter)] = name
        return name

    masters = [list(extra_outlines(s)) for s in (22, 80, 146)]
    for thin, regular, bold in zip(*masters, strict=True):
        letter, glyph, width = regular
        name = register(letter, glyph, width)
        variations = []
        for peak, (_, master, _) in [(-1, thin), (1, bold)]:
            assert master.flags == glyph.flags
            deltas = list(master.coordinates - glyph.coordinates) + [(0, 0)] * 4
            variations.append(TupleVariation({"wght": (min(0, peak), peak, max(0, peak))}, deltas))
        font["gvar"].variations[name] = variations

    def compose(letter, base, mark=None, dx=0, dy=0, turn=False, mirror=False):
        pen = TTGlyphPen(glyf)
        width = font["hmtx"][base][0]
        if turn or mirror:
            pen.addComponent(base, (-1, 0, 0, -1 if turn else 1, width, turn or 0))
        else:
            pen.addComponent(base, (1, 0, 0, 1, dx if not mark else 0, dy if not mark else 0))
        if mark:
            pen.addComponent(mark, (1, 0, 0, 1, dx, dy))
        glyph = pen.glyph()
        combining = unicodedata.combining(letter)
        name = register(letter, glyph, 0 if combining else width, "uni0307" if combining else base)
        variations = []
        for v in font["gvar"].variations[base]:
            advance = v.coordinates[-3][0]
            offsets = [(advance if turn or mirror else 0, 0)]
            if mark:
                offsets.append((round(advance / 2), 0))
            phantom = [(0, 0)] * 4 if combining else v.coordinates[-4:]
            variations.append(TupleVariation(v.axes, offsets + phantom))
        font["gvar"].variations[name] = variations

    compose("Ǩ", "K", "caron.case", 14)
    compose("ǩ", "k", "caron.case", -32, 18)
    compose("Ǯ", "uni01B7", "caron.case", -25)
    compose("ǯ", "uni0292", "caron", -25)
    for letter, base, accent, y in [("Ḫ", "H", "breve", -810), ("ḫ", "h", "breve", -810),
                                    ("Ḓ", "D", "circumflex", -826), ("ḓ", "d", "circumflex", -826)]:
        compose(letter, base, accent, font["hmtx"][base][0] // 2 - 300, y)
    for letter, base in [("ǃ", "exclam"), ("ʹ", "uni2032"), ("ɛ", "epsilon")]:
        compose(letter, base)
    compose("Ʃ", "Sigma")
    compose("Ɛ", "three", mirror=True)
    compose("Ʌ", "V", turn=698)
    compose("Ɯ", "M", turn=698)
    compose("ʌ", "v", turn=516)
    compose("ɯ", "m", turn=516)
    compose("\u032d", "circumflex", dx=-300, dy=-826)
    compose("\u032e", "breve", dx=-300, dy=-810)
    # Turn m, extending its first stem to make the final descender.
    turned = deepcopy(glyf["m"])
    turned.removeHinting()
    for i in (2, 3):
        x, _ = turned.coordinates[i]
        turned.coordinates[i] = (x, 721)
    glyf["m.long"] = turned
    font["hmtx"]["m.long"] = font["hmtx"]["m"]
    widths["m.long"] = widths["m"]
    font["gvar"].variations["m.long"] = font["gvar"].variations["m"]
    compose("ɰ", "m.long", turn=516)

    # Reuse the above/below dots' anchors for additional combining marks.
    for lookup in font["GPOS"].table.LookupList.Lookup:
        for sub in lookup.SubTable:
            sub = getattr(sub, "ExtSubTable", sub)
            if not hasattr(sub, "MarkCoverage"):
                continue
            coverage, marks = sub.MarkCoverage.glyphs, sub.MarkArray
            if "uni0307" in coverage:
                anchor, names = "uni0307", ("uni030D", "uni031A")
            elif "uni0323" in coverage:
                anchor, names = "uni0323", ("uni032D", "uni032E")
            else:
                continue
            dot = marks.MarkRecord[coverage.index(anchor)]
            for name in names:
                coverage.append(name)
                marks.MarkRecord.append(deepcopy(dot))
                marks.MarkCount += 1
                font["GDEF"].table.GlyphClassDef.classDefs[name] = 3


def build(ttf=None):
    font = latin_source()
    axis, = font["fvar"].axes
    assert (axis.axisTag, axis.minValue, axis.defaultValue, axis.maxValue) == ("wght", 100, 400, 700)
    assert font["head"].unitsPerEm == 1000
    replace_masters(font, "B",
                    capital_b(108, 130, 550, 375, 420, 24, 20),
                    capital_b(93, 177, 590, 404, 448, 90, 74),
                    capital_b(77, 229, 627, 443, 477, 158, 126))
    replace_masters(font, "E",
                    capital_e(108, 130, 489, 477, 20),
                    capital_e(93, 177, 519, 499, 74),
                    capital_e(77, 229, 552, 506, 134))
    replace_masters(font, "eight",
                    figure_eight(228, 74, 24, 20),
                    figure_eight(242, 102, 89, 72),
                    figure_eight(260, 123, 157, 114))
    add_geographic_letters(font)
    # Place names and pronunciation guides can contain either composed or
    # decomposed accents. Administrative type labels are also uppercased.
    sample = "ǁKaras ǃNamiǂNûs ǩǯʹ Saˁadli ḓḪḫ ɛɯɰɾʃʌ k̚ lia̍p Aorōkin M̧ajeļ"
    required = set(range(0x100, 0x180)) | set(range(0x1EA0, 0x1EFA))
    for text in (sample, sample.upper(), sample.lower()):
        required.update(map(ord, text + unicodedata.normalize("NFD", text)))
    missing = required.difference(font.getBestCmap())
    if missing:
        raise ValueError(f"Missing Atlas Sans characters: {sorted(missing)}")
    for record in font["name"].names:
        if record.nameID == 0:
            continue
        name = record.toUnicode().replace("IBM Plex Sans", "Atlas Sans").replace("IBMPlexSans", "AtlasSans")
        name = {3: "1.100;BAtl;AtlasSans-Regular", 5: "Version 1.100"}.get(record.nameID, name)
        record.string = name.encode(record.getEncoding())
    font["name"].setName("Derived from IBM Plex Sans 3.201 for Boundary Atlas. Modified B, E and eight; expanded Latin coverage.", 10, 3, 1, 1033)
    font["OS/2"].achVendID = "BAtl"
    font["head"].fontRevision = 1.1
    font.flavor = "woff2"
    font.save(OUTPUT)
    if ttf:
        font.flavor = None
        font.save(ttf)


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--ttf", type=Path)
    build(parser.parse_args().ttf)
