import { registerSW } from 'virtual:pwa-register';

interface InstallPrompt extends Event { prompt(): Promise<void>; userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }> }

/** Installation et mises à jour de l'application. */
export class Pwa {
  private event: InstallPrompt | null = null;
  private listeners = new Set<() => void>();
  updateReady = false;
  offlineReady = false;

  constructor() {
    window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); this.event = e as InstallPrompt; this.changed(); });
    window.addEventListener('appinstalled', () => { this.event = null; this.changed(); });
  }
  onChange(fn: () => void): void { this.listeners.add(fn); }
  private changed(): void { this.listeners.forEach((fn) => fn()); }

  get standalone(): boolean {
    return matchMedia('(display-mode: standalone)').matches || matchMedia('(display-mode: fullscreen)').matches || (navigator as { standalone?: boolean }).standalone === true;
  }
  get ios(): boolean {
    return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  }
  /** Façon d'installer le jeu ici : invite du navigateur, instructions, ou rien. */
  get mode(): 'prompt' | 'ios' | 'manual' | 'installed' {
    if (this.standalone) return 'installed';
    if (this.event) return 'prompt';
    return this.ios ? 'ios' : 'manual';
  }
  async install(): Promise<boolean> {
    const e = this.event;
    if (!e) return false;
    this.event = null;
    await e.prompt();
    const { outcome } = await e.userChoice;
    this.changed();
    return outcome === 'accepted';
  }

  register(): void {
    if (!('serviceWorker' in navigator)) return;
    registerSW({
      onNeedRefresh: () => { this.updateReady = true; this.changed(); },
      onOfflineReady: () => { this.offlineReady = true; this.changed(); },
      onRegisteredSW: (_url, reg) => {
        if (!reg) return;
        // Cherche une nouvelle version au retour au premier plan, au plus toutes les 30 minutes.
        let last = Date.now();
        document.addEventListener('visibilitychange', () => {
          if (document.hidden || Date.now() - last < 30 * 60_000 || !navigator.onLine) return;
          last = Date.now();
          reg.update().catch(() => {});
        });
      },
      onRegisterError: () => {},
    });
  }
  /** Active la nouvelle version, puis recharge la page. */
  async update(): Promise<void> {
    let done = false;
    const reload = () => { if (!done) { done = true; location.reload(); } };
    const waiting = (await navigator.serviceWorker.getRegistration())?.waiting;
    if (!waiting) { reload(); return; }
    // À la première visite, la page n'est pas encore contrôlée : on suit donc l'état du nouveau service worker lui-même.
    waiting.addEventListener('statechange', () => { if (waiting.state === 'activated') reload(); });
    window.setTimeout(reload, 4000);
    waiting.postMessage({ type: 'SKIP_WAITING' });
  }
}
