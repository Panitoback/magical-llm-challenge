// Returns both the Page and the Browser (not just the Page) so callers can
// close the browser when they're done — important for repeated runs (API/scheduled),
// otherwise every run leaves an orphaned Chromium process running.

import { Browser, chromium, Page } from "playwright";

export async function createSession(url: string): Promise<{ page: Page; browser: Browser }> {
  const browser = await chromium.launch({
    args: ["--window-size=1366,768"],
    headless: false
  });
  const activePage = await browser.newPage();
  if (!activePage) {
    throw new Error("No page found");
  }

  await activePage.goto(url);

  return { page: activePage, browser };
}