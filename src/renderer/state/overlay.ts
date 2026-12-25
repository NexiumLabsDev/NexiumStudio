/** Dialogs, menus, the palette and notifications. */
import type { ReactNode } from 'react';
import { create } from 'zustand';

export interface DialogButton {
  label: string;
  value: string;
  kind?: 'primary' | 'danger';
}

export interface DialogRequest {
  title: string;
  message?: ReactNode;
  input?: { value: string; placeholder?: string };
  buttons: DialogButton[];
  resolve: (result: { button: string; input: string } | null) => void;
}

export interface PickItem {
  id: string;
  label: string;
  detail?: string;
  hint?: string;
  icon?: ReactNode;
}

export type PaletteRequest =
  | { mode: 'commands' }
  | { mode: 'files' }
  | { mode: 'pick'; placeholder: string; items: PickItem[]; resolve: (id: string | null) => void };

export interface MenuEntry {
  label: string;
  keys?: string;
  danger?: boolean;
  disabled?: boolean;
  checked?: boolean;
  run: () => void;
}

export interface ContextMenuRequest {
  x: number;
  y: number;
  entries: (MenuEntry | '-')[];
}

export interface Toast {
  id: number;
  kind: 'info' | 'error' | 'success';
  message: string;
}

interface OverlayState {
  dialog: DialogRequest | null;
  palette: PaletteRequest | null;
  menu: ContextMenuRequest | null;
  toasts: Toast[];
}

export const useOverlay = create<OverlayState>(() => ({
  dialog: null,
  palette: null,
  menu: null,
  toasts: [],
}));

function showDialog(
  request: Omit<DialogRequest, 'resolve'>,
): Promise<{ button: string; input: string } | null> {
  useOverlay.getState().dialog?.resolve(null);
  return new Promise((resolve) => {
    useOverlay.setState({
      dialog: {
        ...request,
        resolve: (result) => {
          useOverlay.setState({ dialog: null });
          resolve(result);
        },
      },
    });
  });
}

export async function ask(
  title: string,
  message: ReactNode,
  buttons: DialogButton[],
): Promise<string | null> {
  return (await showDialog({ title, message, buttons }))?.button ?? null;
}

export async function confirm(
  title: string,
  message: ReactNode,
  action: string,
  kind: DialogButton['kind'] = 'primary',
): Promise<boolean> {
  const choice = await ask(title, message, [
    { label: 'Cancel', value: 'cancel' },
    { label: action, value: 'ok', kind },
  ]);
  return choice === 'ok';
}

export async function prompt(
  title: string,
  options: { value?: string; placeholder?: string; action?: string } = {},
): Promise<string | null> {
  const result = await showDialog({
    title,
    input: { value: options.value ?? '', placeholder: options.placeholder },
    buttons: [
      { label: 'Cancel', value: 'cancel' },
      { label: options.action ?? 'OK', value: 'ok', kind: 'primary' },
    ],
  });
  return result?.button === 'ok' ? result.input.trim() || null : null;
}

export function pick(placeholder: string, items: PickItem[]): Promise<string | null> {
  closePalette();
  return new Promise((resolve) => {
    useOverlay.setState({ palette: { mode: 'pick', placeholder, items, resolve } });
  });
}

export function openPalette(mode: 'commands' | 'files'): void {
  closePalette();
  useOverlay.setState({ palette: { mode } });
}

export function closePalette(): void {
  const { palette } = useOverlay.getState();
  if (!palette) return;
  useOverlay.setState({ palette: null });
  if (palette.mode === 'pick') palette.resolve(null);
}

export function showContextMenu(
  event: { clientX: number; clientY: number; preventDefault(): void; stopPropagation(): void },
  entries: ContextMenuRequest['entries'],
): void {
  event.preventDefault();
  event.stopPropagation();
  useOverlay.setState({ menu: { x: event.clientX, y: event.clientY, entries } });
}

let toastId = 0;

export function notify(message: string, kind: Toast['kind'] = 'info'): void {
  const id = ++toastId;
  useOverlay.setState((state) => ({
    toasts: [...state.toasts.slice(-3), { id, kind, message }],
  }));
  setTimeout(() => dismiss(id), kind === 'error' ? 9000 : 4000);
}

export function dismiss(id: number): void {
  useOverlay.setState((state) => ({ toasts: state.toasts.filter((toast) => toast.id !== id) }));
}

export function reportError(error: unknown): void {
  notify(error instanceof Error ? error.message : String(error), 'error');
}
