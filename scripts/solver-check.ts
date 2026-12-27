import { applyTurns } from "../src/domain/cube/moves";
import { isSolvedFacelets, solvedFacelets } from "../src/domain/cube/state";
import { generateScramble } from "../src/domain/cube/scramble";
import { solveCube } from "../src/domain/solver/solve";
import type { Order } from "../src/domain/cube/types";

function seededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value += 0x6d2b79f5;
    let t = value;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

async function check(order: Order, count: number): Promise<string[]> {
  const failures: string[] = [];
  const random = seededRandom(order * 7919);
  const times: number[] = [];
  let totalSteps = 0;
  let parityCount = 0;

  for (let i = 0; i < count; i += 1) {
    const scramble = generateScramble(order, random);
    const start = applyTurns(solvedFacelets(order), order, scramble);
    const started = performance.now();
    try {
      const solution = await solveCube({ order, facelets: start });
      times.push(performance.now() - started);
      totalSteps += solution.steps.length;
      if (solution.steps.some((step) => step.phase === "parity")) {
        parityCount += 1;
      }
      const end = applyTurns(
        start,
        order,
        solution.steps.map((step) => step.turn),
      );
      if (!isSolvedFacelets(end, order)) {
        failures.push(`#${i + 1}: solution did not solve the cube`);
      }
    } catch (error) {
      failures.push(
        `#${i + 1}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  times.sort((a, b) => a - b);
  const avg = times.reduce((sum, value) => sum + value, 0) / (times.length || 1);
  const p95 = times[Math.floor(times.length * 0.95)] ?? 0;
  console.log(
    `${order}x${order}: ${count - failures.length}/${count} passed, ` +
      `avg ${avg.toFixed(0)} ms, p95 ${p95.toFixed(0)} ms, ` +
      `avg steps ${(totalSteps / Math.max(1, times.length)).toFixed(1)}, ` +
      `parity ${parityCount}`,
  );
  return failures;
}

const failures = [...(await check(3, 100)), ...(await check(4, 50))];
if (failures.length > 0) {
  console.error(failures.join("\n"));
  process.exitCode = 1;
}
