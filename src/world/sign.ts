import { SIGN } from "./layout";

const PAPER = "#eef2f3";
const FAINT = "rgb(238 242 243 / 0.62)";
const HAIR = "rgb(238 242 243 / 0.28)";

// Sets the panel of a lectern: the number of the exhibit, its name, a line
// about it, and what it is made of. The words come from the label on the page.
export function write(label: HTMLElement, number: number) {
  const width = 1280;
  const height = Math.round((width * SIGN.h) / SIGN.w);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ink = canvas.getContext("2d");
  if (!ink) return canvas;
  ink.fillStyle = "#1a2024";
  ink.fillRect(0, 0, width, height);

  const heading = label.querySelector("h3");
  const [summary, tech] = Array.from(label.querySelectorAll("p"));
  const carved = heading ? getComputedStyle(heading).fontFamily : "serif";
  const body = summary ? getComputedStyle(summary).fontFamily : "sans-serif";
  const text = (element?: Element | null) => element?.textContent ?? "";

  const edge = 72;
  const column = 300; // where everything but the number begins
  const rule = (y: number, from = column) => {
    ink.fillStyle = HAIR;
    ink.fillRect(from, y, width - edge - from, 2);
  };
  // Returns the baseline of the last line
  const set = (words: string, y: number, size: number, lead: number) => {
    let line = "";
    for (const word of words.split(/\s+/)) {
      const longer = line ? `${line} ${word}` : word;
      if (line && ink.measureText(longer).width > width - edge - column) {
        ink.fillText(line, column, y);
        y += size * lead;
        line = word;
      } else line = longer;
    }
    ink.fillText(line, column, y);
    return y;
  };

  ink.fillStyle = PAPER;
  ink.font = `190px ${carved}`;
  ink.fillText(String(number), edge - 8, 206);

  ink.font = `108px ${carved}`;
  const y = set(text(heading), 150, 108, 1.02);
  ink.font = `500 54px ${body}`;
  ink.fillStyle = PAPER;
  set(text(summary), y + 84, 54, 1.2);

  // What it is and what it is made of, along the foot
  const rows = [
    ["Type", label.dataset.kind ?? ""],
    ["Made with", text(tech)],
  ].filter((row): row is [string, string] => !!row[1]);
  rows.forEach(([name, value], i) => {
    const base = height - edge - (rows.length - 1 - i) * 78;
    rule(base - 56, edge);
    ink.font = `500 48px ${body}`;
    ink.fillStyle = FAINT;
    ink.fillText(name, edge, base);
    ink.fillStyle = PAPER;
    ink.fillText(value, column, base);
  });
  return canvas;
}
