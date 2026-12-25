import { Fragment, useState } from 'react';
import { useEditors } from '../../state/editors';
import { Resizer } from '../common/Resizer';
import { EditorGroup } from './EditorGroup';

export function EditorArea() {
  const groups = useEditors((state) => state.groups);
  const [widths, setWidths] = useState<Record<number, number>>({});

  return (
    <div className="editor-area">
      {groups.map((group, index) => {
        const width = index < groups.length - 1 ? widths[group.id] : undefined;
        return (
          <Fragment key={group.id}>
            <EditorGroup group={group} width={width} />
            {index < groups.length - 1 && (
              <Resizer
                direction="horizontal"
                sign={1}
                size={
                  width ??
                  document.getElementById(`group-${group.id}`)?.getBoundingClientRect().width ??
                  400
                }
                min={220}
                max={() => window.innerWidth - 500}
                onResize={(value) => setWidths((current) => ({ ...current, [group.id]: value }))}
              />
            )}
          </Fragment>
        );
      })}
    </div>
  );
}
