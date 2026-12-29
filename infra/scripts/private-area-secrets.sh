#!/usr/bin/env bash
# Writes the secret PRIVATE_AREA_SECRETS of the GitHub environment `production` from the macOS Keychain (Spec 21).
# No value is printed, written to a file or given as an argument, where `ps` would show it.
#
# Usage, from anywhere: infra/scripts/private-area-secrets.sh with-token      to open /admin/setup
#                       infra/scripts/private-area-secrets.sh without-token   once the passkeys are registered
#
# Store the values once with (each command prompts for the value; the second one is optional):
#   security add-generic-password -U -s portfolio-private-area -a mail_password -w
#   security add-generic-password -U -s portfolio-private-area -a anthropic_api_key -w
# A value with an accent does not come back as it was: the Keychain command prints it in hexadecimal.
set -euo pipefail

REPOSITORY='ArthurHamelin/portfolio'

# Reads one item of the portfolio-private-area Keychain service.
# $1: the item's account name (mail_password or anthropic_api_key).
# Prints the stored value, or nothing when the item is missing.
keychain_item() {
  security find-generic-password -s portfolio-private-area -a "$1" -w 2>/dev/null || true
}

case "${1:-}" in
  with-token)
    NUXT_ADMIN_SETUP_TOKEN="$(openssl rand -hex 32)"
    export NUXT_ADMIN_SETUP_TOKEN
    ;;
  without-token) unset NUXT_ADMIN_SETUP_TOKEN ;;
  *)
    echo "Usage: $0 with-token | without-token" >&2
    exit 2
    ;;
esac

NUXT_MAIL_PASSWORD="$(keychain_item mail_password)"
NUXT_ANTHROPIC_API_KEY="$(keychain_item anthropic_api_key)"
export NUXT_MAIL_PASSWORD NUXT_ANTHROPIC_API_KEY

if [ -z "$NUXT_MAIL_PASSWORD" ]; then
  echo "No mail_password in the Keychain (service portfolio-private-area): see the top of this script." >&2
  exit 1
fi
[ -n "$NUXT_ANTHROPIC_API_KEY" ] || echo "No anthropic_api_key in the Keychain: the drafts by the model stay off." >&2

# The names are the ones `private_area_secrets` accepts; JSON.stringify escapes whatever a password holds.
node -e '
  const names = ["NUXT_ADMIN_SETUP_TOKEN", "NUXT_ANTHROPIC_API_KEY", "NUXT_MAIL_PASSWORD"]
  process.stdout.write(JSON.stringify(Object.fromEntries(names.filter(name => process.env[name]).map(name => [name, process.env[name]]))))
' | gh secret set PRIVATE_AREA_SECRETS --repo "$REPOSITORY" --env production

if [ -n "${NUXT_ADMIN_SETUP_TOKEN:-}" ]; then
  printf '%s' "$NUXT_ADMIN_SETUP_TOKEN" | pbcopy
  echo "The setup token is in the clipboard, and nowhere else: paste it in /admin/setup once the site is deployed."
fi
echo "Run the workflow on main for the site to receive the change: gh workflow run terraform.yml --ref main --repo $REPOSITORY"
