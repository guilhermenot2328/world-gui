/*
  The few live values the HTML page needs from the scene, kept in a module
  with no three.js import so the page script (loader, cards) stays tiny and
  runs before the 3D bundle has downloaded.
*/
export const live = {
  /** Eased station position, 0..LAST (written by the scene every frame). */
  position: 0,
  /** True once the 3D scene is running. */
  running: false,
};
