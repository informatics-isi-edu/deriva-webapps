## Setup for each App

### Installation

To install each webapp follow the information in the readme [found here](../user-docs/installation.md).

#### App configuration

After the apps have been installed, each one has its own configuration file that can be used to customize how the app behaves. The configuration files go in the `config` folder of the deployed webapps, for example `/var/www/html/deriva-webapps/config/heatmap-config.js`. Samples of each file are in the repo's [config](../../config) folder.

##### Boolean Search

There currently isn't any customization available for the boolean search app.

##### Heatmap

For customization, use `heatmap-config.js`. More information about customization with an example can be [found here](../user-docs/heatmap-app.md#configuration).

##### Matrix

For customization, use `matrix-config.js`. More information about customization with an example can be [found here](../user-docs/matrix-app.md#configuration).

##### Plot

Plot allows for many different plot types with differing configuration options. For customization, use `plot-config.js`. More information about customization with an example can be [found here](../user-docs/plot-app.md#configuration).

##### Treeview

For customization, use `treeview-config.js`. More information about customization with an example can be [found here](../../treeview/README.md#configuration).
