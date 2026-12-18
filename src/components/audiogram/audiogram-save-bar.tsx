// hooks
import { useCallback, useEffect, type JSX } from 'react';

// providers
import { selectHasChanges, useAudiogramStore } from '@isrd-isi-edu/deriva-webapps/src/providers/audiogram';

// utils
import { diffThresholds } from '@isrd-isi-edu/deriva-webapps/src/utils/audiogram-utils';

/**
 * Save and Cancel, shown while there are unsaved edits. Also asks before closing the tab
 * while there are.
 */
const AudiogramSaveBar = (): JSX.Element | null => {
  const editable = useAudiogramStore((state) => state.editable);
  const hasChanges = useAudiogramStore(selectHasChanges);
  const cancelEdits = useAudiogramStore((state) => state.cancelEdits);
  const markSaved = useAudiogramStore((state) => state.markSaved);

  //-------------------  callbacks:   --------------------//

  const onSave = useCallback(() => {
    // read at click time, so this component doesn't re-render on every edit
    const { savedThresholds, thresholds, savedSummary, summary } = useAudiogramStore.getState();
    // TODO write the changes to the catalog once saving lands
    console.log('[audiogram] threshold changes:', diffThresholds(savedThresholds, thresholds));
    console.log('[audiogram] summary:', { before: savedSummary, after: summary });
    markSaved();
  }, [markSaved]);

  //-------------------  effects:   --------------------//

  useEffect(() => {
    if (!hasChanges) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, [hasChanges]);

  //-------------------  render logic:   --------------------//

  if (!editable || !hasChanges) return null;

  return (
    <div className='audiogram-savebar'>
      <span className='audiogram-savebar-msg'>You have unsaved changes.</span>
      <button type='button' className='audiogram-savebar-cancel' onClick={cancelEdits}>
        Cancel
      </button>
      <button type='button' className='audiogram-savebar-save' onClick={onSave}>
        Save
      </button>
    </div>
  );
};

export default AudiogramSaveBar;
