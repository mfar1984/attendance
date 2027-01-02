import { Compass } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link } from 'react-router';

import { T } from '../lib/translation';

/**
 * An address that leads nowhere, or a screen that failed while drawing.
 *
 * Without this the router shows its own page, which is written for whoever is building the
 * application ("Hey developer") and offers the person in front of it no way back.
 */
export function NotFoundPage({ broken = false }: { broken?: boolean }): ReactNode {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-6 py-20 text-center">
      <Compass className="size-8 text-slate-500" aria-hidden />
      <h2 className="text-lg font-semibold text-slate-800">
        <T k={broken ? 'notFound.broken.title' : 'notFound.title'} />
      </h2>
      <p className="text-sm text-slate-600">
        <T k={broken ? 'notFound.broken.body' : 'notFound.body'} />
      </p>
      <Link
        to="/"
        className="bg-brand-600 hover:bg-brand-700 mt-2 rounded-[1px] px-4 py-2 text-sm font-medium text-white"
      >
        <T k="notFound.back" />
      </Link>
    </div>
  );
}
