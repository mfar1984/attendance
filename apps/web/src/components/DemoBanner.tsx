import { FlaskConical } from 'lucide-react';
import type { ReactNode } from 'react';

import { T } from '../lib/translation';

/**
 * The DATA DEMO strip.
 *
 * Shown on every screen of the demo copy, and only there (`DEMO_MODE`). It is part of the page
 * rather than a dismissible notice: a screenshot or a projector photo of a demo screen has to say
 * on its face that the names and numbers in it are made up.
 */
export function DemoBanner(): ReactNode {
  return (
    <div
      role="note"
      className="flex items-center justify-center gap-2 bg-amber-400 px-3 py-1 text-center text-xs font-semibold text-amber-950"
    >
      <FlaskConical className="size-3.5 shrink-0" aria-hidden />
      <span>
        <T k="demo.banner" />
      </span>
    </div>
  );
}
