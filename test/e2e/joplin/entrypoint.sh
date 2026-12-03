#!/bin/sh
set -e

# A fixed, known token, so tests don't need to read it out of the container.
joplin config api.token "${JOPLIN_TOKEN:-test-token}" > /dev/null

socat TCP-LISTEN:41185,fork,reuseaddr TCP:127.0.0.1:41184 &

# Foreground, so the container lives as long as the server does.
exec joplin server start
