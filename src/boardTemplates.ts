export type TemplateSettings = {
  accents: string[];
  enabledStages: string[];
  scene?: string;
  boardTheme: string | null;
  timerTone: string;
  timerSound: boolean;
  defaultEmoji: string;
  budget: number;
  anonymous: boolean;
};

export type CustomTemplate = {
  id: string;
  label: string;
  columns: string[];
  settings?: TemplateSettings;
};

const key = 'retrospace.templates';

export function loadTemplates(): CustomTemplate[] {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

export function storeTemplates(templates: CustomTemplate[]) {
  localStorage.setItem(key, JSON.stringify(templates));
}
