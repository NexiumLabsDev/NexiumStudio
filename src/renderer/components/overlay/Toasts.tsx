import { CircleCheck, CircleX, Info, X } from 'lucide-react';
import { dismiss, useOverlay } from '../../state/overlay';
import { UpdateNotice } from './UpdateNotice';

const icons = { info: Info, error: CircleX, success: CircleCheck };

export function Toasts() {
  const toasts = useOverlay((state) => state.toasts);
  return (
    <div className="toasts" role="status" aria-live="polite">
      <UpdateNotice />
      {toasts.map((toast) => {
        const Icon = icons[toast.kind];
        return (
          <div key={toast.id} className={`toast toast-${toast.kind}`}>
            <Icon size={16} />
            <span>{toast.message}</span>
            <button type="button" aria-label="Dismiss" onClick={() => dismiss(toast.id)}>
              <X size={13} />
            </button>
          </div>
        );
      })}
    </div>
  );
}
