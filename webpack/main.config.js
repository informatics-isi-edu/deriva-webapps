/* eslint-disable @typescript-eslint/no-var-requires */

const { getWebPackConfig } = require('@isrd-isi-edu/chaise/webpack/app.config');
const path = require('path');

// if NODE_DEV defined properly, uset it. otherwise set it to production.
const nodeDevs = ['production', 'development'];
let mode = process.env.NODE_ENV;
if (nodeDevs.indexOf(mode) === -1) {
  mode = nodeDevs[0];
}

const rootFolderLocation = path.resolve(__dirname, '..');
const resolveAliases = {
  '@isrd-isi-edu/deriva-webapps': rootFolderLocation,
  /*
   * chaise's range-facet histogram imports the basic plotly bundle, while our own charts need
   * the cartesian one (heatmap, violin, box). Without this alias a webapp that renders both
   * ships two plotly copies. cartesian is a strict superset of basic (basic is only
   * bar/scatter/pie), so pointing both at cartesian is safe and saves ~1MB per app.
   */
  'plotly.js-basic-dist-min$': 'plotly.js-cartesian-dist-min',
};

module.exports = (env) => {
  const WEBAPPS_BASE_PATH = env.BUILD_VARIABLES.WEBAPPS_BASE_PATH;
  const allApps = [
    {
      appName: 'boolean-search',
      appTitle: 'Boolean Search',
      appConfigLocation: `${WEBAPPS_BASE_PATH}config/boolean-search-config.js`,
    },
    {
      appName: 'heatmap',
      appTitle: 'Heatmap',
      appConfigLocation: `${WEBAPPS_BASE_PATH}config/heatmap-config.js`,
    },
    {
      appName: 'matrix',
      appTitle: 'Matrix',
      appConfigLocation: `${WEBAPPS_BASE_PATH}config/matrix-config.js`,
    },
    {
      appName: 'plot',
      appTitle: 'Plot',
      appConfigLocation: `${WEBAPPS_BASE_PATH}config/plot-config.js`,
    },
    {
      appName: 'treeview',
      appTitle: 'Treeview',
      appConfigLocation: `${WEBAPPS_BASE_PATH}config/treeview-config.js`,
      externalFiles: [
        `${WEBAPPS_BASE_PATH}treeview/util/jquery-3.4.1.min.js`,
        `${WEBAPPS_BASE_PATH}treeview/util/jquery-ui.js`,
        `${WEBAPPS_BASE_PATH}treeview/util/jstree.js`,
        `${WEBAPPS_BASE_PATH}treeview/util/jstreegrid.js`
      ],
      externalStyleFiles: [
        /**
         * TODO this is copied from the old implementation.
         * issue with using out own jquery-ui css is that it will be missing icons/images that have a relative path on jquery website
         */
        'https://code.jquery.com/ui/1.12.1/themes/base/jquery-ui.css',
        `${WEBAPPS_BASE_PATH}treeview/themes/default/images/style.css`
      ]
    },
    /**
     * NOTE: This application is not used anymore and since it made the whole install and build process very slow,
     * we decided to skip installing it. Do the following if you want to bring this app back:
     *
     * 1. Add "vitessce": "^3.3.7" to the package.json dependencies (and "@vitessce/types": "^3.3.11" to dev dependencies).
     *    Also adding this caused issues with how we're using react, so we also had to explicitly add react to dependencies:
     *      `"react": "^18.2.0"` and `"react-dom": "^18.2.0"`
     *    Then do `npm install --include=dev` to install the new dependencies and generate a new package-lock.json.
     *
     * 2. Add `vitessce` to `ALL_APPS` in the Makefile, which also creates its deploy targets.
     *
     * 3. Uncomment the following.
     */
    // {
    //   appName: 'vitessce',
    //   appTitle: 'Vitessce',
    //   appConfigLocation: `${WEBAPPS_BASE_PATH}config/vitessce-config.js`,
    // },
  ];

  // WEBAPPS_APPS is a space or comma separated list of apps to build. missing or empty builds all of them
  let apps = allApps;
  if (typeof env.WEBAPPS_APPS === 'string' && env.WEBAPPS_APPS.trim()) {
    const names = env.WEBAPPS_APPS.split(/[\s,]+/).filter(Boolean);
    const available = allApps.map((app) => app.appName);
    const unknown = names.filter((name) => !available.includes(name));
    if (unknown.length > 0) {
      throw new Error(`Unknown app(s) in WEBAPPS_APPS: ${unknown.join(', ')}. Available apps: ${available.join(', ')}`);
    }
    apps = allApps.filter((app) => names.includes(app.appName));
  }

  return getWebPackConfig(
    apps,
    mode,
    env,
    {
      rootFolderLocation,
      resolveAliases,
      urlBasePath: WEBAPPS_BASE_PATH,
    }
  );
};
