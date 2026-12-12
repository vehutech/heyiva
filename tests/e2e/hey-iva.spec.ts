import { expect, test, type Page } from "@playwright/test";

// The main flow with the scripted model (specs/testing.md), plus Iva's voice with a fake recognizer and a stubbed WAV.

const PROFIT_REFUSAL = "You do not have permission to see the Profit and loss report. Ask the owner to give you access.";

/** One second of silent 24 kHz mono 16-bit WAV. */
function silentWav(): Buffer {
  const rate = 24000;
  const wav = Buffer.alloc(44 + rate * 2);
  wav.write("RIFF", 0);
  wav.writeUInt32LE(36 + rate * 2, 4);
  wav.write("WAVEfmt ", 8);
  wav.writeUInt32LE(16, 16);
  wav.writeUInt16LE(1, 20);
  wav.writeUInt16LE(1, 22);
  wav.writeUInt32LE(rate, 24);
  wav.writeUInt32LE(rate * 2, 28);
  wav.writeUInt16LE(2, 32);
  wav.writeUInt16LE(16, 34);
  wav.write("data", 36);
  wav.writeUInt32LE(rate * 2, 40);
  return wav;
}

/** The body /api/speak accepts, checked as strictly as the server's Zod schema: exactly text and signature. */
const OWN_ANSWERS = { status: 400, json: { error: "Iva only reads out her own answers." } };
const speakBodyOk = (body: unknown) =>
  typeof body === "object" && body !== null && JSON.stringify(Object.keys(body).sort()) === '["signature","text"]';

test.beforeEach(async ({ page }) => {
  // Never reach Gemini from a test: by default Iva's voice answers as if no key were set.
  await page.route("**/api/speak", (route) =>
    route.fulfill(
      speakBodyOk(route.request().postDataJSON())
        ? { status: 503, json: { error: "Iva's voice is not connected yet: the server has no GEMINI_API_KEY. Add it and restart." } }
        : OWN_ANSWERS,
    ),
  );
});

async function signIn(page: Page, name: string) {
  await page.goto("/sign-in");
  await page.getByRole("button", { name: new RegExp(name) }).click();
  await page.waitForURL("/");
}

/** Records every distinct value of [data-orb-state], on every animation frame. */
async function recordOrb(page: Page) {
  await page.evaluate(() => {
    const w = window as unknown as { orbSeq: string[] };
    w.orbSeq = [];
    const tick = () => {
      const s = document.querySelector("[data-orb-state]")?.getAttribute("data-orb-state");
      if (s && w.orbSeq.at(-1) !== s) w.orbSeq.push(s);
      requestAnimationFrame(tick);
    };
    tick();
  });
  return () => page.evaluate(() => (window as unknown as { orbSeq: string[] }).orbSeq);
}

test("Adaeze asks, Iva answers exactly, clarifies, and the orb follows", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/sign-in$/);
  await page.getByRole("button", { name: /Adaeze Okafor/ }).click();
  await page.waitForURL("/");
  await expect(page.getByRole("banner")).toContainText("Adaeze Stores");
  await expect(page.getByLabel("Working in")).toHaveValue("all");
  await expect(page.getByLabel("Working in").locator("option:checked")).toHaveText("All branches");

  const orb = await recordOrb(page);
  await page.getByRole("button", { name: "How much did we sell today?" }).click();
  await expect(page.getByTestId("iva-answer")).toContainText("₦1,248,500");
  await expect(page.getByLabel("Reports used")).toContainText("Sales report");
  await expect.poll(orb, { timeout: 5000 }).toEqual(["idle", "thinking", "responding", "done", "idle"]);

  await page.getByLabel("Ask Iva about your business").fill("How much did we make today?");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("iva-answer").nth(1)).toHaveText("Do you mean sales, gross profit, net profit or cash collected?");
});

test("Chiamaka is refused profit in exact words and the orb shows refusing", async ({ page }) => {
  await signIn(page, "Adaeze Okafor");
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.waitForURL("/sign-in");
  await page.getByRole("button", { name: /Chiamaka Eze/ }).click();
  await page.waitForURL("/");
  await expect(page.getByRole("banner")).toContainText("Working in Ikeja");

  const orb = await recordOrb(page);
  await page.getByLabel("Ask Iva about your business").fill("What was our profit this month?");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("iva-answer")).toHaveText(PROFIT_REFUSAL);
  await expect.poll(orb).toContain("refusing");
});

test("Bola sees no branch anywhere and no Working in", async ({ page }) => {
  await signIn(page, "Bola Adeyemi");
  await expect(page.getByRole("banner")).toContainText("Bola Stores");
  await expect(page.locator("select")).toHaveCount(0);
  await page.getByRole("button", { name: "How much did we sell today?" }).click();
  await expect(page.getByTestId("iva-answer")).toContainText("₦315,000");
  expect(await page.evaluate(() => document.body.innerText)).not.toMatch(/branch/i);
});

test("voice first: speak a question, hear the answer, turn the voice off", async ({ page }) => {
  const spoken: string[] = [];
  await page.route("**/api/speak", async (route) => {
    const body = route.request().postDataJSON() as { text: string };
    if (!speakBodyOk(body)) return route.fulfill(OWN_ANSWERS);
    spoken.push(body.text);
    await route.fulfill({ status: 200, contentType: "audio/wav", body: silentWav() });
  });
  await page.addInitScript(() => {
    class FakeRecognition {
      onresult: ((e: { results: unknown[] }) => void) | null = null;
      onend: (() => void) | null = null;
      start() {
        const result = (t: string, isFinal: boolean) => Object.assign([{ transcript: t }], { isFinal });
        setTimeout(() => this.onresult?.({ results: [result("How much did we", false)] }), 100);
        setTimeout(() => this.onresult?.({ results: [result("How much did we sell today", true)] }), 250);
        setTimeout(() => this.onend?.(), 300);
      }
      stop() {
        setTimeout(() => this.onend?.(), 10);
      }
    }
    // Chromium has an unprefixed SpeechRecognition too; replace both.
    Object.assign(window, { SpeechRecognition: FakeRecognition, webkitSpeechRecognition: FakeRecognition });
  });
  await signIn(page, "Adaeze Okafor");
  const orb = await recordOrb(page);

  await page.getByRole("button", { name: "Speak to Iva" }).click();
  await expect(page.getByTestId("iva-answer")).toContainText("₦1,248,500");
  await expect.poll(() => spoken).toEqual(["Net sales for All branches (Ikeja and Lekki), 2026-12-12: 1,248,500 naira."]);
  await expect.poll(orb, { timeout: 6000 }).toEqual(["idle", "listening", "idle", "thinking", "responding", "done", "idle"]);

  await page.getByRole("button", { name: "Iva speaks her answers" }).click();
  await page.getByLabel("Ask Iva about your business").fill("Who owes us money?");
  await page.keyboard.press("Enter");
  await expect(page.getByTestId("iva-answer").nth(1)).toContainText("4 customers owe ₦1,181,150.");
  await page.reload();
  await expect(page.getByRole("button", { name: "Iva's voice is off" })).toBeVisible();
  expect(spoken).toHaveLength(1);
});

test("Iva's voice failing leaves the answer on screen with a calm line", async ({ page }) => {
  await signIn(page, "Tunde Bakare");
  await page.getByRole("button", { name: "How much did we sell today?" }).click();
  await expect(page.getByTestId("iva-answer")).toContainText("Net sales for Lekki, 2026-12-12: ₦436,500.");
  await expect(page.getByText("Iva's voice is not connected yet: the server has no GEMINI_API_KEY. Add it and restart.")).toBeVisible();
});

test("milestone 2: a stock-in draft is recorded only when Adaeze presses Confirm", async ({ page }) => {
  await signIn(page, "Adaeze Okafor");
  await page.getByLabel("Working in").selectOption("Ikeja");
  // One question at a time: the chat bar waits for the answer to finish, as a person would.
  const ask = async (q: string) => {
    await expect(page.locator("[data-orb-state]")).toHaveAttribute("data-orb-state", "idle");
    await page.getByLabel("Ask Iva about your business").fill(q);
    await page.keyboard.press("Enter");
  };
  await ask("How many cartons of milk do we have?");
  await expect(page.getByTestId("iva-answer").nth(0)).toContainText("11");

  await ask("Add 20 cartons of milk to Ikeja stock");
  const card = page.getByTestId("draft-card");
  await expect(card).toContainText("Stock in: Ikeja");
  await expect(card).toContainText("₦378,000");
  await expect(card).toContainText("Coastal Distributors");
  await card.getByRole("button", { name: "Confirm" }).click();
  await expect(card.getByRole("status")).toHaveText("Recorded");
  await expect(card.getByRole("button", { name: "Confirm" })).toHaveCount(0);

  await ask("How many cartons of milk do we have?");
  await expect(page.getByTestId("iva-answer").nth(2)).toContainText("31");
});
