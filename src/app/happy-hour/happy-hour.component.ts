import { Component, NgZone, OnDestroy, PLATFORM_ID, afterNextRender, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { RouterLink } from '@angular/router';
import { HAPPY_HOUR, HappyGroup, formatPrice } from '../menu.data';
import { LogoComponent } from '../shared/logo.component';

interface Burst {
  id: number;
  pieces: { x: number; y: number; r: number; d: number; c: string; s: number }[];
}

type Status = { kind: 'live' | 'soon' | 'over'; text: string } | null;

const COLORS = ['#f5b942', '#ffcf5c', '#ff5a4e', '#f2e8d0', '#7fd6a2', '#c2185b'];

/** "2 h 05" / "45 min" */
function span(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return `${h} h ${String(m).padStart(2, '0')}`;
}

@Component({
  selector: 'app-happy-hour',
  standalone: true,
  imports: [RouterLink, LogoComponent],
  templateUrl: './happy-hour.component.html',
  styleUrl: './happy-hour.component.scss',
})
export class HappyHourComponent implements OnDestroy {
  private readonly isBrowser = isPlatformBrowser(inject(PLATFORM_ID));
  private readonly zone = inject(NgZone);
  private timer?: ReturnType<typeof setInterval>;

  readonly hh = HAPPY_HOUR;
  readonly groups = HAPPY_HOUR.groups;
  readonly happy = 'HAPPY'.split('');
  readonly hour = 'HOUR'.split('');
  readonly beerBubbles = Array.from({ length: 9 });
  readonly ticker = Array.from({ length: 6 });
  readonly sparks = Array.from({ length: 10 });

  /** Filter chip: 'all' or a group id. */
  readonly filter = signal<'all' | HappyGroup['id']>('all');
  readonly shown = computed(() => (this.filter() === 'all' ? this.groups : this.groups.filter((g) => g.id === this.filter())));

  /** Live countdown; null until the browser computes it (keeps SSR output stable). */
  readonly status = signal<Status>(null);

  readonly bursts = signal<Burst[]>([]);
  readonly cheers = signal(0);
  private nextId = 0;

  constructor() {
    afterNextRender(() => {
      this.zone.run(() => this.tick());
      this.timer = setInterval(() => this.zone.run(() => this.tick()), 30_000);
    });
  }

  ngOnDestroy(): void {
    if (this.timer) clearInterval(this.timer);
  }

  private tick(): void {
    const now = new Date();
    const mins = now.getHours() * 60 + now.getMinutes();
    const start = this.hh.start * 60;
    const end = this.hh.end * 60;
    if (mins >= start && mins < end) {
      this.status.set({ kind: 'live', text: `En cours, encore ${span(end - mins)}` });
    } else if (mins < start) {
      this.status.set({ kind: 'soon', text: `Commence à ${this.hh.start}h, dans ${span(start - mins)}` });
    } else {
      this.status.set({ kind: 'over', text: `Terminé pour aujourd’hui. Revenez demain dès ${this.hh.start}h` });
    }
  }

  setFilter(id: 'all' | HappyGroup['id']): void {
    this.filter.set(id);
  }

  piece(p: Burst['pieces'][number]): Record<string, string> {
    return { '--x': `${p.x}px`, '--y': `${p.y}px`, '--r': `${p.r}deg`, '--d': `${p.d}s`, '--s': `${p.s}px`, background: p.c };
  }

  int(v: number): string {
    return formatPrice(v).split(',')[0];
  }

  dec(v: number): string {
    return ',' + formatPrice(v).split(',')[1];
  }

  /** "Santé !": the three glasses clink again and confetti flies. */
  toast(): void {
    this.cheers.update((n) => n + 1);
    if (!this.isBrowser || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const id = this.nextId++;
    const pieces = Array.from({ length: 28 }, (_, i) => {
      const angle = (i / 28) * Math.PI * 2 + Math.random() * 0.4;
      const dist = 70 + Math.random() * 90;
      return {
        x: Math.cos(angle) * dist,
        y: Math.sin(angle) * dist - 40,
        r: Math.random() * 540 - 270,
        d: Math.random() * 0.15,
        c: COLORS[i % COLORS.length],
        s: 6 + Math.random() * 6,
      };
    });
    this.bursts.update((b) => [...b, { id, pieces }]);
    setTimeout(() => this.bursts.update((b) => b.filter((x) => x.id !== id)), 1400);
    navigator.vibrate?.(30);
  }
}
