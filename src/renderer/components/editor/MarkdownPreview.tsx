import DOMPurify from 'dompurify';
import { marked } from 'marked';
import { useEffect, useRef, useState, type MouseEvent } from 'react';
import { getModel, openDocument, useDocuments } from '../../editor/documents';
import { invoke } from '../../lib/bridge';
import { dirname, join } from '../../lib/paths';
import { reportError } from '../../state/overlay';

export function MarkdownPreview({ path }: { path: string }) {
  const [html, setHtml] = useState('');
  const ready = useDocuments((state) => state.byPath[path]?.status === 'ready');
  const body = useRef<HTMLElement>(null);

  useEffect(() => {
    void openDocument(path);
  }, [path]);

  useEffect(() => {
    const model = getModel(path);
    if (!ready || !model) return;
    const render = () => {
      const unsafe = marked.parse(model.getValue(), { async: false });
      setHtml(DOMPurify.sanitize(unsafe, { FORBID_TAGS: ['style', 'form'] }));
    };
    render();
    let timer: ReturnType<typeof setTimeout>;
    const subscription = model.onDidChangeContent(() => {
      clearTimeout(timer);
      timer = setTimeout(render, 150);
    });
    return () => {
      clearTimeout(timer);
      subscription.dispose();
    };
  }, [path, ready]);

  // Images next to the document are loaded through the main process.
  useEffect(() => {
    for (const image of body.current?.querySelectorAll('img') ?? []) {
      const source = image.getAttribute('src') ?? '';
      if (!source || /^[a-z]+:|^\/\//i.test(source)) continue;
      const file = join(dirname(path), decodeURI(source.split(/[?#]/)[0]!));
      invoke('fs:readImage', file).then(
        (data) => (image.src = data),
        () => {},
      );
    }
  }, [html, path]);

  const follow = (event: MouseEvent) => {
    const link = (event.target as HTMLElement).closest('a');
    if (!link) return;
    event.preventDefault();
    const href = link.getAttribute('href') ?? '';
    if (/^(https?|mailto):/i.test(href)) void invoke('app:openExternal', href).catch(reportError);
  };

  return (
    <div className="page">
      <article
        ref={body}
        className="markdown"
        onClick={follow}
        dangerouslySetInnerHTML={{ __html: html }}
      />
    </div>
  );
}
