import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { BOARD_NODES } from '../src/logic/board';
import { YutGame } from '../src/logic/game';
import { YutResult, type GameState } from '../src/logic/types';
import { rollYut } from '../src/logic/yut';

type Severity = 'critical' | 'high' | 'medium' | 'low';

interface Finding {
  id: string;
  severity: Severity;
  title: string;
  summary: string;
  expected: string;
  actual: string;
  repro: string[];
  evidence?: Record<string, unknown>;
}

interface CheckResult {
  name: string;
  notes: string[];
  findings: Finding[];
}

interface AgentConfig {
  seed: number;
  fuzzGames: number;
  maxActionsPerGame: number;
  probabilityRolls: number;
  reportDir: string;
}

interface AgentReport {
  generatedAt: string;
  config: AgentConfig;
  checks: Array<{ name: string; passed: boolean; notes: string[] }>;
  findings: Finding[];
  summary: {
    totalChecks: number;
    passedChecks: number;
    failedChecks: number;
    totalFindings: number;
    bySeverity: Record<Severity, number>;
  };
}

const DEFAULT_CONFIG: AgentConfig = {
  seed: 20260216,
  fuzzGames: 200,
  maxActionsPerGame: 500,
  probabilityRolls: 10000,
  reportDir: 'logs',
};

const EXPECTED_PROBABILITIES: Record<string, number> = {
  '-1': 0.0625,
  '1': 0.1875,
  '2': 0.375,
  '3': 0.25,
  '4': 0.0625,
  '5': 0.0625,
};

const PLAYABLE_RESULTS: number[] = [
  YutResult.BACK_DO,
  YutResult.DO,
  YutResult.GAE,
  YutResult.GEOL,
  YutResult.YUT,
  YutResult.MO,
];

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const projectRoot = path.resolve(__dirname, '..');

const createMulberry32 = (seed: number): (() => number) => {
  let value = seed >>> 0;
  return () => {
    value = (value + 0x6d2b79f5) >>> 0;
    let t = Math.imul(value ^ (value >>> 15), 1 | value);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const withSeededMathRandom = <T>(seed: number, fn: () => T): T => {
  const originalRandom = Math.random;
  const rng = createMulberry32(seed);
  Math.random = rng;
  try {
    return fn();
  } finally {
    Math.random = originalRandom;
  }
};

const withMutedConsoleLog = <T>(fn: () => T): T => {
  const originalLog = console.log;
  console.log = () => undefined;
  try {
    return fn();
  } finally {
    console.log = originalLog;
  }
};

const pick = <T>(list: T[], rng: () => number): T => {
  const index = Math.floor(rng() * list.length);
  return list[index];
};

const shuffle = <T>(list: T[], rng: () => number): T[] => {
  const copy = [...list];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
};

const deepClone = <T>(value: T): T => JSON.parse(JSON.stringify(value)) as T;

const parseArgs = (argv: string[]): AgentConfig => {
  const config: AgentConfig = { ...DEFAULT_CONFIG };

  argv.forEach((arg) => {
    if (arg === '--quick') {
      config.fuzzGames = 40;
      config.maxActionsPerGame = 200;
      config.probabilityRolls = 2500;
      return;
    }

    const [key, rawValue] = arg.split('=');
    if (!rawValue) return;

    if (key === '--seed') {
      config.seed = Number(rawValue);
      return;
    }
    if (key === '--fuzz-games') {
      config.fuzzGames = Number(rawValue);
      return;
    }
    if (key === '--max-actions') {
      config.maxActionsPerGame = Number(rawValue);
      return;
    }
    if (key === '--probability-rolls') {
      config.probabilityRolls = Number(rawValue);
      return;
    }
    if (key === '--report-dir') {
      config.reportDir = rawValue;
    }
  });

  return config;
};

const runCheck = (name: string, fn: () => Omit<CheckResult, 'name'>): CheckResult => {
  try {
    const result = fn();
    return {
      name,
      notes: result.notes,
      findings: result.findings,
    };
  } catch (error) {
    return {
      name,
      notes: ['Check crashed before completion.'],
      findings: [
        {
          id: `crash-${name.toLowerCase().replace(/\s+/g, '-')}`,
          severity: 'critical',
          title: `${name} crashed`,
          summary: 'The test-agent check crashed unexpectedly.',
          expected: 'Check should run to completion.',
          actual: error instanceof Error ? `${error.name}: ${error.message}` : String(error),
          repro: ['node --import tsx scripts/test-agent.ts --quick'],
        },
      ],
    };
  }
};

const parseLegacyBackDoExpectation = (): number | null => {
  const legacyTestPath = path.join(projectRoot, 'src/logic/test.ts');
  if (!fs.existsSync(legacyTestPath)) {
    return null;
  }
  const text = fs.readFileSync(legacyTestPath, 'utf-8');
  const match = text.match(/Back-Do at Start ->\s*(\d+)/i);
  if (!match) {
    return null;
  }
  return Number(match[1]);
};

const checkProbabilityDistribution = (config: AgentConfig): Omit<CheckResult, 'name'> => {
  const counts: Record<string, number> = {
    '-1': 0,
    '1': 0,
    '2': 0,
    '3': 0,
    '4': 0,
    '5': 0,
  };

  withSeededMathRandom(config.seed, () => {
    for (let i = 0; i < config.probabilityRolls; i += 1) {
      const result = String(rollYut());
      if (counts[result] !== undefined) {
        counts[result] += 1;
      }
    }
  });

  const tolerance = 0.03;
  const findings: Finding[] = [];
  Object.entries(EXPECTED_PROBABILITIES).forEach(([result, expected]) => {
    const actual = counts[result] / config.probabilityRolls;
    const delta = Math.abs(actual - expected);
    if (delta > tolerance) {
      findings.push({
        id: `probability-${result}`,
        severity: 'medium',
        title: `Probability drift for result ${result}`,
        summary: 'Observed throw distribution is outside tolerance.',
        expected: `Within ±${(tolerance * 100).toFixed(1)}% of ${(expected * 100).toFixed(2)}%.`,
        actual: `${(actual * 100).toFixed(2)}%`,
        repro: [
          `node --import tsx scripts/test-agent.ts --seed=${config.seed} --probability-rolls=${config.probabilityRolls}`,
        ],
        evidence: { counts, rolls: config.probabilityRolls },
      });
    }
  });

  return {
    notes: [`Sampled ${config.probabilityRolls} throws with seed ${config.seed}.`],
    findings,
  };
};

const checkLegacyBackDoRule = (): Omit<CheckResult, 'name'> => {
  const expectedStartPosition = parseLegacyBackDoExpectation();
  if (expectedStartPosition === null) {
    return {
      notes: ['Legacy Back-Do expectation was not found in src/logic/test.ts.'],
      findings: [],
    };
  }

  const game = new YutGame(['A', 'B']);
  const { moved, actualStartPosition } = withMutedConsoleLog(() => {
    game.applyThrowResult(YutResult.BACK_DO);
    const didMove = game.movePiece(0, 0, 0);
    return {
      moved: didMove,
      actualStartPosition: game.getState().players[0].pieces[0].currentNodeId,
    };
  });

  const findings: Finding[] = [];
  if (!moved) {
    findings.push({
      id: 'legacy-backdo-move-failed',
      severity: 'high',
      title: 'Back-Do move did not execute',
      summary: 'Legacy scenario could not move a piece after Back-Do throw.',
      expected: 'movePiece should return true for the legacy scenario.',
      actual: 'movePiece returned false.',
      repro: ['node --import tsx src/logic/test.ts'],
    });
  } else if (actualStartPosition !== expectedStartPosition) {
    findings.push({
      id: 'legacy-backdo-rule-drift',
      severity: 'medium',
      title: 'Back-Do rule drift from legacy test',
      summary: 'Runtime behavior differs from the legacy test expectation.',
      expected: `Back-Do at start should land on ${expectedStartPosition}.`,
      actual: `Back-Do at start landed on ${actualStartPosition}.`,
      repro: [
        'node --import tsx src/logic/test.ts',
        'node --import tsx scripts/test-agent.ts --quick',
      ],
      evidence: {
        legacyExpectation: expectedStartPosition,
        actualStartPosition,
      },
    });
  }

  return {
    notes: [`Compared runtime behavior with src/logic/test.ts expectation (${expectedStartPosition}).`],
    findings,
  };
};

const checkTurnGuard = (): Omit<CheckResult, 'name'> => {
  const game = new YutGame(['A', 'B']);
  withMutedConsoleLog(() => {
    game.applyThrowResult(YutResult.DO);
  });
  const before = deepClone(game.getState());
  const success = game.movePiece(1, 0, 0);
  const after = game.getState();

  const findings: Finding[] = [];
  if (success) {
    findings.push({
      id: 'turn-guard-bypass',
      severity: 'critical',
      title: 'Turn guard bypassed',
      summary: 'Non-current player was able to move a piece.',
      expected: 'movePiece should return false for non-current player.',
      actual: 'movePiece returned true for non-current player.',
      repro: ['node --import tsx scripts/test-agent.ts --quick'],
    });
  }

  if (JSON.stringify(before) !== JSON.stringify(after)) {
    findings.push({
      id: 'turn-guard-state-mutated',
      severity: 'high',
      title: 'State mutated on invalid turn',
      summary: 'State changed even though an invalid turn move was attempted.',
      expected: 'State should remain unchanged.',
      actual: 'State changed after invalid move attempt.',
      repro: ['node --import tsx scripts/test-agent.ts --quick'],
      evidence: { before, after },
    });
  }

  return {
    notes: ['Verified that movePiece rejects moves from non-current players.'],
    findings,
  };
};

const checkGetValidMovesCoverage = (): Omit<CheckResult, 'name'> => {
  const game = new YutGame(['A', 'B']);
  withMutedConsoleLog(() => {
    game.applyThrowResult(YutResult.DO);
  });
  const moves = game.getValidMoves(0, 0);

  const findings: Finding[] = [];
  if (moves.length === 0) {
    findings.push({
      id: 'get-valid-moves-empty',
      severity: 'high',
      title: 'getValidMoves is effectively unimplemented',
      summary: 'A basic movable state still returns an empty move list.',
      expected: 'At least one valid move index for player 0 piece 0 after Do.',
      actual: 'Returned []',
      repro: ['node --import tsx scripts/test-agent.ts --quick'],
    });
  }

  return {
    notes: ['Queried getValidMoves after one Do result was applied.'],
    findings,
  };
};

const validateState = (state: GameState): string[] => {
  const errors: string[] = [];

  if (
    state.currentTurnPlayerIndex < 0 ||
    state.currentTurnPlayerIndex >= state.players.length
  ) {
    errors.push(`Invalid currentTurnPlayerIndex: ${state.currentTurnPlayerIndex}`);
  }

  if (!Number.isInteger(state.throwsRemaining) || state.throwsRemaining < 0) {
    errors.push(`Invalid throwsRemaining: ${state.throwsRemaining}`);
  }

  state.yutResults.forEach((result, index) => {
    if (!PLAYABLE_RESULTS.includes(result)) {
      errors.push(`Invalid yut result at ${index}: ${result}`);
    }
  });

  state.players.forEach((player, playerIndex) => {
    player.pieces.forEach((piece, pieceIndex) => {
      if (piece.ownerIndex !== playerIndex) {
        errors.push(
          `Invalid ownerIndex at player ${playerIndex} piece ${pieceIndex}: ${piece.ownerIndex}`,
        );
      }
      if (!(piece.currentNodeId in BOARD_NODES)) {
        errors.push(
          `Invalid node at player ${playerIndex} piece ${pieceIndex}: ${piece.currentNodeId}`,
        );
      }
      if (piece.isFinished && piece.currentNodeId !== 20) {
        errors.push(
          `Finished piece has non-end node at player ${playerIndex} piece ${pieceIndex}: ${piece.currentNodeId}`,
        );
      }
    });
  });

  if (state.isGameOver) {
    if (state.winnerIndex === null) {
      errors.push('Game over without winnerIndex.');
    } else {
      const winner = state.players[state.winnerIndex];
      if (!winner) {
        errors.push(`winnerIndex out of bounds: ${state.winnerIndex}`);
      } else if (!winner.pieces.every((piece) => piece.isFinished)) {
        errors.push('Winner does not have all pieces finished.');
      }
    }
  }

  return errors;
};

const checkFuzzInvariants = (config: AgentConfig): Omit<CheckResult, 'name'> => {
  const findings: Finding[] = [];
  const rng = createMulberry32(config.seed ^ 0xa5a5a5a5);

  withMutedConsoleLog(() => {
    for (let gameIndex = 0; gameIndex < config.fuzzGames; gameIndex += 1) {
      const game = new YutGame(['P1', 'P2']);

      for (let actionIndex = 0; actionIndex < config.maxActionsPerGame; actionIndex += 1) {
        const beforeState = deepClone(game.getState());
        const preErrors = validateState(beforeState);
        if (preErrors.length > 0) {
          findings.push({
            id: `fuzz-pre-state-${gameIndex}-${actionIndex}`,
            severity: 'high',
            title: 'Invalid pre-action state in fuzzing',
            summary: 'State validation failed before executing an action.',
            expected: 'State invariants should hold before each action.',
            actual: preErrors.join('; '),
            repro: [
              `node --import tsx scripts/test-agent.ts --seed=${config.seed} --fuzz-games=${config.fuzzGames} --max-actions=${config.maxActionsPerGame}`,
            ],
            evidence: {
              gameIndex,
              actionIndex,
              state: beforeState,
            },
          });
          break;
        }

        if (beforeState.isGameOver) {
          break;
        }

        if (beforeState.yutResults.length > 0) {
          const turnIndex = beforeState.currentTurnPlayerIndex;
          const resultIndex = Math.floor(rng() * beforeState.yutResults.length);
          const pieceOrder = shuffle([0, 1, 2, 3], rng);

          let moved = false;
          for (const pieceIndex of pieceOrder) {
            if (game.movePiece(turnIndex, pieceIndex, resultIndex)) {
              moved = true;
              break;
            }
          }

          if (!moved) {
            findings.push({
              id: `fuzz-stuck-turn-${gameIndex}-${actionIndex}`,
              severity: 'medium',
              title: 'No legal move for available yut result',
              summary: 'A turn had yut results but no movable piece.',
              expected: 'At least one movable piece when yutResults is non-empty.',
              actual: 'All movePiece calls returned false.',
              repro: [
                `node --import tsx scripts/test-agent.ts --seed=${config.seed} --fuzz-games=${config.fuzzGames} --max-actions=${config.maxActionsPerGame}`,
              ],
              evidence: {
                gameIndex,
                actionIndex,
                state: beforeState,
              },
            });
            break;
          }
        } else if (beforeState.throwsRemaining > 0) {
          game.applyThrowResult(pick(PLAYABLE_RESULTS, rng));
        } else {
          findings.push({
            id: `fuzz-deadlock-${gameIndex}-${actionIndex}`,
            severity: 'high',
            title: 'Turn deadlock detected',
            summary: 'No throws and no yut results available in an active game.',
            expected: 'Turn should auto-advance when no actions remain.',
            actual: 'Encountered a deadlocked active state.',
            repro: [
              `node --import tsx scripts/test-agent.ts --seed=${config.seed} --fuzz-games=${config.fuzzGames} --max-actions=${config.maxActionsPerGame}`,
            ],
            evidence: {
              gameIndex,
              actionIndex,
              state: beforeState,
            },
          });
          break;
        }

        const afterState = deepClone(game.getState());
        const postErrors = validateState(afterState);
        if (postErrors.length > 0) {
          findings.push({
            id: `fuzz-post-state-${gameIndex}-${actionIndex}`,
            severity: 'high',
            title: 'Invalid post-action state in fuzzing',
            summary: 'State validation failed after executing an action.',
            expected: 'State invariants should hold after each action.',
            actual: postErrors.join('; '),
            repro: [
              `node --import tsx scripts/test-agent.ts --seed=${config.seed} --fuzz-games=${config.fuzzGames} --max-actions=${config.maxActionsPerGame}`,
            ],
            evidence: {
              gameIndex,
              actionIndex,
              state: afterState,
            },
          });
          break;
        }
      }
    }
  });

  return {
    notes: [
      `Fuzzed ${config.fuzzGames} games with up to ${config.maxActionsPerGame} actions per game.`,
    ],
    findings,
  };
};

const buildSummary = (checks: CheckResult[]) => {
  const findings = checks.flatMap((check) => check.findings);
  const bySeverity: Record<Severity, number> = {
    critical: 0,
    high: 0,
    medium: 0,
    low: 0,
  };
  findings.forEach((finding) => {
    bySeverity[finding.severity] += 1;
  });

  const passedChecks = checks.filter((check) => check.findings.length === 0).length;
  return {
    totalChecks: checks.length,
    passedChecks,
    failedChecks: checks.length - passedChecks,
    totalFindings: findings.length,
    bySeverity,
  };
};

const reportFileName = () => {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  const datePart = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const timePart = `${pad(now.getHours())}${pad(now.getMinutes())}${pad(now.getSeconds())}`;
  return `test-agent-${datePart}-${timePart}.json`;
};

const printFindings = (findings: Finding[]) => {
  if (findings.length === 0) {
    console.log('[test-agent] No findings.');
    return;
  }
  findings.forEach((finding, index) => {
    console.log(
      `[test-agent] ${index + 1}. [${finding.severity.toUpperCase()}] ${finding.title}`,
    );
    console.log(`  expected: ${finding.expected}`);
    console.log(`  actual:   ${finding.actual}`);
  });
};

const main = () => {
  const config = parseArgs(process.argv.slice(2));
  const checks: CheckResult[] = [
    runCheck('Probability Distribution', () => checkProbabilityDistribution(config)),
    runCheck('Legacy Back-Do Rule Compatibility', checkLegacyBackDoRule),
    runCheck('Turn Guard', checkTurnGuard),
    runCheck('getValidMoves Coverage', checkGetValidMovesCoverage),
    runCheck('State Invariant Fuzzing', () => checkFuzzInvariants(config)),
  ];

  const summary = buildSummary(checks);
  const findings = checks.flatMap((check) => check.findings);

  const report: AgentReport = {
    generatedAt: new Date().toISOString(),
    config,
    checks: checks.map((check) => ({
      name: check.name,
      passed: check.findings.length === 0,
      notes: check.notes,
    })),
    findings,
    summary,
  };

  const reportDir = path.resolve(projectRoot, config.reportDir);
  fs.mkdirSync(reportDir, { recursive: true });
  const reportPath = path.join(reportDir, reportFileName());
  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2), 'utf-8');

  console.log(
    `[test-agent] Checks: ${summary.totalChecks}, passed: ${summary.passedChecks}, failed: ${summary.failedChecks}`,
  );
  console.log(
    `[test-agent] Findings: ${summary.totalFindings} (critical=${summary.bySeverity.critical}, high=${summary.bySeverity.high}, medium=${summary.bySeverity.medium}, low=${summary.bySeverity.low})`,
  );
  printFindings(findings);
  console.log(`[test-agent] Report written to ${reportPath}`);

  if (summary.totalFindings > 0) {
    process.exitCode = 1;
  }
};

main();
