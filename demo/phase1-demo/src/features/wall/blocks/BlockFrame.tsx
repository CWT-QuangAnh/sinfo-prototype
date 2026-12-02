import { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import Skeleton from '@/components/common/Skeleton';

export type BlockState = 'loading' | 'error' | 'ready';

interface Props {
  title: string;
  state: BlockState;
  gridArea: string;
  /** Roadmap block number rendered as the title's leading `.num` badge (mockup wall-v2). */
  num?: number;
  /** Optional badge shown at the right of the title (e.g. "Tháng 05/2026", or a coloured
   *  OK/NG verdict node). Plain strings keep the `.sub` class styling. */
  sub?: ReactNode;
  /** Optional arrow link shown after the title text (e.g. "↗ Xem chi tiết"). Uses `.arrow-link` class. */
  arrow?: string;
  /** When set, the whole tile becomes the mockup's `.panel.clickable` — clicking (or Enter)
   *  invokes this to open the block's detail screen, and the ↗ arrow reveals on hover (existing
   *  CSS). Inner drill targets must stopPropagation to deep-link elsewhere. Omit for tiles with
   *  no detail screen (e.g. the live env tile). */
  onActivate?: () => void;
  /** Extra classes on the CONTENT wrapper only (the title/header keeps the panel's p-5). A block whose
   *  content should sit closer to the tile border (e.g. IPQC's wide bar chart) passes negative margins
   *  like `-mx-2 -mb-2` to pull the content out into the padding without moving the header. */
  contentClassName?: string;
  /** Extra classes on the title `<h2>` only. Used by a block whose translated title is long enough
   *  to need a per-block size tweak (e.g. BTCL's Japanese title) without affecting other headers. */
  titleClassName?: string;
  children?: ReactNode;
}

export default function BlockFrame({ title, state, gridArea, sub, onActivate, contentClassName = '', titleClassName = '', children }: Props) {
  const { t } = useTranslation();
  const clickable = onActivate != null;
  return (
    <section
      className={`panel p-5 flex flex-col${clickable ? ' clickable cursor-pointer' : ''}`}
      style={{ gridArea }}
      onClick={onActivate}
      role={clickable ? 'link' : undefined}
      tabIndex={clickable ? 0 : undefined}
      onKeyDown={clickable ? (e) => { if (e.key === 'Enter') onActivate?.(); } : undefined}
    >
      <h2 className={`panel-title text-2xl${titleClassName ? ` ${titleClassName}` : ''}`}>
        {title}
        {sub && <span className="sub">{sub}</span>}
      </h2>
      {/* flex flex-col so a block whose root child uses `flex-1` actually fills the panel's
          remaining height (mirrors the mockup `.panel` which flex-cols its content directly).
          Without it the child's `flex-1` is a no-op and content collapses to the top, leaving
          the lower half of the block empty. */}
      <div className={`flex-1 min-h-0 flex flex-col${contentClassName ? ` ${contentClassName}` : ''}`}>
        {state === 'loading' && (
          <div data-testid="block-skeleton" className="h-full flex flex-col gap-3">
            <Skeleton className="h-1/2 w-full" />
            <Skeleton className="h-6 w-3/4" />
            <Skeleton className="h-6 w-2/3" />
          </div>
        )}
        {state === 'error' && (
          <div data-testid="block-error" className="h-full grid place-items-center text-muted">
            {t('wall.status.loading')}
          </div>
        )}
        {state === 'ready' && children}
      </div>
    </section>
  );
}
