import type { BoardNode } from './types';

// Node IDs:
// 0: Start
// 1-20: Main Cycle (1..20)
// 21-25: Diagonal 1 (5 -> 15)
// 26-29: Diagonal 2 (10 -> 20)
// Center is 23.

export const BOARD_NODES: Record<number, BoardNode> = {
    0: { id: 0, type: 'start', next: 1 },

    // Right Side
    1: { id: 1, type: 'normal', next: 2 },
    2: { id: 2, type: 'normal', next: 3 },
    3: { id: 3, type: 'normal', next: 4 },
    4: { id: 4, type: 'normal', next: 5 },

    // Top Right Corner
    5: { id: 5, type: 'corner', next: 6, shortcut: 21 },

    // Top Side
    6: { id: 6, type: 'normal', next: 7 },
    7: { id: 7, type: 'normal', next: 8 },
    8: { id: 8, type: 'normal', next: 9 },
    9: { id: 9, type: 'normal', next: 10 },

    // Top Left Corner
    10: { id: 10, type: 'corner', next: 11, shortcut: 26 },

    // Left Side
    11: { id: 11, type: 'normal', next: 12 },
    12: { id: 12, type: 'normal', next: 13 },
    13: { id: 13, type: 'normal', next: 14 },
    14: { id: 14, type: 'normal', next: 15 },

    // Bottom Left Corner
    15: { id: 15, type: 'corner', next: 16 },

    // Bottom Side
    16: { id: 16, type: 'normal', next: 17 },
    17: { id: 17, type: 'normal', next: 18 },
    18: { id: 18, type: 'normal', next: 19 },
    19: { id: 19, type: 'normal', next: 20 },

    // End
    20: { id: 20, type: 'end', next: 20 },

    // Diagonal 1 (From 5 to 15)
    21: { id: 21, type: 'normal', next: 22 },
    22: { id: 22, type: 'normal', next: 23 }, // 23 is Center

    // Center
    23: { id: 23, type: 'center', next: 24, shortcut: 28 },
    // Note: 23's next depends on entry. 
    // Default next is 24 (Path A). 
    // Shortcut (if starting turn on 23) is 28 (Path B towards Home).

    24: { id: 24, type: 'normal', next: 25 },
    25: { id: 25, type: 'normal', next: 15 }, // Re-joins at 15

    // Diagonal 2 (From 10 to 20)
    26: { id: 26, type: 'normal', next: 27 },
    27: { id: 27, type: 'normal', next: 23 }, // To Center

    28: { id: 28, type: 'normal', next: 29 },
    29: { id: 29, type: 'normal', next: 20 }, // Re-joins at 20
};

export const getNextNode = (currentId: number, previousId: number): number => {
    const node = BOARD_NODES[currentId];

    // Special handling for Center (23)
    if (currentId === 23) {
        // If we came from 27 (Diagonal 2), we go to 28.
        if (previousId === 27) return 28;
        // If we came from 22 (Diagonal 1), we go to 24.
        if (previousId === 22) return 24;

        // If previousId is not 22 or 27 (e.g. we started turn here),
        // we should use the shortcut logic which is handled outside this function usually.
        // But if this function is called for "passing through", we default to 24?
        // Actually, if we are passing through 23, we must have come from 22 or 27.
        // If we started at 23, we use the shortcut property (28).
        return 24;
    }

    return node.next;
};

// Helper to get previous node (for Back-Do)
// This is complex because of multiple entries.
// We might need to track history or just define reverse map.
// For Back-Do, if at 23, where do we go?
// If we came from 22, back to 22.
// If we came from 27, back to 27.
// If we started at 23... Back-Do usually goes back along the path that leads to Home?
// Or reverse of the "Shortcut"?
// Rule: Back-Do reverses the direction.
// If at Start (0), go to 20.
// If at 23, and we are "on" the shortcut path (Start->...->10->26->27->23), back is 27.
// If we are "on" the other path (Start->...->5->21->22->23), back is 22.
// Since we don't track "which path we are on" in the Piece state explicitly (only current node),
// we might need to infer or store "previousNode" in Piece state?
// The `Piece` interface has `currentNodeId`. Maybe add `previousNodeId`?
// ... (previous content)

export const BOARD_GRAPH: Record<number, number[]> = {
    // Define graph connections if needed for BFS/DFS, or just rely on next/shortcut
    // For now, simple next connections
    0: [1],
    1: [2], 2: [3], 3: [4], 4: [5],
    5: [6, 21], // Split point
    6: [7], 7: [8], 8: [9], 9: [10],
    10: [11, 26], // Split point
    11: [12], 12: [13], 13: [14], 14: [15],
    15: [16],
    16: [17], 17: [18], 18: [19], 19: [20],
    20: [0], // End loops to start? Or just end.
    21: [22], 22: [23],
    23: [24, 28], // Center split
    24: [25], 25: [15],
    26: [27], 27: [23],
    28: [29], 29: [20]
};

export const SHORTCUTS: Record<number, number> = {
    5: 21,
    10: 26,
    23: 28
};
