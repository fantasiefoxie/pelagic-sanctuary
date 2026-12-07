export interface DesktopBridge {
  isSteam: boolean;
  platform: string;
  fullscreen(enabled: boolean): void;
  getCloud(key: string): Promise<string | null>;
  getCloudSync(key: string): string | null;
  setCloud(key: string, value: string): Promise<boolean>;
  setAchievement(id: string): void;
  onFullscreenChange(listener: (enabled: boolean) => void): void;
  getFullscreenSync(): boolean;
  quit(): void;
}

export function desktop(): DesktopBridge | undefined {
  return (window as unknown as { pelagicDesktop?: DesktopBridge }).pelagicDesktop;
}
