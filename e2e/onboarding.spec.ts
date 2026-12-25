/**
 * The onboarding a new person goes through, end to end on the web app (D-143). Each test is a
 * bug the QA pass found (D-142), so it can't come back unnoticed.
 */
import { expect, test, type Page } from "@playwright/test";
import { fakeSupabase, OPEN_PASS, type FakeOptions } from "./fake-supabase";

const PASS_LINK = "/app/?pass=338xfjvaqb";

async function start(page: Page, url: string, opts: FakeOptions = {}) {
  const fake = await fakeSupabase(page, opts);
  await page.goto(url);
  await page.getByText("I'm 18 or Older", { exact: true }).click();
  return fake;
}

async function createAccount(page: Page, password = "correct-horse-9") {
  await page.getByText("Continue with Email", { exact: true }).click();
  await page.getByText("New to MGP?").click();
  await page.getByPlaceholder("Email").fill("new@example.com");
  await page.getByPlaceholder("Password").fill(password);
  await page.getByRole("button", { name: "Create Account", exact: true }).last().click();
}

async function skipCard(page: Page) {
  await page.getByText("Not Now", { exact: true }).click();
}

async function saveCard(page: Page) {
  await page.getByLabel("Your name").fill("Sam Carter");
  await page.getByLabel("Ace").click();
  await page.getByText("Save", { exact: true }).click();
}

test("Create Account from a pass link lands on Send 5 Passes", async ({ page }) => {
  await start(page, PASS_LINK);
  await expect(page.getByText("Jerry Invited You", { exact: false })).toBeVisible();
  await createAccount(page);
  await expect(page).toHaveURL(/\/app\/passes\?from=door/);
  await expect(page.getByText("Send 5 and you're in")).toBeVisible();
});

test("Create Account with no pass link lands on Send 5 Passes", async ({ page }) => {
  await start(page, "/app/");
  await createAccount(page);
  await expect(page).toHaveURL(/\/app\/passes\?from=door/);
});

test("a turned-down password keeps the email and retries only the password", async ({ page }) => {
  const fake = await start(page, PASS_LINK, { updates: [null, { status: 422, code: "weak_password", message: "Password is known to be weak" }] });
  await createAccount(page, "password1");
  await expect(page.getByText("Pick a password with at least 8 characters", { exact: false })).toBeVisible();
  await page.getByPlaceholder("Password").fill("correct-horse-9");
  await page.getByRole("button", { name: "Create Account", exact: true }).last().click();
  await expect(page).toHaveURL(/\/app\/passes\?from=door/);
  const puts = fake.calls.filter((c) => c.startsWith("auth PUT /user"));
  expect(puts).toEqual(["auth PUT /user email", "auth PUT /user password", "auth PUT /user password"]);
});

test("a dead pass doesn't say who invited you", async ({ page }) => {
  await start(page, PASS_LINK, { pass: { ...OPEN_PASS, status: "used", seats_left: 0 } });
  await expect(page.getByText("Claim Your Spot", { exact: false }).first()).toBeVisible();
  await expect(page.getByText("Jerry Invited You", { exact: false })).toHaveCount(0);
});

test("saving the card after tapping Send sends the pass on the first Save", async ({ page }) => {
  const fake = await start(page, PASS_LINK);
  await createAccount(page);
  await skipCard(page);
  await page.getByText("Send Pass 1", { exact: true }).click();
  await saveCard(page);
  await expect(page.getByText("Sent", { exact: true })).toHaveCount(1);
  await expect(page.getByLabel("Your name")).toBeHidden();
  expect(fake.calls.filter((c) => c === "rpc create_pass")).toHaveLength(1);
});

test("a send that doesn't count says so instead of showing Sent", async ({ page }) => {
  const fake = await start(page, PASS_LINK, { marks: ["fail", "fail"] });
  await createAccount(page);
  await saveCard(page);
  await page.getByText("Send Pass 1", { exact: true }).click();
  await expect(page.getByText("it didn't count yet", { exact: false })).toBeVisible();
  await expect(page.getByText("Sent", { exact: true })).toHaveCount(0);
  expect(fake.calls.filter((c) => c === "rpc mark_pass_sent")).toHaveLength(2);
});

test("sending 5 lets you in, then the tour walks all 5 tabs", async ({ page }) => {
  await start(page, PASS_LINK);
  await createAccount(page);
  await saveCard(page);
  for (let i = 1; i <= 5; i++) {
    await page.getByText(`Send Pass ${i}`, { exact: true }).click();
    if (i < 5) await expect(page.getByText("Sent", { exact: true })).toHaveCount(i);
  }
  await expect(page).toHaveURL(/\/app\/youre-in/);
  await page.getByText("Show Me Around", { exact: true }).click();
  for (let step = 1; step <= 5; step++) {
    await expect(page.getByText(`${step} of 5`, { exact: false })).toBeVisible();
    await page.getByText(step === 5 ? "Done" : "Next", { exact: true }).click();
  }
  await expect(page.getByText("of 5", { exact: false })).toHaveCount(0);
  await expect(page).toHaveURL(/\/app\/?$/);
});

test("a member signing in from a friend's link skips You're In", async ({ page }) => {
  await start(page, PASS_LINK, { member: true });
  await page.getByText("Continue with Email", { exact: true }).click();
  await page.getByPlaceholder("Email").fill("pat@example.com");
  await page.getByPlaceholder("Password").fill("correct-horse-9");
  await page.getByRole("button", { name: "Sign In", exact: true }).last().click();
  await expect(page).not.toHaveURL(/sign-in/);
  await page.waitForTimeout(3000);
  await expect(page).not.toHaveURL(/youre-in/);
});

// Sign-in is required (owner, Dec 25, D-144): nothing lets someone into the app without an account
test.describe("no way in without signing in", () => {
  // Checked once the app has stopped waiting for the server (6 seconds), before it ever answers
  const door = async (page: Page) => {
    await page.waitForTimeout(9000);
    expect(page.url()).toMatch(/\/app\/waitlist/);
    await expect(page.getByText("Sign in to claim your spot")).toBeVisible({ timeout: 1000 });
  };

  test("a slow server sends a guest to the door, not into the app", async ({ page }) => {
    await start(page, PASS_LINK, { access: 30_000 });
    await door(page);
  });

  test("a server error sends a guest to the door, not into the app", async ({ page }) => {
    await start(page, PASS_LINK, { access: "fail" });
    await door(page);
  });

  test("a phone that was let in before still asks a signed-out person to sign in", async ({ page }) => {
    await page.addInitScript(() => localStorage.setItem("mgp-admitted-v1", "yes"));
    await start(page, PASS_LINK, { access: 30_000 });
    await door(page);
  });
});
