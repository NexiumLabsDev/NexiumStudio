import { create } from 'zustand';
import { defaultSettings, type Settings } from '../../shared/types';
import { invoke } from '../lib/bridge';
import { reportError } from './overlay';

export const useSettings = create<Settings>(() => defaultSettings);

export function updateSettings(changes: Partial<Settings>): void {
  useSettings.setState(changes);
  invoke('settings:update', changes).catch(reportError);
}
