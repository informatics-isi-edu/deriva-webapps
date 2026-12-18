import '@isrd-isi-edu/deriva-webapps/src/assets/scss/_audiogram.scss';
import { createRoot } from 'react-dom/client';

// components
import AppWrapper from '@isrd-isi-edu/chaise/src/components/app-wrapper';
import AudiogramApp from '@isrd-isi-edu/deriva-webapps/src/components/audiogram/audiogram-app';

// utils
import { ID_NAMES } from '@isrd-isi-edu/chaise/src/utils/constants';
import { windowRef } from '@isrd-isi-edu/deriva-webapps/src/utils/window-ref';

const audiogramSettings = {
  appName: 'app/audiogram',
  appTitle: 'Audiogram',
  overrideHeadTitle: false,
  overrideDownloadClickBehavior: false,
  overrideExternalLinkBehavior: false,
};

/*
 * A workaround: a deriva-webapps page has no catalog in its path, but the navbar needs one to
 * read the catalog's chaise-config annotation (menu, branding). So ?catalog= becomes the
 * defaultCatalog before chaise configures itself.
 */
const catalogParam = new URLSearchParams(windowRef.location.search).get('catalog');
if (catalogParam) {
  windowRef.chaiseConfig = { ...(windowRef.chaiseConfig || {}), defaultCatalog: catalogParam };
}

const root = createRoot(document.getElementById(ID_NAMES.APP_ROOT) as HTMLElement);
root.render(
  <AppWrapper appSettings={audiogramSettings} includeNavbar displaySpinner ignoreHashChange includeAlerts>
    <AudiogramApp />
  </AppWrapper>
);
