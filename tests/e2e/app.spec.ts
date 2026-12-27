import { expect, test, type Page } from "@playwright/test";

async function waitForSolver(page: Page): Promise<void> {
  await page.waitForFunction(
    () =>
      (
        window as unknown as {
          __CUBE_STORE__: {
            getState: () => { solverReady: boolean };
          };
        }
      ).__CUBE_STORE__.getState().solverReady,
    null,
    { timeout: 20_000 },
  );
}

async function openApp(page: Page): Promise<void> {
  await page.goto("/?e2e=1", { waitUntil: "networkidle" });
  await waitForSolver(page);
}

async function readState(page: Page): Promise<{
  phase: string;
  applied: number;
  total: number;
  facelets: string[];
}> {
  return page.evaluate(() => {
    const store = (
      window as unknown as {
        __CUBE_STORE__: {
          getState: () => {
            phase: string;
            sessions: Record<
              number,
              {
                applied: number;
                facelets: string[];
                solution: { steps: unknown[] } | null;
              }
            >;
          };
        };
      }
    ).__CUBE_STORE__;
    const state = store.getState();
    const order = 3;
    const session = state.sessions[order];
    return {
      phase: state.phase,
      applied: session.applied,
      total: session.solution?.steps.length ?? 0,
      facelets: session.facelets,
    };
  });
}

test.describe("CubeLab main flows", () => {
  test("loads with an interactive solved 3x3 and switches to 4x4", async ({
    page,
  }) => {
    await openApp(page);
    await expect(page.locator("canvas")).toHaveCount(1);
    await expect(page.getByTestId("order-3")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.getByTestId("generate-solution")).toBeDisabled();
    await expect(page.locator(".solved-note")).toContainText("六个面已经同色");

    await page.getByTestId("order-4").click();
    await expect(page.getByTestId("order-4")).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    await expect(page.locator(".status-panel")).toContainText("16/16");
    await expect(page.locator(".status-panel")).toContainText("4×4 当前状态");
  });

  test("rejects an invalid colour count and keeps solving disabled", async ({
    page,
  }) => {
    await openApp(page);
    await page.evaluate(() => {
      const store = (
        window as unknown as {
          __CUBE_STORE__: {
            getState: () => {
              setEditMode: (value: boolean) => void;
              setFacelet: (index: number, color: string) => void;
            };
          };
        }
      ).__CUBE_STORE__;
      const state = store.getState();
      state.setEditMode(true);
      state.setFacelet(0, "red");
    });
    await expect(page.locator(".issue-box")).toContainText("红色有 10 张");
    await expect(page.locator(".issue-box")).toContainText("黄色有 8 张");
    await expect(page.getByTestId("generate-solution")).toBeDisabled();
  });

  test("clicking a sticker paints exactly that sticker", async ({ page }) => {
    await openApp(page);
    await page.getByTestId("edit-toggle").click();
    const canvas = page.locator("canvas");
    const box = await canvas.boundingBox();
    expect(box).not.toBeNull();
    const before = await page.evaluate(() => {
      const store = (
        window as unknown as {
          __CUBE_STORE__: {
            getState: () => {
              sessions: Record<number, { facelets: string[] }>;
            };
          };
        }
      ).__CUBE_STORE__;
      return store.getState().sessions[3].facelets.slice();
    });
    await page.mouse.click(box!.x + box!.width / 2, box!.y + box!.height / 2);
    await expect
      .poll(async () => {
        return page.evaluate(() => {
          const store = (
            window as unknown as {
              __CUBE_STORE__: {
                getState: () => {
                  sessions: Record<number, { facelets: string[] }>;
                };
              };
            }
          ).__CUBE_STORE__;
          return store.getState().sessions[3].facelets;
        });
      })
      .not.toEqual(before);
    const after = await page.evaluate(() => {
      const store = (
        window as unknown as {
          __CUBE_STORE__: {
            getState: () => {
              sessions: Record<number, { facelets: string[] }>;
            };
          };
        }
      ).__CUBE_STORE__;
      return store.getState().sessions[3].facelets;
    });
    expect(after.filter((value, index) => value !== before[index])).toHaveLength(
      1,
    );
  });

  test("scrambles a 3x3 and plays every step forward and back", async ({
    page,
  }) => {
    await openApp(page);
    await page.getByTestId("scramble").click();
    await expect(page.locator(".solve-panel.has-solution")).toBeVisible();
    const badge = page.locator(".step-count-badge");
    const total = Number((await badge.innerText()).split("/")[1].trim());
    expect(total).toBeGreaterThan(0);
    await expect(badge).toHaveText(`0 / ${total}`);

    await page.getByTestId("next-step").click();
    await expect(badge).toHaveText(`1 / ${total}`);
    await expect(page.locator(".step-card")).toContainText("当前步");
    await page.getByTestId("previous-step").click();
    await expect(badge).toHaveText(`0 / ${total}`);

    for (let i = 0; i < total; i += 1) {
      await page.getByTestId("next-step").click();
    }
    await expect(page.getByTestId("solve-complete")).toBeVisible();
    const state = await readState(page);
    expect(state.phase).toBe("completed");
    expect(
      [0, 1, 2, 3, 4, 5].every(
        (face) => new Set(state.facelets.slice(face * 9, face * 9 + 9)).size === 1,
      ),
    ).toBe(true);
  });

  test("scrambles and solves a 4x4 end to end", async ({ page }) => {
    await openApp(page);
    await page.getByTestId("order-4").click();
    await page.getByTestId("scramble").click();
    await expect(page.locator(".solve-panel.has-solution")).toBeVisible({
      timeout: 45_000,
    });
    const badge = page.locator(".step-count-badge");
    const total = Number((await badge.innerText()).split("/")[1].trim());
    expect(total).toBeGreaterThan(0);
    for (let i = 0; i < total; i += 1) {
      await page.getByTestId("next-step").click();
    }
    await expect(page.getByTestId("solve-complete")).toBeVisible();
    const uniform = await page.evaluate(() => {
      const store = (
        window as unknown as {
          __CUBE_STORE__: {
            getState: () => {
              sessions: Record<number, { facelets: string[] }>;
            };
          };
        }
      ).__CUBE_STORE__;
      const facelets = store.getState().sessions[4].facelets;
      return [0, 1, 2, 3, 4, 5].every(
        (face) => new Set(facelets.slice(face * 16, face * 16 + 16)).size === 1,
      );
    });
    expect(uniform).toBe(true);
  });

  test("mobile layout has no horizontal overflow", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await openApp(page);
    const sizes = await page.evaluate(() => ({
      scrollWidth: document.body.scrollWidth,
      clientWidth: document.body.clientWidth,
      canvasHeight: document.querySelector("canvas")?.clientHeight ?? 0,
    }));
    expect(sizes.scrollWidth).toBeLessThanOrEqual(sizes.clientWidth + 1);
    expect(sizes.canvasHeight).toBeGreaterThan(250);
    await expect(page.getByTestId("scramble")).toBeVisible();
  });
});
