import json
import re
from collections import defaultdict
from pathlib import Path

import pymupdf
from pypdf import PdfReader


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = Path(__file__).resolve().parent
ASSETS = OUTPUT / "assets"
DATA = OUTPUT / "data"

BOOKLETS = [
    {
        "id": "A",
        "title": "交通標誌",
        "pdf": "C_Fascicule1_TrafficSigns.pdf",
        "expected": 176,
        "figure_max": 176,
        "question_pages": range(3, 33),
    },
    {
        "id": "B",
        "title": "路面交通情況",
        "pdf": "C_Fascicule2_RoadConditions.pdf",
        "expected": 66,
        "figure_max": 42,
        "question_pages": range(3, 14),
    },
    {
        "id": "C",
        "title": "交通規則",
        "pdf": "C_Fascicule3_TrafficRegulations.pdf",
        "expected": 150,
        "figure_max": 0,
        "question_pages": range(3, 30),
    },
    {
        "id": "D",
        "title": "違規罰則",
        "pdf": "C_Fascicule4_TrafficOffencesPenalties.pdf",
        "expected": 139,
        "figure_max": 0,
        "question_pages": range(3, 30),
    },
    {
        "id": "E",
        "title": "安全駕駛",
        "pdf": "C_Fascicule5_DrivingSafety.pdf",
        "expected": 116,
        "figure_max": 0,
        "question_pages": range(3, 27),
    },
]

CHINESE_DIGITS = {
    "零": 0,
    "一": 1,
    "二": 2,
    "兩": 2,
    "三": 3,
    "四": 4,
    "五": 5,
    "六": 6,
    "七": 7,
    "八": 8,
    "九": 9,
}
QUESTION_PATTERN = re.compile(
    r"問\s*(\d+)\s*\)?\s*(.*?)(?=問\s*\d+\s*\)?\s*|$)"
)
FIGURE_PATTERN = re.compile(r"圖\s*([0-9零一二兩三四五六七八九十百]+)")
OPTION_PATTERN = re.compile(r"([A-D])\s*[.．]\s*")


def chinese_number(value):
    if value.isdigit():
        return int(value)

    total = 0
    current = 0
    for character in value:
        if character == "百":
            total += max(current, 1) * 100
            current = 0
        elif character == "十":
            total += max(current, 1) * 10
            current = 0
        elif character in CHINESE_DIGITS:
            current = CHINESE_DIGITS[character]
        else:
            return None
    return total + current


def normalize_text(text):
    return re.sub(r"\s+", " ", text or "").strip()


def render_figure(document, page_number, figure_number, rectangle, booklet_id):
    filename = f"{booklet_id}-{figure_number:03}.png"
    pixmap = document[page_number - 1].get_pixmap(
        matrix=pymupdf.Matrix(2, 2),
        clip=rectangle,
        alpha=False,
    )
    pixmap.save(ASSETS / filename)
    return f"assets/{filename}"


def render_booklet_a():
    document = pymupdf.open(ROOT / BOOKLETS[0]["pdf"])
    image_paths = {}

    page = document[33]
    cell_width = page.rect.width / 10
    scan = page.get_pixmap(matrix=pymupdf.Matrix(2, 2), alpha=False)
    samples = memoryview(scan.samples)
    channel_count = scan.n
    row_counts = []
    for y in range(scan.height):
        start = y * scan.stride
        row = samples[start : start + scan.width * channel_count]
        row_counts.append(
            sum(
                1
                for x in range(0, len(row), channel_count)
                if min(row[x], row[x + 1], row[x + 2]) < 235
            )
        )

    content_rows = []
    for y, count in enumerate(row_counts):
        if count <= 20:
            continue
        if not content_rows or y - content_rows[-1][1] > 10:
            content_rows.append([y, y])
        else:
            content_rows[-1][1] = y

    if len(content_rows) < 10:
        raise ValueError("第一冊圖版無法辨認十列圖像")

    content_rows = content_rows[-10:]
    scale_y = scan.height / page.rect.height
    for figure_number in range(1, 101):
        row, column = divmod(figure_number - 1, 10)
        row_top, row_bottom = content_rows[row]
        rectangle = pymupdf.Rect(
            column * cell_width,
            max(0, (row_top - 4) / scale_y),
            (column + 1) * cell_width,
            min(page.rect.height, (row_bottom + 4) / scale_y),
        )
        image_paths[figure_number] = render_figure(
            document, 34, figure_number, rectangle, "A"
        )

    page = document[34]
    labels = {}
    for word in page.get_text("words"):
        try:
            figure_number = int(word[4])
        except ValueError:
            continue
        if 101 <= figure_number <= 176:
            labels[figure_number] = (
                (word[0] + word[2]) / 2,
                (word[1] + word[3]) / 2,
            )

    if set(labels) != set(range(101, 177)):
        raise ValueError("第一冊圖版缺少圖號")

    rows = defaultdict(list)
    for figure_number, (center_x, center_y) in labels.items():
        rows[round(center_y, 1)].append((figure_number, center_x, center_y))

    for row in rows.values():
        row.sort(key=lambda item: item[1])
        for index, (figure_number, center_x, center_y) in enumerate(row):
            left = 0 if index == 0 else (row[index - 1][1] + center_x) / 2 - 8
            right = (
                page.rect.width
                if index == len(row) - 1
                else (center_x + row[index + 1][1]) / 2 + 8
            )
            rectangle = pymupdf.Rect(
                max(0, left),
                max(0, center_y - 64),
                min(page.rect.width, right),
                min(page.rect.height, center_y + 8),
            )
            image_paths[figure_number] = render_figure(
                document, 35, figure_number, rectangle, "A"
            )

    return image_paths


def render_booklet_b():
    document = pymupdf.open(ROOT / BOOKLETS[1]["pdf"])
    image_paths = {}

    for page_number in range(15, 20):
        page = document[page_number - 1]
        labels = {}
        for word in page.get_text("words"):
            try:
                figure_number = int(word[4])
            except ValueError:
                continue
            minimum = 1 if page_number == 15 else 11 + (page_number - 16) * 8
            maximum = 10 if page_number == 15 else minimum + 7
            if minimum <= figure_number <= maximum:
                labels[figure_number] = (
                    (word[0] + word[2]) / 2,
                    (word[1] + word[3]) / 2,
                )

        minimum = 1 if page_number == 15 else 11 + (page_number - 16) * 8
        maximum = 10 if page_number == 15 else minimum + 7
        if set(labels) != set(range(minimum, maximum + 1)):
            raise ValueError(f"第二冊第 {page_number} 頁圖號不完整")

        columns = {"left": [], "right": []}
        for figure_number, (center_x, center_y) in labels.items():
            column = "left" if center_x < page.rect.width / 2 else "right"
            columns[column].append((figure_number, center_y))

        for column, items in columns.items():
            items.sort(key=lambda item: item[1])
            x0, x1 = (15, 305) if column == "left" else (305, 600)
            for index, (figure_number, center_y) in enumerate(items):
                y0 = max(0, center_y - 32)
                if index + 1 < len(items):
                    next_center_y = items[index + 1][1]
                    y1 = next_center_y - (24 if page_number == 15 else 38)
                else:
                    y1 = page.rect.height
                rectangle = pymupdf.Rect(x0, y0, x1, y1)
                image_paths[figure_number] = render_figure(
                    document, page_number, figure_number, rectangle, "B"
                )

    if set(image_paths) != set(range(1, 43)):
        raise ValueError("第二冊圖版缺少圖號")
    return image_paths


def extract_answers(reader, expected_count):
    answer_pages = []
    for page in reader.pages:
        text = page.extract_text() or ""
        if re.search(r"答\s*案", text):
            answer_pages.append(normalize_text(text))

    answer_text = " ".join(answer_pages)
    answers = {
        int(number): letter
        for number, letter in re.findall(r"(?<!\d)(\d+)\s+([ABCD])", answer_text)
        if 1 <= int(number) <= expected_count
    }
    expected_numbers = set(range(1, expected_count + 1))
    if set(answers) != expected_numbers:
        missing = sorted(expected_numbers - set(answers))
        raise ValueError(f"答案表題號不完整：{missing}")
    return answers


def extract_booklet(booklet, image_paths):
    reader = PdfReader(ROOT / booklet["pdf"])
    answers = extract_answers(reader, booklet["expected"])
    questions = {}

    for page_number in booklet["question_pages"]:
        page_text = normalize_text(reader.pages[page_number - 1].extract_text())
        for match in QUESTION_PATTERN.finditer(page_text):
            number = int(match.group(1))
            body = match.group(2).strip()
            if number in questions:
                raise ValueError(f"{booklet['id']} 冊第 {number} 題重複")

            parts = re.split(r"答\s*", body, maxsplit=1)
            if len(parts) != 2:
                raise ValueError(f"{booklet['id']} 冊第 {number} 題缺少選項")
            stem, options_text = parts
            option_matches = list(OPTION_PATTERN.finditer(options_text))
            if len(option_matches) != 4:
                raise ValueError(
                    f"{booklet['id']} 冊第 {number} 題選項數為 {len(option_matches)}"
                )

            options = []
            for index, option_match in enumerate(option_matches):
                end = (
                    option_matches[index + 1].start()
                    if index + 1 < len(option_matches)
                    else len(options_text)
                )
                options.append(
                    {
                        "label": option_match.group(1),
                        "text": options_text[option_match.end() : end].strip(),
                    }
                )

            figures = [
                figure_number
                for reference in FIGURE_PATTERN.findall(body)
                if (figure_number := chinese_number(reference)) is not None
            ]
            figures = list(dict.fromkeys(figures))
            for figure_number in figures:
                if figure_number not in image_paths:
                    raise ValueError(
                        f"{booklet['id']} 冊第 {number} 題缺少圖 {figure_number}"
                    )

            questions[number] = {
                "id": f"{booklet['id']}-{number}",
                "number": number,
                "page": page_number,
                "stem": stem.strip(),
                "options": options,
                "answer": answers[number],
                "figures": figures,
                "images": [image_paths[figure] for figure in figures],
            }

    expected_numbers = set(range(1, booklet["expected"] + 1))
    if set(questions) != expected_numbers:
        missing = sorted(expected_numbers - set(questions))
        raise ValueError(f"{booklet['id']} 冊題目不完整：{missing}")

    return [questions[number] for number in sorted(questions)]


def main():
    ASSETS.mkdir(parents=True, exist_ok=True)
    DATA.mkdir(parents=True, exist_ok=True)
    image_paths = {"A": render_booklet_a(), "B": render_booklet_b()}

    result = {
        "title": "澳門駕駛理論測驗",
        "source": "交通事務局《駕駛理論測驗》第二版（2014）",
        "booklets": [],
    }
    total = 0
    for booklet in BOOKLETS:
        questions = extract_booklet(booklet, image_paths.get(booklet["id"], {}))
        result["booklets"].append(
            {
                "id": booklet["id"],
                "title": booklet["title"],
                "count": len(questions),
                "pdf": booklet["pdf"],
                "questions": questions,
            }
        )
        total += len(questions)
        print(f"{booklet['id']} {booklet['title']}: {len(questions)} 題")

    if total != 647:
        raise ValueError(f"題數不符：預期 647，實際 {total}")

    output_path = DATA / "questions.json"
    output_path.write_text(
        json.dumps(result, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    print(f"完成：{total} 題，{sum(map(len, image_paths.values()))} 張圖題素材")
    print(f"資料：{output_path.relative_to(OUTPUT)}")


if __name__ == "__main__":
    main()