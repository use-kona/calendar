import { createContext } from 'react';

export interface RecurrencePreview {
  action: 'edit' | 'delete';
  editSourceId?: string;
  eventIds: ReadonlySet<string>;
}

export const RecurrencePreviewContext = createContext<RecurrencePreview | undefined>(undefined);
