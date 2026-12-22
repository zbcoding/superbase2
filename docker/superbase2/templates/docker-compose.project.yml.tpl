# Auto-generated docker-compose for project: {{PROJECT_NAME}}
# This file is managed by SuperBase² (superbase2.sh) — do not edit manually.
#
# Images: superbase2.sh exports *_IMAGE from the images the main stack is
# running (export_main_stack_images), so the pins below are only a fallback
# for running this file by hand. Keep them equal to docker-compose.coolify.yml.

# Lets operators find every per-project container, e.g. to clean up after
# deleting the main stack in Coolify (which doesn't know about these):
#   docker ps -a --filter label=io.superbase2.managed=true
# Volumes aren't labeled: changing an existing volume's labels makes Compose
# offer to recreate it (losing its data). Find them by compose project instead:
#   docker volume ls --filter label=com.docker.compose.project=supabase-<name>
x-sb2-labels: &sb2-labels
  io.superbase2.managed: "true"
  io.superbase2.project: "{{PROJECT_NAME}}"

services:

  auth-{{PROJECT_NAME}}:
    container_name: supabase-{{PROJECT_NAME}}-auth
    image: ${GOTRUE_IMAGE:-supabase/gotrue:v2.200.0}
    labels: *sb2-labels
    restart: unless-stopped
    networks:
      - supabase_default
    healthcheck:
      test:
        [
          "CMD",
          "wget",
          "--no-verbose",
          "--tries=1",
          "--spider",
          "http://localhost:9999/health"
        ]
      # Checks fork a process in the container; keep steady-state checks rare
      # across many projects, but probe fast while the container boots.
      timeout: 5s
      interval: 30s
      start_period: 30s
      start_interval: 2s
      retries: 3
    environment:
      GOTRUE_API_HOST: 0.0.0.0
      GOTRUE_API_PORT: 9999
      # This project's GoTrue sits behind /project/<ref>/auth/v1 on Kong. OAuth
      # callbacks and SAML ACS URLs are built from this base.
      API_EXTERNAL_URL: ${SUPABASE_PUBLIC_URL}/project/{{PROJECT_REF}}/auth/v1

      GOTRUE_DB_DRIVER: postgres
      GOTRUE_DB_DATABASE_URL: postgres://supabase_auth_admin:${POSTGRES_PASSWORD}@${POSTGRES_HOST}:${POSTGRES_PORT}/{{PROJECT_DB}}
      # Without an idle pool size, Auth opens a new database connection for every query
      GOTRUE_DB_MAX_POOL_SIZE: 10
      GOTRUE_DB_MAX_IDLE_POOL_SIZE: 10
      # Close idle connections after 1s: Auth doesn't detect connections that Postgres closed
      GOTRUE_DB_CONN_MAX_IDLE_TIME: 1s

      GOTRUE_SITE_URL: ${SITE_URL}
      GOTRUE_URI_ALLOW_LIST: ${ADDITIONAL_REDIRECT_URLS}
      GOTRUE_DISABLE_SIGNUP: ${DISABLE_SIGNUP}

      GOTRUE_JWT_ADMIN_ROLES: service_role
      GOTRUE_JWT_AUD: authenticated
      GOTRUE_JWT_DEFAULT_GROUP_NAME: authenticated
      GOTRUE_JWT_EXP: ${JWT_EXPIRY}
      GOTRUE_JWT_SECRET: ${PROJECT_JWT_SECRET}

      GOTRUE_EXTERNAL_EMAIL_ENABLED: ${ENABLE_EMAIL_SIGNUP}
      GOTRUE_EXTERNAL_ANONYMOUS_USERS_ENABLED: ${ENABLE_ANONYMOUS_USERS}
      GOTRUE_MAILER_AUTOCONFIRM: ${ENABLE_EMAIL_AUTOCONFIRM}

      # `:-default` (not `-default`) so empty values from the calling shell
      # don't override the .env. Coolify exports SMTP_* as empty strings,
      # and shell-env beats --env-file in Compose interpolation — empty
      # SMTP_PORT crashes GoTrue (cannot parse "" as int).
      GOTRUE_SMTP_ADMIN_EMAIL: ${SMTP_ADMIN_EMAIL:-admin@example.com}
      GOTRUE_SMTP_HOST: ${SMTP_HOST:-supabase-mail}
      GOTRUE_SMTP_PORT: ${SMTP_PORT:-2500}
      GOTRUE_SMTP_USER: ${SMTP_USER:-fake_mail_user}
      GOTRUE_SMTP_PASS: ${SMTP_PASS:-fake_mail_password}
      GOTRUE_SMTP_SENDER_NAME: ${SMTP_SENDER_NAME:-fake_sender}
      # GoTrue resolves these absolute paths against API_EXTERNAL_URL's origin,
      # dropping its path, so the project prefix has to be spelled out here.
      GOTRUE_MAILER_URLPATHS_INVITE: /project/{{PROJECT_REF}}/auth/v1/verify
      GOTRUE_MAILER_URLPATHS_CONFIRMATION: /project/{{PROJECT_REF}}/auth/v1/verify
      GOTRUE_MAILER_URLPATHS_RECOVERY: /project/{{PROJECT_REF}}/auth/v1/verify
      GOTRUE_MAILER_URLPATHS_EMAIL_CHANGE: /project/{{PROJECT_REF}}/auth/v1/verify

      GOTRUE_EXTERNAL_PHONE_ENABLED: ${ENABLE_PHONE_SIGNUP}
      GOTRUE_SMS_AUTOCONFIRM: ${ENABLE_PHONE_AUTOCONFIRM}

  rest-{{PROJECT_NAME}}:
    container_name: supabase-{{PROJECT_NAME}}-rest
    image: ${POSTGREST_IMAGE:-postgrest/postgrest:v14.18}
    labels: *sb2-labels
    restart: unless-stopped
    networks:
      - supabase_default
    healthcheck:
      test: ["CMD", "postgrest", "--ready"]
      timeout: 5s
      interval: 30s
      start_period: 30s
      start_interval: 2s
      retries: 3
    environment:
      PGRST_DB_URI: postgres://authenticator:${POSTGRES_PASSWORD}@${POSTGRES_HOST}:${POSTGRES_PORT}/{{PROJECT_DB}}
      PGRST_DB_SCHEMAS: ${PGRST_DB_SCHEMAS:-public,storage,graphql_public}
      PGRST_DB_MAX_ROWS: ${PGRST_DB_MAX_ROWS:-1000}
      PGRST_DB_EXTRA_SEARCH_PATH: ${PGRST_DB_EXTRA_SEARCH_PATH:-public}
      PGRST_DB_ANON_ROLE: anon
      # `postgrest --ready` (the healthcheck) queries the admin server
      PGRST_ADMIN_SERVER_PORT: 3001
      PGRST_ADMIN_SERVER_HOST: localhost
      PGRST_JWT_SECRET: ${PROJECT_JWT_SECRET}
      PGRST_APP_SETTINGS_JWT_SECRET: ${PROJECT_JWT_SECRET}
      PGRST_APP_SETTINGS_JWT_EXP: ${JWT_EXPIRY}
    command:
      [
        "postgrest"
      ]

  realtime-{{PROJECT_NAME}}:
    # Container name includes tenant ID — Realtime parses subdomain for tenant
    container_name: realtime-{{PROJECT_NAME}}.supabase-realtime
    image: ${REALTIME_IMAGE:-supabase/realtime:v2.190.20}
    labels: *sb2-labels
    restart: unless-stopped
    networks:
      - supabase_default
    healthcheck:
      test:
        [
          "CMD-SHELL",
          "curl -sSfL --head -o /dev/null -H \"Authorization: Bearer ${PROJECT_ANON_KEY}\" http://realtime-{{PROJECT_NAME}}:4000/api/tenants/realtime-{{PROJECT_NAME}}/health"
        ]
      timeout: 5s
      interval: 30s
      retries: 3
      start_period: 10s
    environment:
      PORT: 4000
      DB_HOST: ${POSTGRES_HOST}
      DB_PORT: ${POSTGRES_PORT}
      # Dedicated non-superuser role, created by _ensure_realtime_db() in
      # superbase2.sh on every `up`, which also writes these into the project
      # .env. Not `:?`-guarded: `down` must still work on a project whose .env
      # predates them.
      DB_USER: ${PROJECT_REALTIME_DB_USER}
      DB_PASSWORD: ${PROJECT_REALTIME_DB_PASSWORD}
      DB_NAME: "{{PROJECT_DB}}"
      DB_AFTER_CONNECT_QUERY: 'SET search_path TO _realtime'
      DB_ENC_KEY: ${PROJECT_DB_ENC_KEY}
      API_JWT_SECRET: ${PROJECT_JWT_SECRET}
      # Required: Realtime doesn't start without it
      METRICS_JWT_SECRET: ${PROJECT_JWT_SECRET}
      SECRET_KEY_BASE: ${PROJECT_SECRET_KEY_BASE}
      ERL_AFLAGS: -proto_dist inet_tcp
      # Single node: keep the internal RPC listener off the Docker network and
      # disable cluster peer discovery, so projects' nodes never see each other.
      GEN_RPC_SOCKET_IP: 127.0.0.1
      CLUSTER_STRATEGIES: ""
      RLIMIT_NOFILE: "10000"
      APP_NAME: realtime
      SEED_SELF_HOST: "true"
      # seeds.exs reads SELF_HOST_TENANT_NAME; the name must match the
      # healthcheck URL above and the container name Realtime parses the tenant from.
      SELF_HOST_TENANT_NAME: "realtime-{{PROJECT_NAME}}"
      # Replication slot names are cluster-global; without a per-project
      # suffix the second running project receives no change events.
      SLOT_NAME_SUFFIX: ${PROJECT_REALTIME_SLOT_SUFFIX}
      RUN_JANITOR: "true"
      DISABLE_HEALTHCHECK_LOGGING: "true"
    # A random Erlang cookie per start instead of the one baked into the public
    # image, which every other project's node would also accept (upstream does
    # this in volumes/realtime/docker-entrypoint.sh).
    entrypoint:
      - /bin/sh
      - -c
      - |
        RELEASE_COOKIE="$$(openssl rand -hex 28)" || exit 1
        export RELEASE_COOKIE
        exec /usr/bin/tini -s -g -- /app/run.sh "$$@"
      - realtime
    command: ["/app/bin/server"]

  storage-{{PROJECT_NAME}}:
    container_name: supabase-{{PROJECT_NAME}}-storage
    image: ${STORAGE_IMAGE:-supabase/storage-api:v1.112.8}
    labels: *sb2-labels
    restart: unless-stopped
    networks:
      - supabase_default
    healthcheck:
      test:
        [
          "CMD",
          "wget",
          "--no-verbose",
          "--tries=1",
          "--spider",
          "http://storage-{{PROJECT_NAME}}:5000/status"
        ]
      timeout: 5s
      interval: 30s
      start_period: 30s
      start_interval: 2s
      retries: 3
    environment:
      ANON_KEY: ${PROJECT_ANON_KEY}
      SERVICE_KEY: ${PROJECT_SERVICE_ROLE_KEY}
      AUTH_JWT_SECRET: ${PROJECT_JWT_SECRET}
      DATABASE_URL: postgres://supabase_storage_admin:${POSTGRES_PASSWORD}@${POSTGRES_HOST}:${POSTGRES_PORT}/{{PROJECT_DB}}
      REQUEST_ALLOW_X_FORWARDED_PATH: "true"
      FILE_SIZE_LIMIT: 52428800
      UPLOAD_SIGNED_URL_EXPIRATION_TIME: 7200
      STORAGE_BACKEND: file
      GLOBAL_S3_BUCKET: ${GLOBAL_S3_BUCKET:-stub}
      FILE_STORAGE_BACKEND_PATH: /var/lib/storage
      TENANT_ID: ${STORAGE_TENANT_ID:-{{PROJECT_NAME}}}
      REGION: ${REGION:-local}
      # storage-api >= 1.44 initializes its S3 Vectors client at startup and
      # crashes with "Region is missing" unless this is set, even with
      # STORAGE_BACKEND=file (same as the main stack's storage service).
      VECTOR_BUCKET_REGION: us-east-1
      ENABLE_IMAGE_TRANSFORMATION: "true"
      # The project's own imgproxy: storage hands it local:// paths inside this
      # project's storage volume, which the main stack's imgproxy can't see.
      IMGPROXY_URL: http://imgproxy-{{PROJECT_NAME}}:5001
      S3_PROTOCOL_ACCESS_KEY_ID: ${PROJECT_S3_ACCESS_KEY_ID}
      S3_PROTOCOL_ACCESS_KEY_SECRET: ${PROJECT_S3_ACCESS_KEY_SECRET}
    volumes:
      - storage-{{PROJECT_NAME}}:/var/lib/storage

  # Removed together with storage when storage is disabled
  # (filter_disabled_services in superbase2.sh).
  imgproxy-{{PROJECT_NAME}}:
    container_name: supabase-{{PROJECT_NAME}}-imgproxy
    image: ${IMGPROXY_IMAGE:-ghcr.io/imgproxy/imgproxy:v4.0.25}
    labels: *sb2-labels
    restart: unless-stopped
    networks:
      - supabase_default
    volumes:
      - storage-{{PROJECT_NAME}}:/var/lib/storage:ro
    healthcheck:
      test: ["CMD", "imgproxy", "health"]
      timeout: 5s
      interval: 30s
      start_period: 30s
      start_interval: 2s
      retries: 3
    environment:
      IMGPROXY_BIND: ":5001"
      IMGPROXY_LOCAL_FILESYSTEM_ROOT: /
      IMGPROXY_USE_ETAG: "false"
      IMGPROXY_AUTO_WEBP: ${IMGPROXY_ENABLE_WEBP_DETECTION:-true}
      IMGPROXY_JPEG_PROGRESSIVE: "true"
      IMGPROXY_FORMAT_QUALITY: jpeg=80,avif=62,webp=80
      # Source limits. All frames of an animation count toward the resolution
      IMGPROXY_MAX_SRC_RESOLUTION: 16.8
      IMGPROXY_MAX_SRC_FILE_SIZE: 52428800
      IMGPROXY_MAX_ANIMATION_FRAMES: 150

  meta-{{PROJECT_NAME}}:
    container_name: supabase-{{PROJECT_NAME}}-meta
    image: ${POSTGRES_META_IMAGE:-supabase/postgres-meta:v1.1.1}
    labels: *sb2-labels
    restart: unless-stopped
    init: true
    networks:
      - supabase_default
    healthcheck:
      # Replaces the image's built-in check, which starts Node every 5s. Port-listen
      # probe: 8080 == 0x1F90 in /proc/net/tcp.
      test: ["CMD-SHELL", "awk '$2 ~ /:1F90$/ && $4 == \"0A\" {f=1} END{exit !f}' /proc/net/tcp /proc/net/tcp6"]
      timeout: 5s
      interval: 30s
      start_period: 30s
      start_interval: 2s
      retries: 3
    environment:
      PG_META_PORT: 8080
      PG_META_DB_HOST: ${POSTGRES_HOST}
      PG_META_DB_PORT: ${POSTGRES_PORT}
      PG_META_DB_NAME: "{{PROJECT_DB}}"
      # The project role, not supabase_admin: tables the table editor creates are
      # owned by whoever pg-meta connects as, and they must be owned by the same
      # role the DATABASE_URL authenticates as or the user cannot ALTER them.
      # Matches upstream docker-compose.yml, which points pg-meta at `postgres`.
      PG_META_DB_USER: "{{PROJECT_DB}}"
      PG_META_DB_PASSWORD: ${PROJECT_DB_PASSWORD}
      CRYPTO_KEY: ${PROJECT_PG_META_CRYPTO_KEY}

  functions-init-{{PROJECT_NAME}}:
    image: alpine:3.19
    labels: *sb2-labels
    restart: "no"
    volumes:
      - functions-{{PROJECT_NAME}}:/functions
    entrypoint: /bin/sh
    command:
      - -c
      - |
        mkdir -p /functions/main
        if [ ! -f /functions/main/index.ts ]; then
          cat > /functions/main/index.ts <<'EOFUNC'
        Deno.serve(() => new Response("ok"))
        EOFUNC
          echo "[functions-init] seeded stub main/index.ts"
        fi

  functions-{{PROJECT_NAME}}:
    container_name: supabase-{{PROJECT_NAME}}-functions
    image: ${EDGE_RUNTIME_IMAGE:-supabase/edge-runtime:v1.82.0}
    labels: *sb2-labels
    restart: unless-stopped
    mem_limit: ${FUNCTIONS_MEMORY_LIMIT:-2g}
    healthcheck:
      test: ["CMD-SHELL", "timeout 1 bash -c '</dev/tcp/127.0.0.1/9000'"]
      timeout: 5s
      interval: 30s
      start_period: 30s
      start_interval: 2s
      retries: 3
    # User code: kept off the shared stack network (see
    # _connect_functions_network in superbase2.sh). Only Kong and Postgres
    # are reachable on this one.
    networks:
      - functions
    depends_on:
      functions-init-{{PROJECT_NAME}}:
        condition: service_completed_successfully
    volumes:
      - functions-{{PROJECT_NAME}}:/home/deno/functions
    environment:
      JWT_SECRET: ${PROJECT_JWT_SECRET}
      # This project's routes on Kong, not the main stack's: supabase-js clients
      # built from these inside a function must reach this project's services.
      # `kong` is an alias superbase2.sh gives the gateway on the functions
      # network (Coolify rewrites container names).
      SUPABASE_URL: http://kong:8000/project/{{PROJECT_REF}}
      SUPABASE_PUBLIC_URL: ${SUPABASE_PUBLIC_URL}/project/{{PROJECT_REF}}
      SUPABASE_ANON_KEY: ${PROJECT_ANON_KEY}
      SUPABASE_SERVICE_ROLE_KEY: ${PROJECT_SERVICE_ROLE_KEY}
      SUPABASE_DB_URL: postgresql://{{PROJECT_DB}}:${PROJECT_DB_PASSWORD}@${POSTGRES_HOST}:${POSTGRES_PORT}/{{PROJECT_DB}}
      VERIFY_JWT: "${FUNCTIONS_VERIFY_JWT}"
    command:
      [
        "start",
        "--main-service",
        "/home/deno/functions/main"
      ]

networks:
  supabase_default:
    external: true
    name: ${SUPABASE_NETWORK_NAME:-supabase_default}
  functions:
    external: true
    name: sb2-fn-{{PROJECT_NAME}}

volumes:
  storage-{{PROJECT_NAME}}:
  functions-{{PROJECT_NAME}}:
