import { useEffect, useState } from 'react';
import { invoke } from '../../lib/bridge';
import { basename } from '../../lib/paths';

export function ImageView({ path }: { path: string }) {
  const [source, setSource] = useState('');
  const [error, setError] = useState('');
  const [size, setSize] = useState('');

  useEffect(() => {
    invoke('fs:readImage', path).then(setSource, (failure: Error) => setError(failure.message));
  }, [path]);

  if (error) return <div className="placeholder">{error}</div>;
  return (
    <div className="image-view">
      {source && (
        <img
          src={source}
          alt={basename(path)}
          onLoad={(event) => {
            const { naturalWidth, naturalHeight } = event.currentTarget;
            setSize(`${naturalWidth} × ${naturalHeight}`);
          }}
        />
      )}
      <span className="image-size">{size}</span>
    </div>
  );
}
