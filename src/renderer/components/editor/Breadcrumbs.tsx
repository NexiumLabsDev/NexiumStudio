import { ChevronRight } from 'lucide-react';
import { Fragment } from 'react';
import { isUntitled, relativeTo } from '../../lib/paths';
import type { Tab } from '../../state/editors';
import { useWorkspace } from '../../state/workspace';

export function Breadcrumbs({ tab }: { tab: Tab }) {
  const root = useWorkspace((state) => state.root);
  if (isUntitled(tab.path!)) return null;
  const parts = relativeTo(root, tab.path!).split(/[\\/]/).filter(Boolean);

  return (
    <div className="breadcrumbs">
      {parts.map((part, index) => (
        <Fragment key={index}>
          {index > 0 && <ChevronRight size={11} />}
          <span>{part}</span>
        </Fragment>
      ))}
    </div>
  );
}
