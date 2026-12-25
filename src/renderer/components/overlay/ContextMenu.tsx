import { Check } from 'lucide-react';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { formatKeys } from '../../lib/keys';
import { useOverlay, type ContextMenuRequest } from '../../state/overlay';

export function MenuList({
  entries,
  onClose,
}: {
  entries: ContextMenuRequest['entries'];
  onClose: () => void;
}) {
  return (
    <>
      {entries.map((entry, index) =>
        entry === '-' ? (
          <div className="menu-separator" key={index} />
        ) : (
          <button
            type="button"
            role="menuitem"
            key={entry.label}
            className={entry.danger ? 'menu-item is-danger' : 'menu-item'}
            disabled={entry.disabled}
            // Keeps focus where it was, so edit commands reach the right widget.
            onMouseDown={(event) => event.preventDefault()}
            onClick={() => {
              onClose();
              entry.run();
            }}
          >
            <span className="menu-check">{entry.checked && <Check size={13} />}</span>
            <span className="menu-label">{entry.label}</span>
            {entry.keys && <span className="menu-keys">{formatKeys(entry.keys)}</span>}
          </button>
        ),
      )}
    </>
  );
}

export function ContextMenu() {
  const menu = useOverlay((state) => state.menu);
  const ref = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState({ x: 0, y: 0 });
  const close = () => useOverlay.setState({ menu: null });

  useLayoutEffect(() => {
    if (!menu || !ref.current) return;
    const { offsetWidth: width, offsetHeight: height } = ref.current;
    setPosition({
      x: Math.min(menu.x, window.innerWidth - width - 8),
      y: Math.max(8, Math.min(menu.y, window.innerHeight - height - 8)),
    });
  }, [menu]);

  useEffect(() => {
    if (!menu) return;
    const dismiss = (event: Event) => {
      if (event instanceof KeyboardEvent && event.key !== 'Escape') return;
      if (event.type === 'pointerdown' && ref.current?.contains(event.target as Node)) return;
      close();
    };
    window.addEventListener('pointerdown', dismiss, true);
    window.addEventListener('keydown', dismiss, true);
    window.addEventListener('blur', dismiss);
    return () => {
      window.removeEventListener('pointerdown', dismiss, true);
      window.removeEventListener('keydown', dismiss, true);
      window.removeEventListener('blur', dismiss);
    };
  }, [menu]);

  if (!menu) return null;
  return (
    <div ref={ref} className="menu" role="menu" style={{ left: position.x, top: position.y }}>
      <MenuList entries={menu.entries} onClose={close} />
    </div>
  );
}
