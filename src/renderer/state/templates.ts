/** The project templates on offer, and saving new ones. */
import { create } from 'zustand';
import type { TemplateInfo } from '../../shared/types';
import { invoke } from '../lib/bridge';
import { basename } from '../lib/paths';
import { notify, prompt, reportError } from './overlay';

export const useTemplates = create<{ templates: TemplateInfo[] }>(() => ({ templates: [] }));

export async function loadTemplates(): Promise<void> {
  useTemplates.setState({ templates: await invoke('templates:list') });
}

export async function saveAsTemplate(folder: string): Promise<void> {
  const name = await prompt('Save as template', {
    value: basename(folder),
    placeholder: 'Template name',
    action: 'Next',
  });
  if (!name) return;
  const description = await prompt('Describe the template', {
    placeholder: 'What is it for?',
    action: 'Save template',
  });
  try {
    await invoke('templates:save', folder, name, description ?? '');
  } catch (error) {
    reportError(error);
    return;
  }
  await loadTemplates();
  notify(`Saved "${name}". You will find it under New Project.`, 'success');
}
