import { useEffect, useRef } from 'react';

// hooks
import useError from '@isrd-isi-edu/chaise/src/hooks/error';

// models
import { AudiogramConfig } from '@isrd-isi-edu/deriva-webapps/src/models/audiogram-config';

// providers
import { useAudiogramStore } from '@isrd-isi-edu/deriva-webapps/src/providers/audiogram';

// utils
import { loadAudiogram } from '@isrd-isi-edu/deriva-webapps/src/utils/audiogram-requests';
import { isEditModeRequested } from '@isrd-isi-edu/deriva-webapps/src/utils/audiogram-utils';

/**
 * Load the audiogram once and put it in the store. Errors go to chaise's error modal, and the
 * store stays loading, so the page shows nothing behind the modal.
 */
export function useLoadAudiogram(config: AudiogramConfig): void {
  const { dispatchError } = useError();
  const initialize = useAudiogramStore((state) => state.initialize);

  // strict mode runs effects twice in development
  const loadStarted = useRef(false);

  useEffect(() => {
    if (loadStarted.current) return;
    loadStarted.current = true;

    // a url_pattern reads from somewhere the app can't write to, so the app is read-only
    const readOnly = Boolean(config.thresholds.url_pattern || config.audiogram?.url_pattern);

    loadAudiogram(config)
      .then((loaded) => initialize(config, isEditModeRequested(readOnly), loaded))
      .catch((error) => dispatchError({ error }));
  }, [config, initialize, dispatchError]);
}
