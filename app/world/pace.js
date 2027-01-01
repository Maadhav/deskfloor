// How often the office is drawn, and how much of a picture is worked out anew. Only sums, so it can be tested without a page.
export const MOVING = 30, TYPING = 4, REST = 45; // pictures a second while something moves, while hands type, and seconds without the mouse before the hands rest

// Nobody is looking closely, or asked for less motion: everybody is put in place at once and holds a pose.
export const still = (s) => s.calm || (s.idle > REST && !s.wall);

// s: { calm, wall, idle, lively, tower, walking, standing, typing }. 0 means one full picture, held until there is news.
export const rate = (s) => {
  if (s.lively) return MOVING;
  if (s.tower) return s.wall ? TYPING : 0;
  if (s.walking) return MOVING;
  if (still(s)) return 0;
  return s.standing || s.typing || s.wall ? TYPING : 0;
};

// turned: the camera moved. since: pictures drawn since everything was last worked out anew.
export const effort = (fps, s, turned, since) => {
  const quick = fps === MOVING && !still(s);
  return {
    small: quick, // fewer pixels while it moves; the next picture that stands still is a full one
    keepShadows: quick && !s.walking && !s.tower, // the sun and the room stand still while you look around
    reuse: fps === TYPING && !turned && since < 12
  };
};
