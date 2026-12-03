// Oturum seçici ve alt görünüm durumu: canlı akış / seçim listesi / görev incelemesi / alt paneller.
export type ViewMode = 'live' | 'picker' | 'inspect' | 'taste' | 'auto' | 'schedule' | 'quota' | 'tree';

let viewMode: ViewMode = 'live';

export function getViewMode(): ViewMode {
  return viewMode;
}

export function setViewMode(mode: ViewMode): void {
  viewMode = mode;
}

// Canlı moda dönüş: cli.ts gibi dış çağıranlar için.
export function resetViewMode(): void {
  viewMode = 'live';
}
