import { test, expect } from '@playwright/test';

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    test(`home remains stable while images load and scrolling at ${viewport.width}px`, async ({ page }) => {
        await page.setViewportSize(viewport);
        await page.emulateMedia({ reducedMotion: 'reduce' });

        // Hold images back so the test checks the layout before and after decoding.
        let releaseImages!: () => void;
        const imagesReady = new Promise<void>(resolve => { releaseImages = resolve; });
        await page.route(/\/assets\/img\//, async route => {
            await imagesReady;
            await route.continue();
        });
        await page.goto('/', { waitUntil: 'domcontentloaded' });
        const initialLayout = await page.locator('.app-slide').evaluateAll(cards =>
            cards.map(card => ({ top: card.getBoundingClientRect().top + scrollY, height: card.getBoundingClientRect().height }))
        );
        releaseImages();

        for (const card of await page.locator('.app-slide').all()) {
            await card.scrollIntoViewIfNeeded();
            await expect(card).toBeInViewport();
            await expect(card).toHaveCSS('opacity', '1');
            for (const image of await card.locator('img').all()) {
                await expect.poll(() => image.evaluate((element: HTMLImageElement) => element.complete && element.naturalWidth > 0)).toBe(true);
            }
        }

        const loadedLayout = await page.locator('.app-slide').evaluateAll(cards =>
            cards.map(card => ({ top: card.getBoundingClientRect().top + scrollY, height: card.getBoundingClientRect().height }))
        );
        expect(loadedLayout).toHaveLength(11);
        for (let index = 0; index < loadedLayout.length; index++) {
            expect(Math.abs(loadedLayout[index].top - initialLayout[index].top)).toBeLessThan(1);
            expect(Math.abs(loadedLayout[index].height - initialLayout[index].height)).toBeLessThan(1);
        }
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
        await page.getByRole('navigation').getByRole('link', { name: /^apps$/i }).click();
        await expect(page.locator('#apps .section-title')).toBeInViewport();
    });
}
