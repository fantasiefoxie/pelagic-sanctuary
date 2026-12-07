interface CrazyGamesSDK {
  init(): Promise<void>;
  environment: string;
  game: {
    gameplayStart(): void;
    gameplayStop(): void;
    settings: { muteAudio?: boolean };
    addSettingsChangeListener(listener: (settings: { muteAudio?: boolean }) => void): void;
  };
  user: {
    systemInfo?: { applicationType?: string; locale?: string; device?: { type?: string } };
  };
  ad: {
    requestAd(
      type: 'midgame' | 'rewarded',
      callbacks: {
        adStarted?: () => void;
        adFinished?: () => void;
        adError?: (error: unknown) => void;
      },
    ): void;
  };
}

interface CrazyGamesWindow extends Window {
  CrazyGames?: { SDK?: CrazyGamesSDK };
}

let ready = false;
let embedded = false;
let platformMuted = false;
let muteListener: ((muted: boolean) => void) | null = null;

function likelyEmbedded(): boolean {
  const params = new URLSearchParams(window.location.search);
  if (params.has('crazygames') || params.has('isCrazyGames') || params.get('useLocalSdk') === 'true') return true;
  return /crazygames\.com/i.test(document.referrer);
}

export function crazyLikely(): boolean {
  return likelyEmbedded() || Boolean((window as CrazyGamesWindow).CrazyGames?.SDK);
}

export function crazyEmbedded(): boolean {
  return embedded;
}

export function crazyMuted(): boolean {
  return platformMuted;
}

export function onCrazyMute(listener: (muted: boolean) => void): void {
  muteListener = listener;
}

export async function initCrazyGames(): Promise<void> {
  const target = window as CrazyGamesWindow;
  const preloaded = Boolean(target.CrazyGames?.SDK);
  if (!likelyEmbedded() && !preloaded) return;
  if (!target.CrazyGames?.SDK) {
    await new Promise<void>((resolve) => {
      const script = document.createElement('script');
      script.src = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => resolve();
      document.head.append(script);
    });
  }
  const sdk = target.CrazyGames?.SDK;
  if (!sdk) return;
  try {
    await sdk.init();
  } catch (error) {
    console.warn('[pelagic-crazygames] SDK init failed', error);
    return;
  }
  ready = sdk.environment === 'crazygames' || sdk.environment === 'local';
  embedded = ready;
  platformMuted = Boolean(sdk.game.settings?.muteAudio);
  muteListener?.(platformMuted);
  sdk.game.addSettingsChangeListener((settings) => {
    platformMuted = Boolean(settings.muteAudio);
    muteListener?.(platformMuted);
  });
}

export function crazyGameplayStart(): void {
  const sdk = (window as CrazyGamesWindow).CrazyGames?.SDK;
  if (ready && sdk) sdk.game.gameplayStart();
}

export function crazyGameplayStop(): void {
  const sdk = (window as CrazyGamesWindow).CrazyGames?.SDK;
  if (ready && sdk) sdk.game.gameplayStop();
}

export function crazySystemInfo(): CrazyGamesSDK['user']['systemInfo'] | null {
  const sdk = (window as CrazyGamesWindow).CrazyGames?.SDK;
  return ready && sdk ? sdk.user.systemInfo ?? null : null;
}

export interface AdHandlers {
  started?: () => void;
  finished?: () => void;
  error?: (error: unknown) => void;
  rewarded?: () => void;
}

let lastMidgameAt = 0;

function safeAdHandler(handler: (() => void) | undefined): void {
  try {
    handler?.();
  } catch (error) {
    console.warn('[pelagic-crazygames] ad handler failed', error);
  }
}

function requestAd(
  type: 'midgame' | 'rewarded',
  handlers: AdHandlers,
  onAccepted: () => void,
): boolean {
  const ad = (window as CrazyGamesWindow).CrazyGames?.SDK?.ad;
  if (typeof ad?.requestAd !== 'function') return false;
  let started = false;
  let settled = false;
  try {
    ad.requestAd(type, {
      adStarted: () => {
        started = true;
        safeAdHandler(handlers.started);
      },
      adFinished: () => {
        if (settled) return;
        settled = true;
        safeAdHandler(handlers.finished);
        if (type === 'rewarded' && started) safeAdHandler(handlers.rewarded);
      },
      adError: (error: unknown) => {
        if (settled) return;
        settled = true;
        safeAdHandler(() => handlers.error?.(error));
        safeAdHandler(handlers.finished);
      },
    });
  } catch {
    return false;
  }
  onAccepted();
  return true;
}

export function requestMidgameAd(handlers: AdHandlers = {}): boolean {
  const now = Date.now();
  if (now - lastMidgameAt < 180_000) return false;
  return requestAd('midgame', handlers, () => {
    lastMidgameAt = now;
  });
}

export function requestRewardedAd(handlers: AdHandlers = {}): boolean {
  return requestAd('rewarded', handlers, () => {});
}
