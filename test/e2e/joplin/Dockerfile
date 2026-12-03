# A throwaway Joplin for end-to-end tests.
# It starts with an empty profile inside the container and never mounts
# anything from the host, so tests can't touch your real notes.
FROM node:22-bookworm-slim

RUN apt-get update \
 && apt-get install -y --no-install-recommends socat curl \
 && rm -rf /var/lib/apt/lists/*

# Pinned so a Joplin update can't silently break the tests.
ARG JOPLIN_VERSION=3.7.1
RUN npm install -g joplin@${JOPLIN_VERSION} && npm cache clean --force

COPY entrypoint.sh /usr/local/bin/entrypoint.sh

USER node
# Joplin's Data API only listens on 127.0.0.1:41184, which Docker can't
# forward to. socat re-exposes it on 0.0.0.0:41185.
EXPOSE 41185
ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
