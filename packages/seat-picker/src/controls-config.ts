// camera-controls ACTION values. Panning (truck) is disabled: rotate and dolly only.
export const MOUSE_BUTTONS = { left: 1, middle: 16, right: 0, wheel: 16 } as const; // ROTATE, DOLLY, NONE, DOLLY
export const TOUCHES = { one: 64, two: 32768, three: 0 } as const; // TOUCH_ROTATE, TOUCH_DOLLY_ROTATE, NONE
