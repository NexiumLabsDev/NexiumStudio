import { invoke } from '../../lib/bridge';
import { reportError } from '../../state/overlay';
import { applyUpdate, useUpdate } from '../../state/update';

export function UpdateNotice() {
  const update = useUpdate((state) => state.update);
  const dismissed = useUpdate((state) => state.dismissed);
  if (!update || (update.progress === null && dismissed === update.version)) return null;

  const downloading = update.progress !== null;
  return (
    <div className="update-notice">
      <strong>A new update is available</strong>
      <p>
        {downloading
          ? `Downloading Nexium Studio ${update.version}… ${update.progress}%`
          : `Nexium Studio ${update.version} is ready to ${update.canInstall ? 'install' : 'download'}.`}
      </p>
      {downloading ? (
        <progress max={100} value={update.progress!} />
      ) : (
        <div className="update-actions">
          {update.canInstall && (
            <button
              type="button"
              className="button"
              onClick={() => void invoke('app:openExternal', update.page).catch(reportError)}
            >
              What’s new
            </button>
          )}
          <button
            type="button"
            className="button"
            onClick={() => useUpdate.setState({ dismissed: update.version })}
          >
            Later
          </button>
          <button type="button" className="button button-primary" onClick={applyUpdate}>
            {update.canInstall ? 'Update and restart' : 'Download'}
          </button>
        </div>
      )}
    </div>
  );
}
