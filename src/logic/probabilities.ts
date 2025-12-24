import type { YutResult } from '../types/game';

// Probabilities based on user input:
// Do: 18.75% (3/16)
// Gae: 37.5% (6/16)
// Geol: 25% (4/16)
// Yut: 6.25% (1/16)
// Mo: 6.25% (1/16)
// Back-do: 6.25% (1/16)

export const throwYutStick = (): YutResult => {
    const rand = Math.random();

    // Cumulative probabilities
    // Back-do: 0.0625
    // Do: 0.0625 + 0.1875 = 0.25
    // Gae: 0.25 + 0.375 = 0.625
    // Geol: 0.625 + 0.25 = 0.875
    // Yut: 0.875 + 0.0625 = 0.9375
    // Mo: 0.9375 + 0.0625 = 1.0

    if (rand < 0.0625) return 'backdo';
    if (rand < 0.25) return 'do';
    if (rand < 0.625) return 'gae';
    if (rand < 0.875) return 'geol';
    if (rand < 0.9375) return 'yut';
    return 'mo';
};

export const YUT_STEPS: Record<YutResult, number> = {
    'backdo': -1,
    'do': 1,
    'gae': 2,
    'geol': 3,
    'yut': 4,
    'mo': 5,
    'nak': 0
};
