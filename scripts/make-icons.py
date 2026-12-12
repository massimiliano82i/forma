"""Draw the Forma home-screen icons."""
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parents[1] / "public"


def iso(x: float, y: float, z: float, scale: float, cx: float, cy: float) -> tuple[float, float]:
    sx = (x - y) * 0.866
    sy = (x + y) * 0.5 - z
    return (cx + sx * scale, cy + sy * scale)


def draw(size: int) -> Image.Image:
    image = Image.new("RGBA", (size, size), "#F3F2EE")
    draw = ImageDraw.Draw(image)
    scale = size * 0.22
    cx, cy = size / 2, size * 0.56
    def p(x: float, y: float, z: float) -> tuple[float, float]:
        return iso(x, y, z, scale, cx, cy)
    top = [p(-1, -1, 1), p(1, -1, 1), p(1, 1, 1), p(-1, 1, 1)]
    left = [p(-1, -1, -1), p(-1, -1, 1), p(-1, 1, 1), p(-1, 1, -1)]
    right = [p(-1, 1, -1), p(1, 1, -1), p(1, 1, 1), p(-1, 1, 1)]
    draw.polygon(top, fill="#E4E7F4")
    draw.polygon(left, fill="#1F4FD8")
    draw.polygon(right, fill="#C4622D")
    return image


def main() -> None:
    ROOT.mkdir(parents=True, exist_ok=True)
    draw(192).save(ROOT / "pwa-192.png")
    draw(512).save(ROOT / "pwa-512.png")
    draw(180).save(ROOT / "apple-touch-icon.png")


if __name__ == "__main__":
    main()
