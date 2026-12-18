# Disable built-in rules
.SUFFIXES:

# set the default target to dist
.DEFAULT_GOAL:=dist

# make sure NOD_ENV is defined (use production if not defined or invalid)
ifneq ($(NODE_ENV),development)
NODE_ENV:=production
endif

# so npm scripts can also use it (without this, npm ci will install dev dependencies too by default)
export NODE_ENV

# env variables needed for installation
WEB_URL_ROOT?=/
WEB_INSTALL_ROOT?=/var/www/html/
ERMRESTJS_REL_PATH?=ermrestjs/
CHAISE_REL_PATH?=chaise/
WEBAPPS_REL_PATH?=deriva-webapps/

WEBAPPSDIR:=$(WEB_INSTALL_ROOT)$(WEBAPPS_REL_PATH)

#base paths
CHAISE_BASE_PATH:=$(WEB_URL_ROOT)$(CHAISE_REL_PATH)
ERMRESTJS_BASE_PATH:=$(WEB_URL_ROOT)$(ERMRESTJS_REL_PATH)
WEBAPPS_BASE_PATH:=$(WEB_URL_ROOT)$(WEBAPPS_REL_PATH)

# apps to build and deploy, separated by spaces or commas. defaults to all of them
ALL_APPS:=boolean-search heatmap matrix plot treeview
EMPTY:=
SPACE:=$(EMPTY) $(EMPTY)
COMMA:=,
# override so a value passed on the command line is normalized too
override WEBAPPS_APPS:=$(strip $(subst $(COMMA),$(SPACE),$(WEBAPPS_APPS)))
ifeq ($(WEBAPPS_APPS),)
override WEBAPPS_APPS:=$(ALL_APPS)
endif
UNKNOWN_APPS:=$(filter-out $(ALL_APPS),$(WEBAPPS_APPS))
ifneq ($(UNKNOWN_APPS),)
$(error Unknown app(s) in WEBAPPS_APPS: $(UNKNOWN_APPS). Available apps: $(ALL_APPS))
endif

# Node module dependencies
MODULES=node_modules

# the source code
SOURCE=src

# where created bundles will reside
DIST=dist

# react bundle location
DIST_REACT=$(DIST)/react
REACT_BUNDLES_FOLDERNAME=bundles
REACT_BUNDLES=$(DIST_REACT)/$(REACT_BUNDLES_FOLDERNAME)

# where config files are defined
CONFIG=config

# create <app>-config.js from its sample, never overwriting an existing one
$(CONFIG)/%-config.js: $(CONFIG)/%-config-sample.js
	cp -n $< $@ || true
	touch $@

# version number added to all the assets
BUILD_VERSION:=$(shell date -u +%Y%m%d%H%M%S)
# build version will change everytime make all or install is called
$(BUILD_VERSION):

.PHONY: clean
clean:
	@rm -rf $(DIST) || true

# Rule to clean the dependencies too
.PHONY: distclean
distclean: clean
	@rm -rf $(MODULES) || true

# install packages (honors NOD_ENV)
# using clean-install instead of install to ensure usage of pacakge-lock.json
.PHONY: npm-install-modules
npm-install-modules:
	@npm clean-install --loglevel=error

# install packages needed for production and development (including testing)
# NODE_ENV=development is needed so husky is properly installed
.PHONY: npm-install-all-modules
npm-install-all-modules:
	@NODE_ENV=development npm clean-install --include=dev

# install packages (honors NOD_ENV)
# using clean-install instead of install to ensure usage of pacakge-lock.json
.PHONY: deps
deps: npm-install-modules

.PHONY: lint
lint: $(SOURCE)
	@npx eslint src --quiet

.PHONY: lint-w-warn
lint-w-warn: $(SOURCE)
	@npx eslint src

  # run dist and deploy with proper uesrs (GNU). only works with root user
.PHONY: root-install
root-install:
	su $(shell stat -c "%U" Makefile) -c "make dist WEBAPPS_APPS='$(WEBAPPS_APPS)'"
	make deploy WEBAPPS_APPS='$(WEBAPPS_APPS)'

# run dist and deploy with proper uesrs (FreeBSD and MAC OS X). only works with root user
.PHONY: root-install-alt
root-install-alt:
	su $(shell stat -f '%Su' Makefile) -c "make dist WEBAPPS_APPS='$(WEBAPPS_APPS)'"
	make deploy WEBAPPS_APPS='$(WEBAPPS_APPS)'

# Rule to create the package.
.PHONY: dist-wo-deps
dist-wo-deps: print-variables run-webpack

# Rule to install the dependencies and create the pacakge
$(DIST): deps dist-wo-deps

# run webpack to build react-based bundles
# dist/react is removed first since output.clean only empties the bundles folder, so a smaller build would leave stale app folders
run-webpack: $(BUILD_VERSION)
	$(info - creating webpack bundles)
	@rm -rf $(DIST_REACT)
	@npx webpack --config ./webpack/main.config.js --env BUILD_VARIABLES.BUILD_VERSION=$(BUILD_VERSION) --env BUILD_VARIABLES.WEBAPPS_BASE_PATH=$(WEBAPPS_BASE_PATH) --env BUILD_VARIABLES.CHAISE_BASE_PATH=$(CHAISE_BASE_PATH) --env BUILD_VARIABLES.ERMRESTJS_BASE_PATH=$(ERMRESTJS_BASE_PATH) --env WEBAPPS_APPS="$(WEBAPPS_APPS)"

#exclude <app>-config.js to not override one on deployment
.PHONY: deploy
deploy: dont_deploy_in_root print-variables $(addprefix deploy-,$(WEBAPPS_APPS))

.PHONY: deploy-w-config
deploy-w-config: dont_deploy_in_root print-variables $(addsuffix -w-config,$(addprefix deploy-,$(WEBAPPS_APPS)))

# deploy-<app> and deploy-<app>-w-config for every app in ALL_APPS
define DEPLOY_APP_RULES
.PHONY: deploy-$(1) deploy-$(1)-w-config
deploy-$(1): dont_deploy_in_root print-variables deploy-bundles
	$$(info - deploying $(1))
	@rsync -avz $$(DIST_REACT)/$(1)/ $$(WEBAPPSDIR)/$(1)/

deploy-$(1)-w-config: dont_deploy_in_root print-variables deploy-$(1) deploy-config-folder
endef
$(foreach app,$(ALL_APPS),$(eval $(call DEPLOY_APP_RULES,$(app))))

# treeview also needs its jquery and jstree files
.PHONY: deploy-treeview-assets
deploy-treeview-assets: dont_deploy_in_root
	@rsync -avz --exclude='/treeview/treeview-config*' treeview $(WEBAPPSDIR)
deploy-treeview: deploy-treeview-assets

# rsync the config files used by react apps.
.PHONY: deploy-config-folder
deploy-config-folder: dont_deploy_in_root $(patsubst %,$(CONFIG)/%-config.js,$(WEBAPPS_APPS))
	$(info - deploying the config folder)
	@rsync -avz $(CONFIG) $(WEBAPPSDIR)

# deploy the react bundles folder
# the --delete falg will make sure the old bundles are removed from the destination.
deploy-bundles: dont_deploy_in_root check-dist
	$(info - deploying the react bundles)
	@rsync -avz --delete $(REACT_BUNDLES) $(WEBAPPSDIR)

# stop before any rsync if an app in the list wasn't built, so a smaller build can't replace the server's bundles
.PHONY: check-dist
check-dist:
	@for app in $(WEBAPPS_APPS); do \
		test -f $(DIST_REACT)/$$app/index.html || { echo "$$app is not built. Run make dist with the same WEBAPPS_APPS." >&2; exit 1; }; \
	done

# check the webapps to ensure it's not the root
.PHONY: dont_deploy_in_root
dont_deploy_in_root:
	@echo "$(WEBAPPSDIR)" | egrep -vq "^/$$|.*:/$$"

print-variables:
	@mkdir -p $(DIST)
	$(info =================)
	$(info NODE_ENV:=$(NODE_ENV))
	$(info BUILD_VERSION=$(BUILD_VERSION))
	$(info apps: $(WEBAPPS_APPS))
	$(info building and deploying to: $(WEBAPPSDIR))
	$(info web apps will be accessed using: $(WEBAPPS_BASE_PATH))
	$(info Chaise must already be deployed and accesible using: $(CHAISE_BASE_PATH))
	$(info ERMrestJS must already be deployed and accesible using: $(ERMRESTJS_BASE_PATH))
	$(info =================)

#Rules for help/usage
.PHONY: help usage
help: usage
usage:
	@echo "Usage: make [target]"
	@echo "Available targets:"
	@echo "  clean                            remove the files and folders created during installation"
	@echo "  deps                             install npm dependencies (honors NODE_ENV)"
	@echo "  dist                             build the apps in WEBAPPS_APPS"
	@echo "  deploy                           deploy the apps in WEBAPPS_APPS"
	@echo "  deploy-w-config                  deploy the apps in WEBAPPS_APPS with the existing configs"
	@echo "  deploy-<app>                     deploy one app"
	@echo "  deploy-<app>-w-config            deploy one app with the existing config file(s)"
	@echo "  root-install                     should only be used as root. will use dist with proper user and then deploy, for GNU systems"
	@echo "  root-install-alt                 should only be used as root. will use dist with proper user and then deploy, for FreeBSD and MAC OS X"
	@echo "Variables:"
	@echo "  WEBAPPS_APPS                     apps to build and deploy, separated by spaces or commas. defaults to all of them"
	@echo "                                   available apps: $(ALL_APPS)"
