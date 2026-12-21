/** three.js layer holding geometry that must hide seats behind it in the pick pass. */
export const OCCLUDER_LAYER = 1;
/** Layers mask for an object on the default layer 0 and the occluder layer. */
export const OCCLUDER_MASK = 1 | (1 << OCCLUDER_LAYER);
