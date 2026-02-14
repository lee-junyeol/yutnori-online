import { YutGame } from './game';
import { YutResult } from './types';
import { rollYut } from './yut';

const runTests = () => {
    console.log('Starting Logic Tests...');

    // 1. Probability Test
    console.log('\n1. Testing Yut Probabilities (10000 rolls)...');
    const counts = {
        [YutResult.NAK]: 0,
        [YutResult.DO]: 0,
        [YutResult.GAE]: 0,
        [YutResult.GEOL]: 0,
        [YutResult.YUT]: 0,
        [YutResult.MO]: 0,
        [YutResult.BACK_DO]: 0
    };
    for (let i = 0; i < 10000; i++) {
        counts[rollYut()]++;
    }
    console.log('Results:', counts);
    console.log('Expected approx: Do~1875, Gae~3750, Geol~2500, Yut~625, Mo~625, BackDo~625');

    // 2. Game Flow Test
    console.log('\n2. Testing Game Flow...');
    const game = new YutGame(['Player1', 'Player2']);

    // Helper to reset turn for testing
    const resetTurn = () => {
        game['state'].currentTurnPlayerIndex = 0;
        game['state'].yutResults = [];
    };

    // Test Move: Start -> 1 (Do)
    console.log('Test: Move P1 Piece 0 from Start with Do (1)');
    resetTurn();
    game['state'].yutResults = [YutResult.DO]; // Force result
    game.movePiece(0, 0, 0);
    let p1Piece0 = game.getState().players[0].pieces[0];
    console.log(`Pos: ${p1Piece0.currentNodeId} (Expected: 1)`);
    if (p1Piece0.currentNodeId !== 1) console.error('FAIL');

    // Test Shortcut: Corner 5 -> 21
    console.log('Test: Move to Corner 5, then Shortcut');
    // Move to 5
    p1Piece0.currentNodeId = 5;
    resetTurn();
    game['state'].yutResults = [YutResult.DO]; // Move 1 step from 5
    game.movePiece(0, 0, 0);
    p1Piece0 = game.getState().players[0].pieces[0];
    console.log(`Pos: ${p1Piece0.currentNodeId} (Expected: 21 - Shortcut)`);
    if (p1Piece0.currentNodeId !== 21) console.error('FAIL');

    // Test Center Shortcut: 23 -> 28 (if starting at 23)
    console.log('Test: Move from Center 23 (Shortcut)');
    p1Piece0.currentNodeId = 23;
    resetTurn();
    game['state'].yutResults = [YutResult.DO];
    game.movePiece(0, 0, 0);
    p1Piece0 = game.getState().players[0].pieces[0];
    console.log(`Pos: ${p1Piece0.currentNodeId} (Expected: 28)`);
    if (p1Piece0.currentNodeId !== 28) console.error('FAIL');

    // Test Passing Through Center: 22 -> 23 -> 24
    console.log('Test: Pass through Center (22 -> 23 -> 24) with Gae (2)');
    p1Piece0.currentNodeId = 22;
    resetTurn();
    game['state'].yutResults = [YutResult.GAE];
    game.movePiece(0, 0, 0);
    p1Piece0 = game.getState().players[0].pieces[0];
    console.log(`Pos: ${p1Piece0.currentNodeId} (Expected: 24)`);
    if (p1Piece0.currentNodeId !== 24) console.error('FAIL');

    // Test Back-Do at Start
    console.log('Test: Back-Do at Start -> 20');
    p1Piece0.currentNodeId = 0;
    resetTurn();
    game['state'].yutResults = [YutResult.BACK_DO];
    game.movePiece(0, 0, 0);
    p1Piece0 = game.getState().players[0].pieces[0];
    console.log(`Pos: ${p1Piece0.currentNodeId} (Expected: 20)`);
    if (p1Piece0.currentNodeId !== 20) console.error('FAIL');

    // Test Win: 20 -> Finish with Do
    console.log('Test: 20 -> Finish with Do');
    p1Piece0.currentNodeId = 20;
    resetTurn();
    game['state'].yutResults = [YutResult.DO];
    game.movePiece(0, 0, 0);
    p1Piece0 = game.getState().players[0].pieces[0];
    console.log(`Finished: ${p1Piece0.isFinished} (Expected: true)`);
    if (!p1Piece0.isFinished) console.error('FAIL');

    // Test Catching
    console.log('Test: Catching Opponent');
    // P1 Piece 1 at 10. P2 Piece 0 moves to 10.
    game.getState().players[0].pieces[1].currentNodeId = 10;
    game.getState().players[1].pieces[0].currentNodeId = 9;

    // P2 Turn
    game['state'].currentTurnPlayerIndex = 1;
    game['state'].yutResults = [YutResult.DO];

    game.movePiece(1, 0, 0);

    const p1Piece1 = game.getState().players[0].pieces[1];
    const p2Piece0 = game.getState().players[1].pieces[0];
    console.log(`P2 Pos: ${p2Piece0.currentNodeId} (Expected: 10)`);
    console.log(`P1 Pos: ${p1Piece1.currentNodeId} (Expected: 0 - Caught)`);
    if (p1Piece1.currentNodeId !== 0) console.error('FAIL');

    console.log('Tests Completed.');
};

runTests();
