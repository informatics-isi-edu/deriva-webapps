// hooks
import { useEffect, useRef } from 'react';
import useError from '@isrd-isi-edu/chaise/src/hooks/error';

// providers
import { useAudiogramStore } from '@isrd-isi-edu/deriva-webapps/src/providers/audiogram';

// utils
import { getAudiogramConfig } from '@isrd-isi-edu/deriva-webapps/src/utils/audiogram-config';
import { loadAudiogram } from '@isrd-isi-edu/deriva-webapps/src/utils/audiogram-requests';
import { isEditModeRequested } from '@isrd-isi-edu/deriva-webapps/src/utils/audiogram-utils';

/**
 * Read the config, load the audiogram once and put it in the store. Errors, from the config
 * or the load, go to chaise's error modal, and the store stays loading.
 */
export function useLoadAudiogram(): void {
  const { dispatchError } = useError();
  const initialize = useAudiogramStore((state) => state.initialize);

  // strict mode runs effects twice in development
  const loadStarted = useRef(false);

  useEffect(() => {
    if (loadStarted.current) return;
    loadStarted.current = true;

    const load = async () => {
      const config = getAudiogramConfig();
      const loaded = await loadAudiogram(config);
      // a url_pattern reads from somewhere the app can't write to, so the app is read-only
      const readOnly = Boolean(config.thresholds.url_pattern || config.audiogram?.url_pattern);
      initialize(config, isEditModeRequested(readOnly), loaded);
    };

    load().catch((error) => dispatchError({ error }));
  }, [initialize, dispatchError]);
}
