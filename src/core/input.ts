import { clamp, finite } from '../util/math';
import { getKeyMap, isBound, type GameAction } from './keymap';
import { crazyEmbedded } from './crazygames';

export interface InputFrame {
  moveX: number;
  moveY: number;
  lookX: number;
  lookY: number;
  boost: boolean;
  eat: boolean;
  ability: boolean;
  pause: boolean;
  guide: boolean;
  photo: boolean;
  mute: boolean;
  bond: boolean;
  zoom: number;
  calm: boolean;
  ascend: boolean;
  descend: boolean;
  verticalAxis: number;
}

const OPPOSITES: Record<string, string> = {
  KeyW: 'KeyS', KeyS: 'KeyW', KeyA: 'KeyD', KeyD: 'KeyA',
  ArrowUp: 'ArrowDown', ArrowDown: 'ArrowUp', ArrowLeft: 'ArrowRight', ArrowRight: 'ArrowLeft',
};

export class Input {
  lookSensitivity = 1;
  invertY = false;
  coopEnabled = false;
  private keys = new Set<string>();
  private held = { boost: false, eat: false, ability: false, ascend: false, descend: false, bond: false };
  private frame: InputFrame = {
    moveX: 0, moveY: 0, lookX: 0, lookY: 0,
    boost: false, eat: false, ability: false, pause: false,
    guide: false, photo: false, mute: false, bond: false, zoom: 0, calm: false, ascend: false, descend: false, verticalAxis: 0,
  };
  private edges = { pause: false, guide: false, photo: false, mute: false, eat: false, ability: false, boost: false, bond: false, calm: false };
  private touchMove = { x: 0, y: 0 };
  private touchLook = { x: 0, y: 0 };
  private dragId: number | null = null;
  private lastPointer = { x: 0, y: 0 };
  private wheelZoom = 0;
  private stickId: number | null = null;
  private stickOrigin = { x: 0, y: 0 };
  private gamepadEat = false;
  private gamepadAbility = false;
  private gamepadPause = false;
  private gamepadGuide = false;
  private gamepadBond = false;
  private depthMode = false;
  private detach: Array<() => void> = [];

  constructor(
    private canvas: HTMLCanvasElement,
    private stickZone: HTMLElement,
    private knob: HTMLElement,
    private touchUi: HTMLElement,
    private buttons: { boost: HTMLElement; eat: HTMLElement; ability: HTMLElement; bond: HTMLElement; photo?: HTMLElement },
  ) {
    this.bind();
  }

  private on(target: EventTarget, type: string, handler: EventListener, options?: AddEventListenerOptions): void {
    target.addEventListener(type, handler, options);
    this.detach.push(() => target.removeEventListener(type, handler, options));
  }

  private clearKeys(): void {
    this.keys.clear();
    this.touchMove.x = 0;
    this.touchMove.y = 0;
    this.touchLook.x = 0;
    this.touchLook.y = 0;
    for (const key of Object.keys(this.held) as Array<keyof typeof this.held>) this.held[key] = false;
    for (const key of Object.keys(this.edges) as Array<keyof typeof this.edges>) this.edges[key] = false;
    this.gamepadEat = false;
    this.gamepadAbility = false;
    this.gamepadPause = false;
    this.gamepadGuide = false;
    this.gamepadBond = false;
    this.wheelZoom = 0;
    this.dragId = null;
    this.stickId = null;
    this.knob.style.transform = 'translate(0px, 0px)';
  }

  private bind(): void {
    const suppressContextMenu = (element: HTMLElement): void => {
      this.on(element, 'contextmenu', ((event: Event) => {
        event.preventDefault();
      }) as EventListener);
    };
    suppressContextMenu(this.canvas);
    suppressContextMenu(this.stickZone);
    suppressContextMenu(this.buttons.boost);
    suppressContextMenu(this.buttons.eat);
    suppressContextMenu(this.buttons.ability);
    suppressContextMenu(this.buttons.bond);
    if (this.buttons.photo) suppressContextMenu(this.buttons.photo);

    this.on(window, 'keydown', ((event: KeyboardEvent) => {
      const target = event.target;
      if (target instanceof HTMLInputElement || target instanceof HTMLSelectElement
        || target instanceof HTMLTextAreaElement) return;
      const code = event.code;
      if (code === 'Escape' && crazyEmbedded()) return;
      if (event.metaKey || event.altKey) this.clearKeys();
      const interactive = target instanceof HTMLButtonElement || target instanceof HTMLAnchorElement;
      if (['Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(code) && !interactive) event.preventDefault();
      if (!this.keys.has(code)) {
        if (isBound('pause', code)) this.edges.pause = true;
        if (isBound('guide', code)) this.edges.guide = true;
        if (isBound('photo', code)) this.edges.photo = true;
        if (code === 'KeyN') this.edges.mute = true;
        if (isBound('eat', code)) this.edges.eat = true;
        if (isBound('ability', code)) this.edges.ability = true;
        if (isBound('bond', code)) this.edges.bond = true;
        if (isBound('calm', code)) this.edges.calm = true;
        if (code === 'ShiftLeft' || code === 'ShiftRight') this.edges.boost = true;
      }
      const opposite = OPPOSITES[code];
      if (opposite) this.keys.delete(opposite);
      this.keys.add(code);
    }) as EventListener);

    this.on(window, 'keyup', ((event: KeyboardEvent) => {
      this.keys.delete(event.code);
    }) as EventListener);

    this.on(window, 'blur', (() => {
      this.clearKeys();
    }) as EventListener);

    this.on(document, 'visibilitychange', (() => {
      if (document.hidden) this.clearKeys();
    }) as EventListener);

    this.on(this.canvas, 'wheel', ((event: WheelEvent) => {
      event.preventDefault();
      this.wheelZoom += event.deltaY;
    }) as EventListener, { passive: false });

    this.on(this.canvas, 'pointerdown', ((event: PointerEvent) => {
      if (event.pointerType === 'touch' && event.clientX < window.innerWidth * 0.46 && event.clientY > window.innerHeight * 0.45) return;
      if (!this.capture(this.canvas, event.pointerId)) return;
      this.dragId = event.pointerId;
      this.lastPointer.x = event.clientX;
      this.lastPointer.y = event.clientY;
    }) as EventListener);

    this.on(this.canvas, 'pointermove', ((event: PointerEvent) => {
      if (this.dragId !== event.pointerId) return;
      this.touchLook.x += (event.clientX - this.lastPointer.x) * 0.004;
      this.touchLook.y += (event.clientY - this.lastPointer.y) * 0.003;
      this.lastPointer.x = event.clientX;
      this.lastPointer.y = event.clientY;
    }) as EventListener);

    const release = ((event: PointerEvent) => {
      if (this.dragId === event.pointerId) this.dragId = null;
    }) as EventListener;
    this.on(this.canvas, 'pointerup', release);
    this.on(this.canvas, 'pointercancel', release);
    this.on(this.canvas, 'lostpointercapture', release);

    this.on(this.stickZone, 'pointerdown', ((event: PointerEvent) => {
      if (this.stickId !== null) return;
      if (!this.capture(this.stickZone, event.pointerId)) return;
      this.stickId = event.pointerId;
      this.stickOrigin.x = event.clientX;
      this.stickOrigin.y = event.clientY;
      event.preventDefault();
    }) as EventListener);

    this.on(this.stickZone, 'pointermove', ((event: PointerEvent) => {
      if (this.stickId !== event.pointerId) return;
      const dx = event.clientX - this.stickOrigin.x;
      const dy = event.clientY - this.stickOrigin.y;
      const scale = 58;
      this.touchMove.x = clamp(dx / scale, -1, 1);
      this.touchMove.y = clamp(-dy / scale, -1, 1);
      this.knob.style.transform = `translate(${this.touchMove.x * 34}px, ${-this.touchMove.y * 34}px)`;
    }) as EventListener);

    const stickRelease = ((event: PointerEvent) => {
      if (this.stickId !== event.pointerId) return;
      this.stickId = null;
      this.touchMove.x = 0;
      this.touchMove.y = 0;
      this.knob.style.transform = 'translate(0px, 0px)';
    }) as EventListener;
    this.on(this.stickZone, 'pointerup', stickRelease);
    this.on(this.stickZone, 'pointercancel', stickRelease);
    this.on(this.stickZone, 'lostpointercapture', stickRelease);

    const action = (element: HTMLElement, key: 'boost' | 'eat' | 'ability' | 'bond'): void => {
      this.on(element, 'pointerdown', ((event: PointerEvent) => {
        if (!this.capture(element, event.pointerId)) return;
        this.held[key] = true;
        this.edges[key] = true;
        event.preventDefault();
      }) as EventListener);
      const up = (() => { this.held[key] = false; }) as EventListener;
      this.on(element, 'pointerup', up);
      this.on(element, 'pointercancel', up);
      this.on(element, 'lostpointercapture', up);
    };
    action(this.buttons.boost, 'boost');
    action(this.buttons.eat, 'eat');
    action(this.buttons.ability, 'ability');
    action(this.buttons.bond, 'bond');
    if (this.buttons.photo) {
      const photoButton = this.buttons.photo;
      this.on(photoButton, 'pointerdown', ((event: PointerEvent) => {
        if (!this.capture(photoButton, event.pointerId)) return;
        this.edges.photo = true;
        event.preventDefault();
      }) as EventListener);
    }
  }

  setTouchVisible(visible: boolean): void {
    this.touchUi.classList.toggle('hidden', !visible);
  }

  private deadzone(value: number, zone = 0.16): number {
    const x = finite(value, 0);
    if (Math.abs(x) < zone) return 0;
    return clamp((x - Math.sign(x) * zone) / (1 - zone), -1, 1);
  }

  private capture(element: HTMLElement, pointerId: number): boolean {
    try {
      element.setPointerCapture(pointerId);
      return true;
    } catch {
      return false;
    }
  }

  private keyHeld(action: GameAction): boolean {
    return getKeyMap()[action].some((code) => this.keys.has(code));
  }

  setDepthMode(enabled: boolean): void {
    this.depthMode = enabled;
    if (!enabled) {
      this.touchMove.y = 0;
      this.knob.style.transform = 'translate(0px, 0px)';
    }
  }

  get isDepthMode(): boolean {
    return this.depthMode;
  }

  poll(dt = 1 / 60): InputFrame {
    let keyboardX = (this.keys.has('KeyD') || (!this.coopEnabled && this.keys.has('ArrowRight')) ? 1 : 0) - (this.keys.has('KeyA') || (!this.coopEnabled && this.keys.has('ArrowLeft')) ? 1 : 0);
    let keyboardY = (this.keys.has('KeyW') || (!this.coopEnabled && this.keys.has('ArrowUp')) ? 1 : 0) - (this.keys.has('KeyS') || (!this.coopEnabled && this.keys.has('ArrowDown')) ? 1 : 0);
    keyboardX = clamp(keyboardX + this.touchMove.x, -1, 1);
    let verticalAxis = 0;
    if (this.depthMode) verticalAxis = this.touchMove.y;
    else keyboardY = clamp(keyboardY + this.touchMove.y, -1, 1);

    let lookX = this.touchLook.x;
    let lookY = this.touchLook.y;
    this.touchLook.x = 0;
    this.touchLook.y = 0;
    if (this.keys.has('KeyJ')) lookX -= dt * 1.8;
    if (this.keys.has('KeyL')) lookX += dt * 1.8;
    if (this.keys.has('KeyI')) lookY -= dt * 1.2;
    if (this.keys.has('KeyK')) lookY += dt * 1.2;

    let boost = this.held.boost || this.keyHeld('boost');
    let eat = this.held.eat || this.keyHeld('eat');
    let ability = this.held.ability || this.keyHeld('ability');
    let bond = this.held.bond || this.keyHeld('bond') || this.edges.bond;
    let ascend = this.keys.has('Space');
    let descend = this.keys.has('ControlLeft') || this.keys.has('ControlRight') || this.keys.has('KeyC');

    const pads = navigator.getGamepads ? navigator.getGamepads() : [];
    for (let padIndex = 0; padIndex < pads.length; padIndex += 1) {
      const pad = pads[padIndex];
      if (!pad) continue;
      // Co-op: pad index 1 belongs to P2 (axis2); P1 keeps pad 0 only, so the
      // second pad cannot steer/pause/eat for P1 as well.
      if (this.coopEnabled && padIndex > 0) continue;
      keyboardX = clamp(keyboardX + this.deadzone(pad.axes[0] ?? 0), -1, 1);
      const padDepth = Boolean(pad.buttons[6]?.pressed);
      if (padDepth) verticalAxis = clamp(verticalAxis - this.deadzone(pad.axes[1] ?? 0), -1, 1);
      else keyboardY = clamp(keyboardY - this.deadzone(pad.axes[1] ?? 0), -1, 1);
      lookX += this.deadzone(pad.axes[2] ?? 0, 0.2) * dt * 2.2;
      lookY += this.deadzone(pad.axes[3] ?? 0, 0.2) * dt * 1.6;
      const padBond = Boolean(pad.buttons[12]?.pressed) || Boolean(pad.buttons[11]?.pressed);
      if (padBond && !this.gamepadBond) this.edges.bond = true;
      this.gamepadBond = padBond;
      bond = bond || padBond;
      if (!padDepth) {
        ascend = ascend || Boolean(pad.buttons[3]?.pressed);
        descend = descend || Boolean(pad.buttons[1]?.pressed);
      }
      boost = boost || Boolean(pad.buttons[0]?.pressed) || Boolean(pad.buttons[5]?.pressed);
      const padEat = Boolean(pad.buttons[2]?.pressed);
      const padAbility = Boolean(pad.buttons[7]?.pressed) || Boolean(pad.buttons[4]?.pressed);
      const padPause = Boolean(pad.buttons[9]?.pressed);
      const padGuide = Boolean(pad.buttons[8]?.pressed);
      if (padEat && !this.gamepadEat) this.edges.eat = true;
      if (padAbility && !this.gamepadAbility) this.edges.ability = true;
      if (padPause && !this.gamepadPause) this.edges.pause = true;
      if (padGuide && !this.gamepadGuide) this.edges.guide = true;
      this.gamepadEat = padEat;
      this.gamepadAbility = padAbility;
      this.gamepadPause = padPause;
      this.gamepadGuide = padGuide;
      eat = eat || padEat;
      ability = ability || padAbility;
    }

    lookX *= this.lookSensitivity;
    lookY *= this.lookSensitivity * (this.invertY ? -1 : 1);

    this.frame.moveX = finite(keyboardX);
    this.frame.moveY = finite(keyboardY);
    this.frame.lookX = finite(lookX);
    this.frame.lookY = finite(lookY);
    this.frame.boost = boost;
    this.frame.eat = eat;
    this.frame.ability = ability;
    this.frame.bond = bond;
    this.frame.zoom = this.wheelZoom;
    this.wheelZoom = 0;
    this.frame.calm = this.edges.calm;
    this.edges.calm = false;
    this.frame.ascend = ascend;
    this.frame.descend = descend;
    this.frame.verticalAxis = finite(verticalAxis);
    this.frame.pause = this.edges.pause;
    this.frame.guide = this.edges.guide;
    this.frame.photo = this.edges.photo;
    this.frame.mute = this.edges.mute;
    this.edges.pause = false;
    this.edges.guide = false;
    this.edges.photo = false;
    this.edges.mute = false;
    this.edges.eat = false;
    this.edges.ability = false;
    this.edges.boost = false;
    this.edges.bond = false;
    return this.frame;
  }

  /**
   * Local co-op P2 (arrows or second gamepad); boost = ShiftRight or pad
   * button 0; bond = Enter or pad button 2.
   */
  axis2(): { x: number; y: number; boost: boolean; bond: boolean } {
    const keyboardX = (this.keys.has('ArrowRight') ? 1 : 0) - (this.keys.has('ArrowLeft') ? 1 : 0);
    const keyboardY = (this.keys.has('ArrowUp') ? 1 : 0) - (this.keys.has('ArrowDown') ? 1 : 0);
    const pad = navigator.getGamepads ? navigator.getGamepads()[1] : null;
    const padX = pad ? this.deadzone(pad.axes[0] ?? 0) : 0;
    const padY = pad ? -this.deadzone(pad.axes[1] ?? 0) : 0;
    return {
      x: keyboardX !== 0 ? keyboardX : padX,
      y: keyboardY !== 0 ? keyboardY : padY,
      boost: this.keys.has('ShiftRight') || Boolean(pad?.buttons[0]?.pressed),
      bond:
        this.keys.has('Enter') ||
        this.keys.has('NumpadEnter') ||
        Boolean(pad?.buttons[2]?.pressed),
    };
  }

  dispose(): void {
    for (const remover of this.detach) remover();
    this.detach.length = 0;
  }
}
