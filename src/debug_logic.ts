import { YutGame } from './logic/game';

try {
    console.log('Attempting to instantiate YutGame...');
    const game = new YutGame(['P1', 'P2']);
    console.log('YutGame instantiated successfully.');
    console.log('State:', game.getState());
} catch (e) {
    console.error('Failed to instantiate YutGame:', e);
}
