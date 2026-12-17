// Redesign preview (Option B, Dec 16 2026): neutral "Case Plan" titles and headings parse like the older ones.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { canonicalHeading, isCivilPlanAnswer, isPlanAnswer, structureAnswer } from "../src/answerSections.ts";

const PLAN = `Case Plan: DUI
Quick answer
• Ask about a lawyer or public defender at the first court date.

What the other side may try to show
• Likely charge: DUI.

Possible defenses to raise
• Challenge the stop if there was no lawful reason.

Rights that may apply
• Right to a lawyer.

Where to get help
• Public defender office.`;

test("new Case Plan titles are recognized, and older titles still are", () => {
  for (const t of ["Case Plan: DUI", "Civil Case Plan: Deposit", "Plan del caso: DUI", "Plan del caso civil: Depósito", "Your Defense Plan: DUI", "Su plan civil: Desalojo"]) {
    assert.equal(isPlanAnswer(t + "\nQuick answer\nx"), true, t);
  }
  assert.equal(isCivilPlanAnswer("Civil Case Plan: Deposit\nx"), true);
  assert.equal(isCivilPlanAnswer("Plan del caso civil: Depósito\nx"), true);
  assert.equal(isCivilPlanAnswer("Case Plan: DUI\nx"), false);
});

test("neutral plan headings become sections with the right kinds", () => {
  const a = structureAnswer(PLAN);
  assert.match(a.quick, /lawyer or public defender/);
  const titles = a.sections.map((s) => s.title.toLowerCase());
  assert.ok(titles.includes("what the other side may try to show"), titles.join("|"));
  assert.ok(titles.includes("possible defenses to raise"), titles.join("|"));
  assert.equal(a.sections.find((s) => s.title.toLowerCase() === "what the other side may try to show")?.kind, "case");
  assert.equal(a.sections.find((s) => s.title.toLowerCase() === "possible defenses to raise")?.kind, "fight");
  assert.ok(!/your defense plan|against you/i.test(a.sections.map((s) => s.title).join(" ")));
});

test("Spanish neutral headings map to the English sections", () => {
  assert.equal(canonicalHeading("Lo que la otra parte podría intentar demostrar"), "what the other side may try to show");
  assert.equal(canonicalHeading("Posibles defensas que plantear"), "possible defenses to raise");
  const a = structureAnswer("Plan del caso: DUI\nRespuesta rápida\n• Pida un abogado.\n\nLo que la otra parte podría intentar demostrar\n• Cargo.\n\nPosibles defensas que plantear\n• Cuestione la parada.");
  assert.equal(a.sections.find((s) => /otra parte/.test(s.title))?.kind, "case");
  assert.equal(a.sections.find((s) => /defensas/.test(s.title))?.kind, "fight");
});

test("visible web labels no longer say \"Build my defense\" or \"Your Defense Plan\"", () => {
  for (const f of ["src/ApprovedScreens.tsx", "src/PaperReaderScreen.tsx", "src/i18n.ts", "src/planPdf.ts", "src/CourtroomPrepScreen.tsx"]) {
    const src = readFileSync(new URL("../" + f, import.meta.url), "utf8");
    assert.ok(!/Your Defense Plan|>\s*Build my defense/.test(src), f);
  }
});
