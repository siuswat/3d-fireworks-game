import type {
  CameraMode,
  ColorPaletteId,
  FireworkKind,
  FuseSpeedId,
  GraphicsQuality,
  MortarBurstShape,
  PlacedFirework,
  SkyMood,
  ToolMode,
} from '../types/fireworks';
import {
  COLOR_PALETTES,
  FIREWORK_CATALOG,
  MORTAR_SHAPES,
  TILT_OPTIONS_DEG,
  getCatalogItem,
} from '../sim/catalog';
import { BUILT_IN_PRESETS } from '../sim/presets';
import { FIREWORK_ICONS, UI_ICONS } from './icons';

export interface HudCallbacks {
  onSelectTool: (tool: ToolMode) => void;
  onSelectPresetShape: (shape: MortarBurstShape) => void;
  onSelectPresetPalette: (palette: ColorPaletteId) => void;
  onSelectPresetTilt: (tiltDeg: number) => void;
  onSelectFuseSpeed: (speed: FuseSpeedId) => void;
  onCancelFuseChain: () => void;
  onCycleCameraMode: () => void;
  onLoadPreset: (presetId: string) => void;
  onSaveLocal: () => void;
  onLoadLocal: () => void;
  onFireAll: () => void;
  onFireWave: () => void;
  onReArmAll: () => void;
  onClearSpent: () => void;
  onClearAll: () => void;
  onToggleMute: () => void;
  onVolumeChange: (vol01: number) => void;
  onSelectSkyMood: (mood: SkyMood) => void;
  onSelectGraphics: (quality: GraphicsQuality) => void;
  onInspectChange: (id: string, patch: Partial<Pick<PlacedFirework, 'burstShape' | 'palette' | 'tiltDeg' | 'yawDeg'>>) => void;
  onInspectLight: (id: string) => void;
  onInspectDelete: (id: string) => void;
  onJoystickMove: (x: number, y: number) => void;
  onFirstPersonAction: () => void;
}

export class SandboxHud {
  private readonly cb: HudCallbacks;
  private activeTool: ToolMode = { type: 'light' };
  private inspectedId: string | null = null;
  private toastTimer: number | null = null;

  private readonly trayEl = document.getElementById('firework-tray')!;
  private readonly viewLabel = document.getElementById('view-label')!;
  private readonly viewBtn = document.getElementById('btn-view-cycle')!;
  private readonly reArmPill = document.getElementById('btn-rearm-pill') as HTMLButtonElement;
  private readonly detonatorCount = document.getElementById('detonator-count')!;
  private readonly audioIcon = document.getElementById('audio-icon')!;
  private readonly starterHint = document.getElementById('starter-hint')!;
  private readonly toastEl = document.getElementById('hud-toast')!;
  private readonly restoreBtn = document.getElementById('btn-restore-hud') as HTMLButtonElement;

  private readonly ctxStrip = document.getElementById('context-strip')!;
  private readonly ctxShapeWrap = document.getElementById('ctx-shape-wrap')!;
  private readonly ctxShape = document.getElementById('ctx-shape') as HTMLSelectElement;
  private readonly ctxPaletteWrap = document.getElementById('ctx-palette-wrap')!;
  private readonly ctxPalette = document.getElementById('ctx-palette') as HTMLSelectElement;
  private readonly ctxTiltWrap = document.getElementById('ctx-tilt-wrap')!;
  private readonly ctxTiltGroup = document.getElementById('ctx-tilt-group')!;
  private readonly ctxFuseWrap = document.getElementById('ctx-fuse-wrap')!;
  private readonly ctxFuseSpeed = document.getElementById('ctx-fuse-speed')!;
  private readonly btnFuseCancel = document.getElementById('btn-fuse-cancel') as HTMLButtonElement;

  private readonly fpReticle = document.getElementById('fp-reticle')!;
  private readonly fpJoystick = document.getElementById('fp-joystick')!;
  private readonly fpJoystickKnob = document.getElementById('fp-joystick-knob')!;
  private readonly fpActionBtn = document.getElementById('btn-fp-action') as HTMLButtonElement;
  private readonly fpActionLabel = document.getElementById('fp-action-label')!;

  private readonly inspectorPopover = document.getElementById('inspector-popover') as HTMLElement & {
    showPopover?: () => void;
    hidePopover?: () => void;
  };
  private readonly inspectorTitle = document.getElementById('inspector-title')!;
  private readonly inspShapeWrap = document.getElementById('insp-shape-wrap')!;
  private readonly inspShape = document.getElementById('insp-shape') as HTMLSelectElement;
  private readonly inspPaletteWrap = document.getElementById('insp-palette-wrap')!;
  private readonly inspPalette = document.getElementById('insp-palette') as HTMLSelectElement;
  private readonly inspTiltWrap = document.getElementById('insp-tilt-wrap')!;
  private readonly inspTilt = document.getElementById('insp-tilt') as HTMLInputElement;
  private readonly inspTiltVal = document.getElementById('insp-tilt-val')!;
  private readonly inspYaw = document.getElementById('insp-yaw') as HTMLInputElement;
  private readonly inspYawVal = document.getElementById('insp-yaw-val')!;

  constructor(callbacks: HudCallbacks) {
    this.cb = callbacks;
    this.populateStaticIcons();
    this.populateDockAndOptions();
    this.bindEvents();
    this.setTool({ type: 'place', kind: 'mortar' });
    this.setSkyMood('midnight');
    this.setGraphicsQuality('high');
    this.setCameraMode('orbit');
    this.setFuseSpeed('standard');
    this.setPresetTilt(0);
  }

  private populateStaticIcons(): void {
    document.querySelectorAll<HTMLElement>('[data-icon]').forEach((el) => {
      const name = el.dataset.icon ?? '';
      if (UI_ICONS[name]) el.innerHTML = UI_ICONS[name];
    });
  }

  private populateDockAndOptions(): void {
    // 11 ground fireworks in scrollable tray
    for (const item of FIREWORK_CATALOG) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'dock-btn';
      btn.dataset.fwKind = item.kind;
      btn.setAttribute('aria-label', item.label);
      btn.setAttribute('aria-pressed', 'false');
      btn.title = item.label;
      btn.innerHTML = `${FIREWORK_ICONS[item.kind]}<span>${item.shortLabel}</span>`;
      btn.addEventListener('click', () => {
        this.cb.onSelectTool({ type: 'place', kind: item.kind });
      });
      this.trayEl.appendChild(btn);
    }

    // Shell shape options
    for (const select of [this.ctxShape, this.inspShape]) {
      for (const s of MORTAR_SHAPES) {
        const opt = document.createElement('option');
        opt.value = s.id;
        opt.textContent = s.label;
        select.appendChild(opt);
      }
    }
    this.ctxShape.value = 'chrysanthemum';

    // Color palette options
    for (const select of [this.ctxPalette, this.inspPalette]) {
      for (const p of COLOR_PALETTES) {
        const opt = document.createElement('option');
        opt.value = p.id;
        opt.textContent = p.label;
        select.appendChild(opt);
      }
    }
    this.ctxPalette.value = 'goldBrocade';

    // Tilt quick buttons
    for (const deg of TILT_OPTIONS_DEG) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.dataset.tilt = String(deg);
      btn.textContent = deg > 0 ? `+${deg}°` : `${deg}°`;
      btn.addEventListener('click', () => this.cb.onSelectPresetTilt(deg));
      this.ctxTiltGroup.appendChild(btn);
    }

    // Fuse speed buttons
    const speeds: Array<{ id: FuseSpeedId; label: string }> = [
      { id: 'slow', label: 'Slow' },
      { id: 'standard', label: 'Std' },
      { id: 'fast', label: 'Fast' },
    ];
    for (const sp of speeds) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'chip-btn';
      btn.dataset.speed = sp.id;
      btn.textContent = sp.label;
      btn.addEventListener('click', () => this.cb.onSelectFuseSpeed(sp.id));
      this.ctxFuseSpeed.appendChild(btn);
    }

    // Show preset list
    const presetList = document.getElementById('preset-list')!;
    for (const preset of BUILT_IN_PRESETS) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'panel-btn';
      btn.dataset.presetId = preset.id;
      btn.innerHTML = `<span>${preset.name}</span><small>${preset.description}</small>`;
      btn.addEventListener('click', () => {
        this.cb.onLoadPreset(preset.id);
        this.hidePopover('shows-popover');
      });
      presetList.appendChild(btn);
    }
  }

  private hidePopover(id: string): void {
    const el = document.getElementById(id) as (HTMLElement & { hidePopover?: () => void }) | null;
    try {
      el?.hidePopover?.();
    } catch {
      // Ignore if already closed
    }
  }

  private bindEvents(): void {
    document.getElementById('tool-fuse')!.addEventListener('click', () => this.cb.onSelectTool({ type: 'fuse' }));
    document.getElementById('tool-light')!.addEventListener('click', () => this.cb.onSelectTool({ type: 'light' }));
    document.getElementById('tool-edit')!.addEventListener('click', () => this.cb.onSelectTool({ type: 'edit' }));

    this.ctxShape.addEventListener('change', () => this.cb.onSelectPresetShape(this.ctxShape.value as MortarBurstShape));
    this.ctxPalette.addEventListener('change', () => this.cb.onSelectPresetPalette(this.ctxPalette.value as ColorPaletteId));
    this.btnFuseCancel.addEventListener('click', () => this.cb.onCancelFuseChain());

    this.viewBtn.addEventListener('click', () => this.cb.onCycleCameraMode());
    this.reArmPill.addEventListener('click', () => this.cb.onReArmAll());
    document.getElementById('btn-audio')!.addEventListener('click', () => this.cb.onToggleMute());

    document.getElementById('btn-hide-hud')!.addEventListener('click', () => {
      document.body.classList.add('hud-hidden');
      this.restoreBtn.hidden = false;
    });
    this.restoreBtn.addEventListener('click', () => {
      document.body.classList.remove('hud-hidden');
      this.restoreBtn.hidden = true;
    });

    document.getElementById('btn-dismiss-hint')!.addEventListener('click', () => this.hideStarterHint());

    document.getElementById('btn-save-local')!.addEventListener('click', () => {
      this.cb.onSaveLocal();
      this.hidePopover('shows-popover');
    });
    document.getElementById('btn-load-local')!.addEventListener('click', () => {
      this.cb.onLoadLocal();
      this.hidePopover('shows-popover');
    });

    document.getElementById('btn-fire-all')!.addEventListener('click', () => {
      this.cb.onFireAll();
      this.hidePopover('detonator-popover');
    });
    document.getElementById('btn-fire-wave')!.addEventListener('click', () => {
      this.cb.onFireWave();
      this.hidePopover('detonator-popover');
    });
    document.getElementById('btn-rearm')!.addEventListener('click', () => {
      this.cb.onReArmAll();
      this.hidePopover('detonator-popover');
    });
    document.getElementById('btn-clear-spent')!.addEventListener('click', () => {
      this.cb.onClearSpent();
      this.hidePopover('detonator-popover');
    });
    document.getElementById('btn-clear-all')!.addEventListener('click', () => {
      this.cb.onClearAll();
      this.hidePopover('detonator-popover');
    });

    document.querySelectorAll<HTMLButtonElement>('#sky-mood-group .chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onSelectSkyMood(btn.dataset.mood as SkyMood);
      });
    });

    document.querySelectorAll<HTMLButtonElement>('#graphics-group .chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.cb.onSelectGraphics(btn.dataset.quality as GraphicsQuality);
      });
    });

    const volSlider = document.getElementById('volume-slider') as HTMLInputElement;
    volSlider.addEventListener('input', () => this.cb.onVolumeChange(Number(volSlider.value) / 100));

    // Help modal + Safari closedby="any" light-dismiss fallback
    const helpDialog = document.getElementById('help-dialog') as HTMLDialogElement;
    document.getElementById('btn-open-help')!.addEventListener('click', () => {
      this.hidePopover('settings-popover');
      helpDialog.showModal();
    });
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = (e: PointerEvent) => {
        const r = helpDialog.getBoundingClientRect();
        return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
      };
      let pressedOutside = false;
      helpDialog.addEventListener('pointerdown', (e) => {
        pressedOutside = outside(e);
      });
      helpDialog.addEventListener('pointerup', (e) => {
        if (pressedOutside && outside(e)) helpDialog.close();
      });
    }

    // Inspector changes
    this.inspShape.addEventListener('change', () => {
      if (this.inspectedId) {
        this.cb.onInspectChange(this.inspectedId, { burstShape: this.inspShape.value as MortarBurstShape });
      }
    });
    this.inspPalette.addEventListener('change', () => {
      if (this.inspectedId) {
        this.cb.onInspectChange(this.inspectedId, { palette: this.inspPalette.value as ColorPaletteId });
      }
    });
    this.inspTilt.addEventListener('input', () => {
      const val = Number(this.inspTilt.value);
      this.inspTiltVal.textContent = `${val > 0 ? '+' : ''}${val}°`;
      if (this.inspectedId) this.cb.onInspectChange(this.inspectedId, { tiltDeg: val });
    });
    this.inspYaw.addEventListener('input', () => {
      const val = Number(this.inspYaw.value);
      this.inspYawVal.textContent = `${val}°`;
      if (this.inspectedId) this.cb.onInspectChange(this.inspectedId, { yawDeg: val });
    });
    document.getElementById('btn-insp-light')!.addEventListener('click', () => {
      if (this.inspectedId) {
        this.cb.onInspectLight(this.inspectedId);
        this.hidePopover('inspector-popover');
      }
    });
    document.getElementById('btn-insp-delete')!.addEventListener('click', () => {
      if (this.inspectedId) {
        this.cb.onInspectDelete(this.inspectedId);
        this.inspectedId = null;
        this.hidePopover('inspector-popover');
      }
    });

    // First-Person virtual joystick & action button
    this.bindJoystick();
    this.fpActionBtn.addEventListener('click', () => this.cb.onFirstPersonAction());
  }

  private bindJoystick(): void {
    let activePointerId: number | null = null;
    const maxRadius = 38;

    const reset = () => {
      activePointerId = null;
      this.fpJoystickKnob.style.transform = 'translate(-50%, -50%)';
      this.cb.onJoystickMove(0, 0);
    };

    const update = (e: PointerEvent) => {
      const rect = this.fpJoystick.getBoundingClientRect();
      const cx = rect.left + rect.width / 2;
      const cy = rect.top + rect.height / 2;
      let dx = e.clientX - cx;
      let dy = e.clientY - cy;
      const dist = Math.hypot(dx, dy);
      if (dist > maxRadius) {
        dx = (dx / dist) * maxRadius;
        dy = (dy / dist) * maxRadius;
      }
      this.fpJoystickKnob.style.transform = `translate(calc(-50% + ${dx}px), calc(-50% + ${dy}px))`;
      this.cb.onJoystickMove(dx / maxRadius, -dy / maxRadius);
    };

    this.fpJoystick.addEventListener('pointerdown', (e) => {
      activePointerId = e.pointerId;
      try {
        this.fpJoystick.setPointerCapture(e.pointerId);
      } catch {
        // Ignore synthetic event without capture
      }
      update(e);
    });
    this.fpJoystick.addEventListener('pointermove', (e) => {
      if (activePointerId === e.pointerId) update(e);
    });
    this.fpJoystick.addEventListener('pointerup', (e) => {
      if (activePointerId === e.pointerId) reset();
    });
    this.fpJoystick.addEventListener('pointercancel', reset);
  }

  setTool(tool: ToolMode): void {
    this.activeTool = tool;
    this.trayEl.querySelectorAll<HTMLButtonElement>('[data-fw-kind]').forEach((btn) => {
      const active = tool.type === 'place' && btn.dataset.fwKind === tool.kind;
      btn.setAttribute('aria-pressed', active ? 'true' : 'false');
    });
    document.getElementById('tool-fuse')!.setAttribute('aria-pressed', tool.type === 'fuse' ? 'true' : 'false');
    document.getElementById('tool-light')!.setAttribute('aria-pressed', tool.type === 'light' ? 'true' : 'false');
    document.getElementById('tool-edit')!.setAttribute('aria-pressed', tool.type === 'edit' ? 'true' : 'false');

    // Contextual strip
    if (tool.type === 'place') {
      const item = getCatalogItem(tool.kind as FireworkKind);
      this.ctxStrip.hidden = !(item.supportsShape || item.supportsPalette || item.supportsTilt);
      this.ctxShapeWrap.hidden = !item.supportsShape;
      this.ctxPaletteWrap.hidden = !item.supportsPalette;
      this.ctxTiltWrap.hidden = !item.supportsTilt;
      this.ctxFuseWrap.hidden = true;
      this.fpActionLabel.textContent = 'Place';
    } else if (tool.type === 'fuse') {
      this.ctxStrip.hidden = false;
      this.ctxShapeWrap.hidden = true;
      this.ctxPaletteWrap.hidden = true;
      this.ctxTiltWrap.hidden = true;
      this.ctxFuseWrap.hidden = false;
      this.fpActionLabel.textContent = 'Fuse';
    } else if (tool.type === 'light') {
      this.ctxStrip.hidden = true;
      this.fpActionLabel.textContent = 'Light';
    } else {
      this.ctxStrip.hidden = true;
      this.fpActionLabel.textContent = 'Edit';
    }
  }

  getActiveTool(): ToolMode {
    return this.activeTool;
  }

  setFuseChainActive(active: boolean): void {
    this.btnFuseCancel.hidden = !active;
  }

  setPresetTilt(tiltDeg: number): void {
    this.ctxTiltGroup.querySelectorAll<HTMLButtonElement>('.chip-btn').forEach((btn) => {
      const isSelected = Number(btn.dataset.tilt) === tiltDeg;
      btn.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
    });
  }

  setPresetPalette(palette: ColorPaletteId): void {
    this.ctxPalette.value = palette;
  }

  setPresetShape(shape: MortarBurstShape): void {
    this.ctxShape.value = shape;
  }

  setFuseSpeed(speed: FuseSpeedId): void {
    this.ctxFuseSpeed.querySelectorAll<HTMLButtonElement>('.chip-btn').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.speed === speed ? 'true' : 'false');
    });
  }

  setCameraMode(mode: CameraMode): void {
    const label = mode === 'orbit' ? 'Orbit' : mode === 'spectator' ? 'Sky View' : '1st Person';
    this.viewLabel.textContent = label;
    this.viewBtn.setAttribute('aria-label', `Switch camera view: ${label}`);
    const isFp = mode === 'firstPerson';
    this.fpReticle.hidden = !isFp;
    this.fpJoystick.hidden = !isFp;
    this.fpActionBtn.hidden = !isFp;
  }

  setMuted(muted: boolean): void {
    this.audioIcon.innerHTML = muted ? UI_ICONS.audioOff : UI_ICONS.audioOn;
  }

  setSkyMood(mood: SkyMood): void {
    document.querySelectorAll<HTMLButtonElement>('#sky-mood-group .chip-btn').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.mood === mood ? 'true' : 'false');
    });
  }

  setGraphicsQuality(quality: GraphicsQuality): void {
    document.querySelectorAll<HTMLButtonElement>('#graphics-group .chip-btn').forEach((btn) => {
      btn.setAttribute('aria-pressed', btn.dataset.quality === quality ? 'true' : 'false');
    });
  }

  updateStatusCounts(armed: number, burning: number, firing: number, spent: number): void {
    const parts = [`${armed} armed`];
    if (burning > 0) parts.push(`${burning} burning`);
    if (firing > 0) parts.push(`${firing} active`);
    if (spent > 0) parts.push(`${spent} spent`);
    this.detonatorCount.textContent = parts.join(' · ');
    this.reArmPill.hidden = spent === 0 && burning === 0;
  }

  openInspector(fw: PlacedFirework): void {
    this.inspectedId = fw.id;
    const item = getCatalogItem(fw.kind);
    this.inspectorTitle.textContent = item.label;
    this.inspShapeWrap.hidden = !item.supportsShape;
    this.inspPaletteWrap.hidden = !item.supportsPalette;
    this.inspTiltWrap.hidden = !item.supportsTilt;
    if (fw.burstShape) this.inspShape.value = fw.burstShape;
    this.inspPalette.value = fw.palette;
    this.inspTilt.value = String(fw.tiltDeg);
    this.inspTiltVal.textContent = `${fw.tiltDeg > 0 ? '+' : ''}${fw.tiltDeg}°`;
    this.inspYaw.value = String(Math.round(fw.yawDeg));
    this.inspYawVal.textContent = `${Math.round(fw.yawDeg)}°`;
    try {
      this.inspectorPopover.showPopover?.();
    } catch {
      this.inspectorPopover.classList.add(':popover-open');
    }
  }

  hideStarterHint(): void {
    this.starterHint.hidden = true;
  }

  showToast(message: string): void {
    this.toastEl.textContent = message;
    this.toastEl.hidden = false;
    if (this.toastTimer !== null) window.clearTimeout(this.toastTimer);
    this.toastTimer = window.setTimeout(() => {
      this.toastEl.hidden = true;
    }, 2200);
  }
}
