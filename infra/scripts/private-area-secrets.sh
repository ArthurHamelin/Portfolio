#!/usr/bin/env bash
# Writes the secrets of the private area in the GitHub environment `production` from the macOS Keychain (Spec 21), each
# under the name of its environment variable.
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

# Writes one secret of the GitHub environment.
# $1: its name; $2: its value, sent through the standard input.
set_secret() {
  printf '%s' "$2" | gh secret set "$1" --repo "$REPOSITORY" --env production
}

mode="${1:-}"
case "$mode" in
  with-token | without-token) ;;
  *)
    echo "Usage: $0 with-token | without-token" >&2
    exit 2
    ;;
esac

mail_password="$(keychain_item mail_password)"
anthropic_api_key="$(keychain_item anthropic_api_key)"

if [ -z "$mail_password" ]; then
  echo "No mail_password in the Keychain (service portfolio-private-area): see the top of this script." >&2
  exit 1
fi

set_secret NUXT_MAIL_PASSWORD "$mail_password"
if [ -n "$anthropic_api_key" ]; then
  set_secret NUXT_ANTHROPIC_API_KEY "$anthropic_api_key"
else
  echo "No anthropic_api_key in the Keychain: NUXT_ANTHROPIC_API_KEY is left as it is in GitHub." >&2
fi

if [ "$mode" = with-token ]; then
  setup_token="$(openssl rand -hex 32)"
  set_secret NUXT_ADMIN_SETUP_TOKEN "$setup_token"
  printf '%s' "$setup_token" | pbcopy
  echo "The setup token is in the clipboard, and nowhere else: paste it in /admin/setup once the site is deployed."
else
  # Listed first: deleting a secret that is not there fails, and so would a real refusal, which must stop the script.
  names="$(gh secret list --repo "$REPOSITORY" --env production --json name --jq '.[].name')"
  if grep -qx NUXT_ADMIN_SETUP_TOKEN <<<"$names"; then
    gh secret delete NUXT_ADMIN_SETUP_TOKEN --repo "$REPOSITORY" --env production
  fi
fi
echo "Run the workflow on main for the site to receive the change: gh workflow run terraform.yml --ref main --repo $REPOSITORY"
