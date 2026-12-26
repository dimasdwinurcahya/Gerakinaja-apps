import { FrameSection } from './FrameSection';
import { MediaSection } from './MediaSection';
import { TimingSection } from './TimingSection';
import { TextSection } from './TextSection';
import { LogoSection } from './LogoSection';
import { ShadowSection, TemplateSection } from './TemplateSection';

export function RightPanel({ className = 'w-[320px] border-l' }: { className?: string }) {
  return (
    <aside aria-label="Settings" className={`scroll-thin flex min-h-0 shrink-0 flex-col overflow-y-auto border-line bg-panel ${className}`}>
      <FrameSection />
      <MediaSection />
      <TimingSection />
      <TextSection />
      <LogoSection />
      <TemplateSection />
      <ShadowSection />
      <div className="h-10 shrink-0" />
    </aside>
  );
}
