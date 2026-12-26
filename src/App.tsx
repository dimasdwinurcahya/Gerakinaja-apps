import { lazy, Suspense, useEffect, useState } from 'react';
import { LayoutGrid, SlidersHorizontal } from 'lucide-react';
import { useStore } from '@/state/store';
import { bootPersistence } from '@/state/persist';
import { useShortcuts } from '@/hooks/useShortcuts';
import { Header } from '@/components/Header';
import { LeftPanel } from '@/components/left/LeftPanel';
import { RightPanel } from '@/components/right/RightPanel';
import { Stage } from '@/components/stage/Stage';
import { Timeline } from '@/components/stage/Timeline';
import { KeyframePanel } from '@/components/stage/KeyframePanel';
import { ExportDialog } from '@/components/ExportDialog';
import { ProjectsDialog } from '@/components/ProjectsDialog';
import { Toasts } from '@/components/Toasts';
import { useIsMobile } from '@/hooks/useIsMobile';

const PromoStudio = lazy(() => import('@/promo/PromoStudio').then((m) => ({ default: m.PromoStudio })));

export default function App() {
  const theme = useStore((s) => s.theme);
  const keyframesOpen = useStore((s) => s.keyframesOpen);
  const promoOpen = useStore((s) => s.promoOpen);
  const isMobile = useIsMobile();

  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    document.documentElement.style.colorScheme = theme;
    try {
      localStorage.setItem('gk-theme', theme);
    } catch {
      /* ignore */
    }
  }, [theme]);

  useEffect(() => {
    document.title = 'Gerakinaja — Animated showcase editor';
    void bootPersistence();
  }, []);

  useShortcuts();

  // The promo studio is intentionally hidden from the UI. Open it via the
  // #how-it-works URL hash or the secret shortcut Ctrl/Cmd + Alt + Shift + P.
  useEffect(() => {
    const open = () => useStore.getState().set({ promoOpen: true });
    const onHash = () => {
      if (window.location.hash.startsWith('#how-it-works')) open();
    };
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.altKey && e.shiftKey && e.code === 'KeyP') {
        e.preventDefault();
        open();
      }
    };
    window.addEventListener('hashchange', onHash);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div className="flex h-full min-h-0 flex-col bg-bg text-fg">
      <Header />
      {isMobile ? (
        <MobileWorkspace keyframesOpen={keyframesOpen} />
      ) : (
        <div className="flex min-h-0 flex-1">
          <LeftPanel />
          <main className="flex min-w-0 flex-1 flex-col">
            <Stage />
            <Timeline />
            {keyframesOpen && <KeyframePanel />}
          </main>
          <RightPanel />
        </div>
      )}
      <ExportDialog />
      <ProjectsDialog />
      <Toasts />
      {promoOpen && (
        <Suspense fallback={<div className="fixed inset-0 z-40 bg-bg" />}>
          <PromoStudio />
        </Suspense>
      )}
    </div>
  );
}

type Sheet = 'library' | 'edit';

/** Phone layout: the canvas stays on top while one panel at a time opens as a bottom sheet. */
function MobileWorkspace({ keyframesOpen }: { keyframesOpen: boolean }) {
  const [sheet, setSheet] = useState<Sheet | null>(null);
  const tabs = [
    { id: 'library' as const, label: 'Library', icon: <LayoutGrid size={18} /> },
    { id: 'edit' as const, label: 'Edit', icon: <SlidersHorizontal size={18} /> },
  ];
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <main className="flex min-h-0 flex-1 flex-col">
        <Stage />
        <Timeline />
        {keyframesOpen && <KeyframePanel />}
      </main>
      {sheet && (
        <section
          id="mobile-sheet"
          aria-label={sheet === 'library' ? 'Templates and layers' : 'Settings'}
          className="flex h-[46dvh] min-h-0 shrink-0 flex-col border-t border-line bg-panel"
        >
          {sheet === 'library' ? (
            <LeftPanel className="h-full w-full" />
          ) : (
            <RightPanel className="h-full w-full" />
          )}
        </section>
      )}
      <nav
        aria-label="Editor panels"
        className="grid shrink-0 grid-cols-2 border-t border-line bg-panel pb-[env(safe-area-inset-bottom)]"
      >
        {tabs.map((t) => {
          const on = sheet === t.id;
          return (
            <button
              key={t.id}
              type="button"
              aria-expanded={on}
              aria-controls="mobile-sheet"
              onClick={() => setSheet(on ? null : t.id)}
              className={`flex h-14 flex-col items-center justify-center gap-0.5 text-[11px] font-medium transition ${
                on ? 'text-accent' : 'text-muted active:text-fg'
              }`}
            >
              {t.icon}
              {t.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
