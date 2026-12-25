import type { PointerEvent as ReactPointerEvent } from 'react';

interface Props {
  direction: 'horizontal' | 'vertical';
  /** Current size of the pane being resized. */
  size: number;
  min: number;
  max: () => number;
  /** 1 when dragging right or down grows the pane, -1 when it shrinks it. */
  sign: 1 | -1;
  onResize: (size: number) => void;
}

export function Resizer({ direction, size, min, max, sign, onResize }: Props) {
  const start = (event: ReactPointerEvent<HTMLDivElement>) => {
    const handle = event.currentTarget;
    const axis = direction === 'horizontal' ? 'clientX' : 'clientY';
    const origin = event[axis];
    handle.setPointerCapture(event.pointerId);
    document.body.classList.add(`resizing-${direction}`);

    const move = (next: PointerEvent) => {
      const value = size + (next[axis] - origin) * sign;
      onResize(Math.round(Math.min(max(), Math.max(min, value))));
    };
    const stop = () => {
      document.body.classList.remove(`resizing-${direction}`);
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('lostpointercapture', stop);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('lostpointercapture', stop);
  };

  return <div className={`resizer resizer-${direction}`} onPointerDown={start} />;
}
