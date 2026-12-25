import { useEffect, useRef, useState } from 'react';
import { useOverlay, type DialogRequest } from '../../state/overlay';

export function Dialog() {
  const request = useOverlay((state) => state.dialog);
  return request ? <DialogBox key={request.title} request={request} /> : null;
}

function DialogBox({ request }: { request: DialogRequest }) {
  const [value, setValue] = useState(request.input?.value ?? '');
  const box = useRef<HTMLFormElement>(null);
  const primary = request.buttons.find((button) => button.kind) ?? request.buttons.at(-1)!;
  const finish = (button: string) => request.resolve({ button, input: value });

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    const input = box.current?.querySelector('input');
    if (input) input.select();
    else box.current?.querySelector<HTMLButtonElement>('.button-primary, .button-danger')?.focus();
    return () => previous?.focus();
  }, []);

  return (
    <div className="scrim">
      <form
        ref={box}
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-label={request.title}
        onSubmit={(event) => {
          event.preventDefault();
          finish(primary.value);
        }}
        onKeyDown={(event) => {
          if (event.key === 'Escape') request.resolve(null);
        }}
      >
        <h2>{request.title}</h2>
        {request.message && <p>{request.message}</p>}
        {request.input && (
          <input
            className="field"
            value={value}
            placeholder={request.input.placeholder}
            spellCheck={false}
            onChange={(event) => setValue(event.target.value)}
          />
        )}
        <div className="dialog-buttons">
          {request.buttons.map((button) => (
            <button
              key={button.value}
              type="button"
              className={`button ${button.kind ? `button-${button.kind}` : ''}`}
              onClick={() => finish(button.value)}
            >
              {button.label}
            </button>
          ))}
        </div>
      </form>
    </div>
  );
}
