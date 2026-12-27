#!/bin/sh
exec /usr/bin/chromium \
  --proxy-server=http://127.0.0.1:9 \
  '--proxy-bypass-list=localhost;127.0.0.1;[::1]' \
  --disable-background-networking \
  --force-webrtc-ip-handling-policy=disable_non_proxied_udp "$@"
