import { createPortal } from 'react-dom';
import type React from 'react';

/** Dialoge direkt in <body> hängen: Seiten liegen in animierten (transformierten) Containern,
 *  darin wäre `position: fixed` nur relativ zur Seite. */
export const Portal: React.FC<{ children: React.ReactNode }> = ({ children }) =>
  typeof document === 'undefined' ? null : createPortal(children, document.body);
