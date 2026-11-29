import { chromium } from '@playwright/test';
// The house and ledger mark is shared by the app and all installation surfaces.
const browser = await chromium.launch();
try {
  for (const [name, size, inset] of [
    ['app-192', 192, 20],
    ['app-512', 512, 20],
    ['maskable-512', 512, 28],
    ['apple-touch-icon', 180, 20],
  ]) {
    const page = await browser.newPage({
      viewport: { width: size, height: size },
      deviceScaleFactor: 1,
    });
    await page.setContent(`
      <style>body{margin:0;background:#123831}svg{display:block;width:100vw;height:100vh}</style>
      <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
        <g transform="translate(${inset} ${inset}) scale(${(100 - 2 * inset) / 100})"
          fill="none" stroke-width="8" stroke-linecap="round" stroke-linejoin="round">
          <path d="M8 42 50 8l42 34M16 36v49a7 7 0 0 0 7 7h54a7 7 0 0 0 7-7V36" stroke="#a6efcf"/>
          <path d="M35 52h30M35 69h19" stroke="#f1faf6"/>
        </g>
      </svg>`);
    await page.screenshot({ path: `public/icons/${name}.png` });
    await page.close();
  }
} finally {
  await browser.close();
}
