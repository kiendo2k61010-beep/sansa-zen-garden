export const SLOT_COUNT = 24;
export const RECORD_COLORS = ['amber', 'rose', 'jade', 'blue'] as const;
export const RECORD_TEXT_LIMIT = { wish: 40, reflection: 80 } as const;
export type RecordColor = (typeof RECORD_COLORS)[number];
export type RecordKind = 'wish' | 'reflection';
export type RecordForm = 'tile' | 'lantern';
export interface RecordDraft {
  kind: RecordKind;
  slot: number;
  color: RecordColor;
  text: string;
  form?: RecordForm;
}
export interface SharedRecord extends RecordDraft {
  id: string;
  form: RecordForm;
  owned: boolean;
  createdAt: number;
  updatedAt: number;
}
export type RecordEdits = Pick<RecordDraft, 'color' | 'text' | 'form'>;
