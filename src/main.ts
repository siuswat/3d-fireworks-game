import './ui/styles.css';
import { installIPadNoZoomGuards } from './controls/ipadNoZoom';
import { PyroBaySandboxApp } from './app/sandboxApp';

// Conditional Popover API polyfill for older Safari versions (iOS < 18.3)
if (!Object.hasOwn(HTMLElement.prototype, 'popover')) {
  void import('@oddbird/popover-polyfill');
}

installIPadNoZoomGuards();

const canvas = document.getElementById('pyrobay-canvas') as HTMLCanvasElement | null;
if (!canvas) {
  throw new Error('Missing #pyrobay-canvas element');
}

new PyroBaySandboxApp(canvas);
