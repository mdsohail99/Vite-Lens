/**
 * vite-lens inspector runtime entry.
 *
 * This file is bundled into an IIFE (with React included).
 * It mounts the ViteLens inspector into the host page.
 */

import React from 'react';
import { createRoot } from 'react-dom/client';
import ViteLens from './ViteLens';

const w = window as unknown as Record<string, unknown>;

// Guard against double-mounting
if (!w.__VITE_LENS_MOUNTED) {
  w.__VITE_LENS_MOUNTED = true;

  const container = document.createElement('div');
  container.id = 'vite-lens-root';
  document.body.appendChild(container);

  createRoot(container).render(React.createElement(ViteLens));
}
