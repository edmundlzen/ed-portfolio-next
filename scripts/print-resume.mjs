// Prints scripts/resume.html to the PDF the site links to. Needs Google Chrome;
// set CHROME if it lives somewhere else.
import { execFileSync } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const chrome =
  process.env.CHROME ??
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";

execFileSync(chrome, [
  "--headless=new",
  `--user-data-dir=${mkdtempSync(path.join(tmpdir(), "resume-"))}`,
  "--no-pdf-header-footer",
  "--virtual-time-budget=8000", // long enough for the font to arrive
  `--print-to-pdf=${path.join(
    here,
    "../public/resume/Edmund_Resume_Simple.pdf"
  )}`,
  pathToFileURL(path.join(here, "resume.html")).href,
]);
