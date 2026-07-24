#!/usr/bin/env bash
find \
  "$PWD/provider-bw/apps" \
  "$PWD/provider-fx/apps" \
  -maxdepth 2 -type d -name local_settings \
  -exec dirname '{}' \; |
  xargs -I{} basename {}
