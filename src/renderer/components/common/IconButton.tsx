import type { ButtonHTMLAttributes, ReactNode } from 'react';
import type { CommandId } from '../../../shared/commands';
import { useShortcutLabel } from '../../state/shortcuts';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  label: string;
  /** Adds the command's shortcut to the tooltip. */
  command?: CommandId;
  active?: boolean;
  children: ReactNode;
}

export function IconButton({ label, command, active, className, children, ...rest }: Props) {
  const shortcut = useShortcutLabel();
  const keys = command ? shortcut(command) : '';
  return (
    <button
      type="button"
      className={['icon-button', active && 'is-active', className].filter(Boolean).join(' ')}
      title={keys ? `${label} (${keys})` : label}
      aria-label={label}
      {...rest}
    >
      {children}
    </button>
  );
}
