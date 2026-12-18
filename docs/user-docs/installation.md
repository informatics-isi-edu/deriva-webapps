# Installation

## Dependencies

Deriva webapps use [ERMrestJS](https://github.com/informatics-isi-edu/ermrestjs) and [Chaise](https://github.com/informatics-isi-edu/chaise). So before installation, make sure the dependencies are properly installed.

The apps load Chaise and ERMrestJS from the locations set by the `WEB_URL_ROOT`, `CHAISE_REL_PATH` and `ERMRESTJS_REL_PATH` variables, which default to `/chaise/` and `/ermrestjs/`. The one exception is boolean-search, which always opens its results in `/chaise/recordset/`.

## Deploying

1. First you need to setup some environment variables to tell Chaise where it should deploy the package. The following are the variables and their default values:

    ```
    WEB_INSTALL_ROOT=/var/www/html/
    WEBAPPS_REL_PATH=deriva-webapps/
    ```
    Which means the deriva web apps will be copied to `/var/www/html/deriva-webapps/` location by default. If that is not the case in your deployment, you should modify the variables accordingly.

    Notes:
      - All the variables MUST have a trailing `/`.

      - If you're deploying remotely, since we're using this location in `rsync` command, you can use a remote location `username@host:public_html/deriva-webapps` for this variable.

2. Build the webapps bundles by running the following command:
    ```sh
    make dist
    ```

    Notes:
    - Make sure to run this command with the owner of the current folder. If you attempt to run this with a different user, it will complain.
    - This command will also install the npm packages everytime that is called. You can skip installing npm pacakges by using `make dist-wo-deps` command instead. If you want to install npm modules in a separate command, the following make targets are available:
      - `deps`: Install the dependencies based on `NODE_ENV` environment variable (it will skip `devDependencies` if `NODE_ENV` is not defined or is "production").
      - `npm-install-all-modules`: Install all dependencies including `devDependencies` regardless of `NODE_ENV` value.

3. To deploy all the deriva web apps you can use the `deploy` target:

    ```
    $ make deploy
    ```

    Notes:
      - The following are alternative make targets that can be used for deployment:
        - `deploy-w-config`: The same as `deploy` and will also copy the `config` folder. A missing `<app>-config.js` is first created from its sample.
        - `deploy-<app>`: Only deploy the given app, for example `deploy-plot`.
        - `deploy-<app>-w-config`: Only deploy the given app and copy the `config` folder.

      - If the given directory does not exist, it will first create it. So you may need to run `make deploy` with _super user_ privileges depending on the deployment directory you choose.

4. Most of the apps won't work out of the box, and you need to define a configuration file for them. Please refer to each app for more information about how it should be configured.
   - [boolean-search](boolean-search-app.md)
   - [heatmap](heatmap-app.md)
   - [matrix](matrix-app.md)
   - [plot](plot-app.md)
   - [treeview](../../treeview/README.md)

### Building and deploying only some apps

By default every app is built and deployed. To build and deploy only some of them, list them in `WEBAPPS_APPS`, separated by spaces or commas. The available apps are boolean-search, heatmap, matrix, plot and treeview.

```sh
make dist WEBAPPS_APPS="plot matrix"
make deploy WEBAPPS_APPS="plot matrix"
sudo make root-install WEBAPPS_APPS=plot
WEBAPPS_APPS=plot make dist          # the environment works too, but not with sudo
```

Notes:
  - An unknown app name stops make with the list of available apps.
  - `dist` and `deploy` need the same list. `deploy` stops before copying anything if an app in the list wasn't built.
  - The list must include every app the server serves. Every deploy replaces the server's `bundles` folder with the one from the last build, so an app that was deployed before but is left out of the list keeps its folder but stops working. The same goes for the `deploy-<app>` targets after a new build.
  - `sudo` resets the environment, so `WEBAPPS_APPS=plot sudo make root-install` builds and deploys every app. Pass the variable as a make argument instead, like the example above.
  - npm still installs the dependencies of every app. The list saves build time and deploy size, not install time.

## Running
  Once deployed the apps can be found at `http://<hostname>/<webapps-folder>/<app>`, where
    - `<webapps-folder>` is based on the environment variables (by default it's `deriva-webapps`)
    - `<app>` must be replaced with one of the app names (i.e., boolean-search, treeview).
