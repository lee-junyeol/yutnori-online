import { BOARD_GRAPH, SHORTCUTS } from './board';

export const calculateMove = (
    currentPos: number,
    steps: number
): { position: number; isFinished: boolean } => {
    // 1. Handle Back-do
    console.log('calculateMove called with:', { currentPos, steps });
    if (steps === -1) {
        // Rule: If at Start (0), Back-do is invalid (Nak) or handled before calling this?
        // User said: "If no pieces on board, Back-do is Nak." -> Handled in store.
        // Here we assume valid piece is selected.

        // Rule: If at Node 1 (Do), Back-do -> 20 (Cham-meoki)?
        // "If a piece is at the first 'Do' position, Back-do sends it to the finish line (Cham-meoki)."
        // "From there, if they get Do or more, they finish."
        // So 1 -> 20.
        if (currentPos === 1) return { position: 20, isFinished: false };

        // Rule: "If at Cham-meoki (20) and Back-do -> 19?" Yes.
        // Rule: "If at 21 (Mo-Do) and Back-do -> 5 (Mo)?" Yes.
        // We need a reverse graph or just check connections.
        // Since graph is directed, we might need manual reverse mapping for complex spots.
        // Simple reverse:
        // 21 -> 5
        // 26 -> 10
        // 24 -> 23
        // 28 -> 23
        // 22 -> 21
        // 27 -> 26
        // 25 -> 24
        // 29 -> 28
        // 15 -> 14 (or 25?) -> If came from 25, back to 25?
        // "If moving backward, retrace steps."
        // But we don't store history.
        // Standard rule: Back-do follows the path BACKWARDS.
        // If at 15, did we come from 14 or 25?
        // Usually, Back-do at intersection (15) goes to 14 (Main path) unless specified.
        // Actually, Namu Wiki says: "If at 15 (Jji-Mo), Back-do goes to 14 (Jji-Yut)."
        // "If at 23 (Bang), Back-do goes to where it came from?"
        // "If entered from 22, back to 22. If from 27, back to 27."
        // "If passing through, go straight back."
        // Without history, we have to pick a default.
        // Default: 15 -> 14. 23 -> 22 (Diagonal 1 is more common?).
        // Let's implement simple reverse for now.

        const reverseMap: Record<number, number> = {
            21: 5, 22: 21, 23: 22, 24: 23, 25: 24, // Diagonal 1
            26: 10, 27: 26, 28: 23, 29: 28, // Diagonal 2
            // Main circle
            20: 19, 19: 18, 18: 17, 17: 16, 16: 15, 15: 14, 14: 13, 13: 12, 12: 11,
            11: 10, 10: 9, 9: 8, 8: 7, 7: 6, 6: 5, 5: 4, 4: 3, 3: 2, 2: 1, 1: 0 // 1->0 is Start
        };

        // Special handling for 23 (Bang) if we want to support Diagonal 2 reverse?
        // Without history, we can't know. Let's assume Diagonal 1 (22) for now.

        const prev = reverseMap[currentPos];
        return { position: prev ?? currentPos, isFinished: false };
    }

    // 2. Forward Movement
    let pos = currentPos;
    let remaining = steps;

    // Check Shortcut at START of turn
    if (SHORTCUTS[pos]) {
        // If we are at a shortcut node (5, 10, 23), we take the shortcut immediately.
        // "Only if starting turn at intersection."
        // So we consume 1 step to enter the shortcut?
        // No, the path *is* the shortcut.
        // 5 -> 21 is 1 step.
        // 5 -> 6 is 1 step.
        // If starting at 5, next node is 21.
        // If passing through 5 (e.g. 4 -> 5 -> ?), next is 6.
        // This function is called with `currentPos` being the start of the turn.
        // So we use the shortcut connection first.

        // Exception: 23 (Bang) -> 28 (Home) or 24?
        // As decided: 23 -> 28.

        const shortcutNext = SHORTCUTS[pos];
        pos = shortcutNext;
        remaining--;
    } else {
        // Normal first step
        const nexts = BOARD_GRAPH[pos];
        if (!nexts) return { position: 99, isFinished: true };
        pos = nexts[0];
        remaining--;
    }

    if (pos === 99) return { position: 99, isFinished: true };

    // Continue remaining steps
    while (remaining > 0) {
        const nexts = BOARD_GRAPH[pos];
        if (!nexts || nexts.length === 0) {
            return { position: 99, isFinished: true };
        }

        // If passing through an intersection (e.g. 5), we DO NOT take shortcut.
        // We take the "main" path (index 0).
        // BOARD_GRAPH[5] = [6] (Main). Shortcut is in SHORTCUTS.
        // BOARD_GRAPH[23] = [24, 28]. 
        // Wait, 23 is tricky.
        // If passing through 23 (e.g. 22 -> 23 -> ?), we go STRAIGHT.
        // 22 -> 23. Next is 24.
        // 27 -> 23. Next is 28.
        // We need to know where we came from to go straight?
        // Or we can say:
        // Diagonal 1: 21, 22, 23, 24, 25.
        // Diagonal 2: 26, 27, 23, 28, 29.
        // If we are at 23, and we just arrived from 22, next is 24.
        // If we are at 23, and we just arrived from 27, next is 28.
        // But `calculateMove` doesn't know previous step in the loop.
        // We can infer from current `pos` before update?
        // Loop:
        // current = 22. next = 23.
        // current = 23. next = ?
        // We need to track "current path direction".

        // Let's refine BOARD_GRAPH to be simpler or track path.
        // Actually, we can check:
        // If pos is 23.
        // If we came from 22, go 24.
        // If we came from 27, go 28.
        // We can store `prevPos` in the loop.

        // But wait, what if we started at 22?
        // 22 -> 23 -> 24.
        // What if we started at 27?
        // 27 -> 23 -> 28.
        // What if we started at 5?
        // 5 -> 21 -> 22 -> 23 -> 24.

        // So we need `prevPos` variable.

        // Initial prevPos is `currentPos` (from function arg) before the first step?
        // No, `currentPos` is where we started.
        // If we started at 5, first step was 21. prev=5.
        // If we started at 4, first step was 5. prev=4.

        // Let's track `prev` in the loop.

        // Re-structure loop:
        // We already did 1 step (shortcut or normal).
        // `pos` is now the node AFTER the first step.
        // `remaining` is steps left.
        // We need `prev` which was the node before `pos`.

        // Let's restart logic to be cleaner.

        // ... (Restarting logic inside function)

        // We need to know `prev` to decide 23's exit.
        // But we don't have `prev` for the very first step if we just use `currentPos`.
        // Actually, for the first step, we use SHORTCUTS if applicable.
        // For subsequent steps, we use BOARD_GRAPH.

        // If we are at 23, and we are "passing through":
        // If we came from 22, we go 24.
        // If we came from 27, we go 28.
        // If we came from... 5? No.
        // What if we started at 23? We handled that (Shortcut -> 28).

        // So the only ambiguity is passing through 23.
        // And to pass through 23, you must have come from 22 or 27.
        // So we can check `prev`.

        // Let's implement.

        // ...
    }

    return { position: pos, isFinished: false };
};
