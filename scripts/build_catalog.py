"""Prepare the local reference library and compile the Part II study catalog."""

from __future__ import annotations

import argparse
import json
import re
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ASSETS = ROOT / "assets"
SECTION_STYLES = (
    ("pain", "Pain", "#a34534", "pain"),
    ("temperature", "Body temperature", "#a24e28", "temperature"),
    ("neurology", "Nervous system", "#514984", "neurology"),
    ("senses", "Eyes, ears, nose & throat", "#315d86", "senses"),
    ("circulation", "Circulation & breathing", "#963a4b", "circulation"),
    ("digestion", "Gastrointestinal function", "#805222", "digestion"),
    ("renal", "Renal & urinary function", "#286978", "renal"),
    ("skin", "Skin", "#8a3d68", "skin"),
    ("hematology", "Hematology", "#964137", "hematology"),
)
LABEL = re.compile(r"^(FIGURE|TABLE)\s*(\d+)\s*[-–−]\s*(\d+[A-Z]?)\b\s*[.:]?\s*", re.ASCII)
PRINTED_PAGE = re.compile(r"^\d+$")
FIGURE_GUIDES = {
    "Figure 26-2": (
        "Alpha motor neurons activate the extrafusal fibers that generate skeletal muscle force. "
        "Their loss causes lower motor neuron weakness. Gamma motor neurons act on intrafusal "
        "fibers within muscle spindles and help regulate the response to stretch."
    ),
    "Figure 56-4": (
        "In a collecting-duct principal cell, sodium enters through the epithelial sodium channel "
        "(ENaC). This makes the tubular lumen electrically negative and favors potassium secretion "
        "through the ROMK and BK channels. Nearby beta-intercalated cells transport chloride through "
        "pendrin and basolateral chloride channels. Water follows the osmotic gradient through "
        "aquaporin-2 on the luminal side and aquaporins 3 and 4 on the opposite side."
    ),
    "Figure 63-17": (
        "Latency is the time between drug exposure and the reaction. Immediate reactions mediated "
        "by immunoglobulin E (IgE), and other immediate reactions, typically occur in less than six "
        "hours. Delayed reactions may take hours, days, or weeks. Use timing alongside the clinical "
        "findings to narrow the reaction pattern."
    ),
}


def write_json(path: Path, data: object) -> None:
    path.write_text(json.dumps(data, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def text_blocks(page):
    import fitz

    flags = fitz.TEXTFLAGS_DICT & ~fitz.TEXT_PRESERVE_IMAGES
    return page.get_text("dict", flags=flags)["blocks"]


def lines_in(block):
    return ["".join(span["text"] for span in line["spans"]).strip() for line in block["lines"]]


def page_items(page, chapter_number: int):
    """Locate captions printed for this chapter, ignoring adjacent chapter material."""
    for block in text_blocks(page):
        lines = lines_in(block)
        for position, line in enumerate(lines):
            caption_position = position
            if line in {"FIGURE", "TABLE"} and position + 1 < len(lines):
                position += 1
                line = f"{line} {lines[position]}"
            match = LABEL.match(line)
            if not match or int(match[2]) != chapter_number:
                continue

            kind = match[1].lower()
            label = f"{kind.title()} {match[2]}-{match[3]}"
            tail = [line[match.end():]]
            if kind == "figure" or not tail[0]:
                for next_line in lines[position + 1:]:
                    if LABEL.match(next_line):
                        break
                    tail.append(next_line)
            description = re.sub(r"(?<=\w)-\s+(?=[a-z])", "", " ".join(tail))
            description = re.sub(r"\s+", " ", description).strip()
            x0, _, x1, _ = block["bbox"]
            top = block["lines"][caption_position]["bbox"][1]
            yield kind, label, FIGURE_GUIDES.get(label, description), (x0, top, x1)


def figure_clip(page, label: str, description: str, caption, images):
    """Isolate a source image when its bounds align closely with the printed caption."""
    import fitz

    if label == "Figure 14-2":
        return fitz.Rect(320, 23, 548, 431)
    if re.search(r"\bpanels?\b|(?:^|\.\s)[A-D]\.\s|\([A-D]\)", description, re.IGNORECASE):
        return None

    left, top, right = caption
    candidates = [
        rect for rect in images
        if -1 <= top - rect.y1 <= 16
        and abs(rect.x0 - left) <= 9
        and abs(rect.x1 - right) <= 9
        and rect.height >= 45
    ]
    if len(candidates) != 1:
        return None

    rect = candidates[0]
    return (rect + (-1, -1, 1, 1)) & page.rect


def save_webp(page, path: Path, width: int, *, clip=None, quality: int = 88) -> None:
    import fitz
    from PIL import Image

    scale = width / (clip.width if clip else page.rect.width)
    pixmap = page.get_pixmap(matrix=fitz.Matrix(scale, scale), clip=clip, alpha=False)
    image = Image.frombytes("RGB", (pixmap.width, pixmap.height), pixmap.samples)
    image.save(path, "WEBP", quality=quality, method=4)


def printed_page(page) -> int | None:
    width = page.rect.width
    for block in text_blocks(page):
        x0, y0, x1, y1 = block["bbox"]
        if y0 > 45 or y1 > 46 or (x1 > 40 and x0 < width - 40):
            continue
        for line in lines_in(block):
            if PRINTED_PAGE.fullmatch(line):
                return int(line)
    return None


def chapter_catalog(chapter_path: Path, number: int, title: str, section: str) -> dict:
    import fitz

    source = f"assets/source/ch-{number:03}.pdf"
    shutil.copyfile(chapter_path, ROOT / source)
    figures = []
    tables = []
    seen = set()
    with fitz.open(chapter_path) as chapter:
        for page_number, page in enumerate(chapter, 1):
            rendered = False
            images = [fitz.Rect(image["bbox"]) for image in page.get_image_info()]
            for kind, label, description, position in page_items(page, number):
                if label in seen:
                    continue
                seen.add(label)

                entry = {"label": label, "description": description, "page": page_number}
                if kind == "figure":
                    stem = f"assets/figures/ch-{number:03}-p-{page_number:02}"
                    clip = figure_clip(page, label, description, position, images)
                    if clip is not None:
                        item = label.split("-")[-1]
                        stem = f"{stem}-fig-{item.lower()}"
                    entry.update(image=f"{stem}.webp", preview=f"{stem}-sm.webp", focused=clip is not None)
                    if clip is not None:
                        save_webp(page, ROOT / entry["image"], 1180, clip=clip, quality=85)
                        save_webp(page, ROOT / entry["preview"], 395, clip=clip, quality=80)
                    elif not rendered:
                        save_webp(page, ROOT / entry["image"], 1500, quality=80)
                        save_webp(page, ROOT / entry["preview"], 395, quality=78)
                        rendered = True
                    figures.append(entry)
                else:
                    tables.append(entry)

        first = printed_page(chapter[0])
        last = printed_page(chapter[-1])
        return {
            "number": number,
            "title": title,
            "section": section,
            "pages": len(chapter),
            "printed": [first, last],
            "source": source,
            "figures": figures,
            "tables": tables,
        }


def refresh_sources(references: Path) -> None:
    import fitz

    part_path, = (references / "Harrisons 22e Parts").glob("Part 02*.pdf")
    chapter_dir, = (references / "Harrisons 22e Chapters").glob("Part 02*")
    for name in ("source", "figures"):
        (ASSETS / name).mkdir(parents=True, exist_ok=True)

    sections = []
    chapters = []
    with fitz.open(part_path) as part:
        for level, title, _ in part.get_toc():
            if level == 1:
                section_id, short, color, icon = SECTION_STYLES[len(sections)]
                sections.append({
                    "id": section_id,
                    "title": re.sub(r"^SECTION \d+\s+", "", title),
                    "short": short,
                    "color": color,
                    "icon": icon,
                })
            elif level == 2:
                chapter_number, chapter_title = title.split(" ", 1)
                number = int(chapter_number)
                chapter_path, = chapter_dir.glob(f"{number:03} - *.pdf")
                chapters.append(chapter_catalog(chapter_path, number, chapter_title, sections[-1]["id"]))

        if [chapter["number"] for chapter in chapters] != list(range(14, 71)):
            raise ValueError("Chapter numbers do not match the 22nd edition Part II catalog.")
        if len(sections) != len(SECTION_STYLES):
            raise ValueError("The source should contain exactly nine sections.")

        # Figure 14-2A, panel bounds measured against page 2 of the Part II PDF.
        save_webp(part[1], ASSETS / "nociceptor.webp", 900, clip=fitz.Rect(324, 25, 545, 222))

    index_path = ASSETS / "source-index.json"
    if index_path.exists():
        previous = json.loads(index_path.read_text(encoding="utf-8"))
        kept = {item[key] for chapter in chapters for item in chapter["figures"] for key in ("image", "preview")}
        for item in (item for chapter in previous["chapters"] for item in chapter["figures"]):
            for key in ("image", "preview"):
                path = ROOT / item[key]
                if item[key] not in kept and path.resolve().parent == (ASSETS / "figures").resolve():
                    path.unlink(missing_ok=True)
    write_json(index_path, {"sections": sections, "chapters": chapters})
    figures = sum(len(chapter["figures"]) for chapter in chapters)
    tables = sum(len(chapter["tables"]) for chapter in chapters)
    print(f"Indexed {len(chapters)} chapter PDFs, {figures} figure labels, and {tables} table labels.")


def compile_catalog() -> None:
    data = json.loads((ASSETS / "source-index.json").read_text(encoding="utf-8"))
    lessons = {}
    for path in sorted((ROOT / "content").glob("lessons-*.json")):
        batch = json.loads(path.read_text(encoding="utf-8-sig"))
        if overlap := set(lessons).intersection(batch):
            raise ValueError(f"Duplicate lessons in {path.name}: {sorted(overlap)}")
        lessons.update(batch)

    expected = {str(chapter["number"]) for chapter in data["chapters"]}
    if set(lessons) != expected:
        raise ValueError(f"Missing lessons: {sorted(expected - lessons.keys())}. Unexpected: {sorted(lessons.keys() - expected)}.")
    for chapter in data["chapters"]:
        lesson = lessons[str(chapter["number"])]
        fields = ("summary", "focus", "topics", "case", "comparison", "recall")
        chapter.update({key: lesson[key] for key in fields})
        for figure in chapter["figures"]:
            figure["description"] = FIGURE_GUIDES.get(figure["label"], figure["description"])

    catalog = json.dumps(data, ensure_ascii=False, separators=(",", ":"))
    (ASSETS / "catalog.js").write_text(
        f"// Generated by scripts/build_catalog.py.\nwindow.HarrisonCatalog = {catalog};\n",
        encoding="utf-8",
    )
    print(f"Compiled {len(lessons)} chapter lessons.")


def main() -> None:
    """Generate reference assets from the local PDFs, or compile changed lesson text."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--references", type=Path, help="The repository references directory.")
    parser.add_argument("--sources-only", action="store_true", help="Refresh PDF assets and their index without compiling lessons.")
    args = parser.parse_args()
    if args.sources_only and args.references is None:
        parser.error("--sources-only requires --references")
    if args.references is not None:
        refresh_sources(args.references)
    if not args.sources_only:
        compile_catalog()


if __name__ == "__main__":
    main()
