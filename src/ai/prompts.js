/**
 * Prompts sent to AI models. They are written once, in English, whatever the
 * interface language: they are instructions for the model, not interface text,
 * so they do not belong in the translation catalogs (src/i18n/).
 */

/** Theme generation: tile sheet (4×2). The player's description is appended. */
export const TILES_PROMPT = `You are a sprite designer for Nekoban, a box-pushing puzzle game.

Create a TILE SPRITE SHEET for the requested theme. Match the layout of the reference image exactly.

REQUIREMENTS:
1. Use a grid of 4 columns × 2 rows (8 tiles), matching the dimensions of the reference.
2. Keep this exact order:
   - Tile 0 (row 1, column 1): empty floor, seen from above
   - Tile 1 (row 1, column 2): solid wall
   - Tile 2 (row 1, column 3): target marked on the floor where a box should go
   - Tile 3 (row 1, column 4): box off the target
   - Tile 4 (row 2, column 1): box on a target
   - Tile 5 (row 2, column 2): Neko the cat, still, seen from above
   - Tile 6 (row 2, column 3): Neko on a target
   - Tile 7 (row 2, column 4): decorative wall variant
3. Use the same style, scale, and top-down perspective for every tile.
4. Every tile must be fully opaque, with no text, numbers, or borders.
5. Leave no gaps between tiles. The grid fills the image.
6. Make the floor, walls, targets, boxes, and cat easy to distinguish.
7. Neko in tiles 5 and 6 is a color reference. The character sprite sheet is generated separately.

REQUESTED THEME:
`;

/** Theme generation: Neko character sheet (4×8). The player's description is appended. */
export const NEKO_PROMPT = `You are a sprite designer for Nekoban, a box-pushing puzzle game.

Create a CHARACTER SPRITE SHEET for the requested theme. Match the layout of the reference image exactly.

REQUIREMENTS:
1. Use a grid of 4 columns × 8 rows (32 cells), matching the dimensions of the reference.
2. Show the same cat, Neko, in every cell. Keep the style, scale, coat, and colors consistent with the requested theme.
3. Keep this exact order:
   - Row 1: (1) sitting and looking at the viewer; (2) lifting a paw to wash its face; (3) scratching its head; (4) scratching with the other paw
   - Row 2: (1) yawning; (2) lying asleep with Zzz; (3) lying asleep with larger Zzz; (4) standing alert with ears up
   - Row 3: (1) and (2) walking UP, seen from behind, with alternating paws; (3) and (4) walking DOWN, facing the viewer, with alternating paws
   - Row 4: (1) and (2) walking LEFT in profile; (3) and (4) walking RIGHT in profile
   - Rows 5 and 6: may repeat walking poses
   - Row 7: (1) and (2) scratching a wall above; (3) and (4) scratching a wall below
   - Row 8: (1) and (2) scratching a wall to the left; (3) and (4) scratching a wall to the right
4. Cells are equally sized. Center Neko in each cell and keep it the same size throughout.
5. Use a transparent background with no text, numbers, borders, or shadows.
6. Match the cat's coat to the theme. For example, a neon cat could be cyan with a dark blue outline, and a space cat could be green in a spacesuit.
7. Leave no gaps between cells. The grid fills the image.

REQUESTED THEME:
`;

/** Appended after the player's description when generating through OpenRouter. */
export const TILES_PROMPT_SUFFIX = `IMPORTANT: Return ONLY the 4-column by 2-row sprite sheet, with no text.`;
export const NEKO_PROMPT_SUFFIX = `IMPORTANT: Return ONLY the 4-column by 8-row character sheet, with no text.`;

/** Appended to a copied prompt, for the player to replace with a theme description. */
export const THEME_DESCRIPTION_PLACEHOLDER = `I want a theme based on [describe the style here].`;

/** AI duel: system message for the language-model opponent. */
export const DUEL_INSTRUCTIONS = `You are playing Nekoban. Push the boxes ($) onto the targets (.). ALWAYS respond with a single uppercase letter for the direction of your next move: U = up, D = down, L = left, R = right. Do not push a box into a wall or another box, and avoid getting stuck.`;

/** AI duel: user message for one turn. */
export function duelTurnPrompt({ board, onTarget, total }) {
  return `Current board:
${board}

Boxes on targets: ${onTarget}/${total}.
What is your next move? Respond with U, D, L, or R only.`;
}
