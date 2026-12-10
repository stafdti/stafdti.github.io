# Duo Block Cascade

Duo Block Cascade is a local two-player split-screen falling-block battle game built with plain HTML, CSS, and JavaScript.

## Open the game

Open [`index.html`](index.html) in a modern browser, or launch it through the repository dashboard.

## How to play

- Player One plays on the left board with **WASD**.
- Player Two plays on the right board with the **arrow keys**.
- Complete lines to clear them from your own board.
- Every cleared line sends one garbage line to the bottom of the opponent's board.
- Each garbage line contains exactly one randomly positioned empty block.
- A player loses when their board is blocked and a new piece cannot spawn.
- The remaining player wins the battle.

## Controls

### Player One

| Action | Key |
| --- | --- |
| Move left/right | `A` / `D` |
| Soft drop | `S` |
| Rotate | `W` |
| Hard drop | `Space` |
| Hold piece | `Q` |

### Player Two

| Action | Key |
| --- | --- |
| Move left/right | `Left Arrow` / `Right Arrow` |
| Soft drop | `Down Arrow` |
| Rotate | `Up Arrow` |
| Hard drop | `Enter` |
| Hold piece | `.` |

### Shared

| Action | Key or button |
| --- | --- |
| Pause/resume | `P` or the pause button |
| Reset battle | `RESET` |
| Start a battle | `START BATTLE` |

## Project files

- `index.html` — game layout, player boards, controls, and overlay.
- `style.css` — responsive split-screen arcade styling.
- `app.js` — two-player game engine, rendering, keyboard input, scoring, line attacks, and game state.

The game has no external runtime dependencies and can run as a static web page.
