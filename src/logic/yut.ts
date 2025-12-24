import { YutResult } from './types';

export const rollYut = (): YutResult => {
    const rand = Math.random() * 100;

    // Probabilities:
    // Do (1 flat): 18.75%
    // Back-Do (1 flat with mark): 6.25% (Total Do-like is 25%)
    // Gae (2 flat): 37.5%
    // Geol (3 flat): 25%
    // Yut (4 flat): 6.25%
    // Mo (4 round): 6.25%

    // Cumulative:
    // Back-Do: 0 - 6.25
    // Do: 6.25 - 25.00 (18.75)
    // Gae: 25.00 - 62.50 (37.5)
    // Geol: 62.50 - 87.50 (25)
    // Yut: 87.50 - 93.75 (6.25)
    // Mo: 93.75 - 100.00 (6.25)

    if (rand < 6.25) return YutResult.BACK_DO;
    if (rand < 25.00) return YutResult.DO;
    if (rand < 62.50) return YutResult.GAE;
    if (rand < 87.50) return YutResult.GEOL;
    if (rand < 93.75) return YutResult.YUT;
    return YutResult.MO;
};
