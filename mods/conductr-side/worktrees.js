// @ts-check
// Whether worktree spaces are moved under their main checkout's, and whether a
// worktree's row names its repo. Every space stays where the person drags it
// unless "Worktrees under their checkout" is on in Settings > Look, which
// moves worktree spaces under their main checkout's, as Herdr does. A layout
// from before that switch says the same with
// `"props": { "nestWorktrees": true }` on the spaces block, which still reads.

/**
 * @param {unknown} props the block's props() from the layout
 * @param {boolean} [option] the layout's own switch (options-model.js nestWorktrees)
 * @returns {boolean} true when either says so
 */
export function nestsWorktrees(props, option = false) {
  if (option === true) return true;
  if (!props || typeof props !== "object") return false;
  return /** @type {{ nestWorktrees?: unknown }} */ (props).nestWorktrees === true;
}

/**
 * Whether a space's row names its repo after the space's name. A nested
 * worktree sits under its checkout, which names it; a worktree left where it
 * was dragged carries its repo's icon in its tile, so its branch is enough.
 * @param {boolean} linked the space is in a worktree, not a main checkout
 * @param {boolean} nested drawn under its main checkout
 * @param {boolean} layoutNests the layout nests worktrees (nestsWorktrees)
 * @returns {boolean}
 */
export function namesRepo(linked, nested, layoutNests) {
  return !nested && !(linked && !layoutNests);
}
