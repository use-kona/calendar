import type { KeyboardEvent } from 'react';

export function openContextMenuWithKeyboard(key: KeyboardEvent<HTMLElement>) {
  if (key.key !== 'ContextMenu' && !(key.shiftKey && key.key === 'F10')) return false;
  key.preventDefault();
  key.stopPropagation();
  const { left, bottom } = key.currentTarget.getBoundingClientRect();
  key.currentTarget.dispatchEvent(
    new MouseEvent('contextmenu', {
      bubbles: true,
      cancelable: true,
      clientX: left,
      clientY: bottom,
    }),
  );
  return true;
}
