import { DIRECTORY, SIGN } from "./layout";
import { PROJECT_SIGNS, SKILL_SIGNS, drawPictogram } from "./pictograms";

// Dark words on white card, and a drawing beside them. There is nothing else on a
// sign: no panel, no rules, two margins, and a good deal of it left empty. What is
// drawn here is only where the ink is; the shader has the card and the light on it.

const WIDTH = 1280;
const EDGE = 104;

function card(ratio: number) {
  const canvas = document.createElement("canvas");
  canvas.width = WIDTH;
  canvas.height = Math.round(WIDTH * ratio);
  const ink = canvas.getContext("2d");
  if (!ink) return null;
  ink.fillStyle = "#fff";
  ink.fillRect(0, 0, WIDTH, canvas.height);
  ink.fillStyle = "#000";
  const type = (size: number, like: Element) => {
    ink.font = `${size}px ${getComputedStyle(like).fontFamily}`;
  };
  // From the edge of the first letter. Returns the baseline of the last line
  const set = (words: string, x: number, base: number, lead: number) => {
    const put = (line: string, y: number) =>
      ink.fillText(line, x + ink.measureText(line).actualBoundingBoxLeft, y);
    let line = "";
    for (const word of words.split(/\s+/)) {
      const longer = line ? `${line} ${word}` : word;
      if (line && ink.measureText(longer).width > WIDTH - EDGE - x) {
        put(line, base);
        base += lead;
        line = word;
      } else line = longer;
    }
    put(line, base);
    return base;
  };
  // How tall the capitals are, in the type last chosen
  const capital = () => ink.measureText("H").actualBoundingBoxAscent;
  return { canvas, ink, type, set, capital };
}

// The face of a lectern: a drawing, the name, and a line about it, both in the
// middle from top to bottom. The words come from the label on the page.
export function write(label: HTMLElement, i: number) {
  const sign = card(SIGN.h / SIGN.w);
  const heading = label.querySelector("h3");
  const summary = label.querySelector("p");
  if (!sign || !heading || !summary) return document.createElement("canvas");
  const column = 424;
  const { canvas, ink } = sign;
  const figure = PROJECT_SIGNS[i];
  const tall = 232;
  if (figure)
    drawPictogram(ink, figure, EDGE, (canvas.height - tall) / 2, tall);
  // From the top of the first capital to under the last line
  const put = (top: number) => {
    sign.type(104, heading);
    const first = top + sign.capital();
    const base = sign.set(heading.textContent ?? "", column, first, 110);
    sign.type(56, summary);
    return sign.set(summary.textContent ?? "", column, base + 98, 70);
  };
  ink.globalAlpha = 0; // only to see how long it gets
  const long = put(0);
  ink.globalAlpha = 1;
  put((canvas.height - long) / 2);
  return sign.canvas;
}

// The directory in the lobby: what goes on in the building, from the list on the
// page. The lower part of the stone is left alone.
export function writeDirectory(list: HTMLElement) {
  const { w, h, edge } = DIRECTORY;
  const sign = card((h - 2 * edge - 0.12) / (2 * (w - edge)));
  if (!sign) return document.createElement("canvas");
  const [margin, column] = [120, 400];
  const title = list.querySelector("h2");
  if (title) {
    sign.type(168, title);
    sign.set(title.textContent ?? "", margin, 262, 0);
  }
  list.querySelectorAll("dl > div").forEach((floor, i) => {
    const [name, made] = [floor.querySelector("dt"), floor.querySelector("dd")];
    if (!name || !made) return;
    const base = 520 + i * 312;
    const figure = SKILL_SIGNS[name.textContent ?? ""];
    sign.type(98, name);
    // A little over the top of the capitals, and as much under the line below
    const tall = 216;
    const middle = base + (92 - sign.capital()) / 2;
    if (figure)
      drawPictogram(sign.ink, figure, margin, middle - tall / 2, tall);
    sign.set(name.textContent ?? "", column, base, 0);
    sign.type(66, made);
    sign.set(made.textContent ?? "", column, base + 92, 80);
  });
  return sign.canvas;
}
