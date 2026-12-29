#!/usr/bin/env bash
# Gives a deployment environment a new Scaleway API key, straight from Scaleway to the GitHub environment: the secret is
# never shown, nor written to a file, nor passed as an argument. Run by Arthur, on his Mac.
# Usage (from the repository root, once infra/environments/access is applied):
#   source infra/scripts/scw-env.sh
#   infra/scripts/deploy-key.sh staging      # or production
# It needs gh, signed in, and jq. The former keys keep working: delete them once a deployment succeeded with the new one.
set -euo pipefail

iam=https://api.scaleway.com/iam/v1alpha1

# Calls the IAM API with Arthur's own key, which stays out of the arguments that `ps` shows.
# $1: the path; the other arguments go to curl. Prints the answer.
call_iam() {
  local path=$1
  shift
  curl -sS --fail-with-body -H @<(printf 'X-Auth-Token: %s' "$SCW_SECRET_KEY") "$@" "$iam/$path"
}

# Writes one secret of the GitHub environment.
# $1: its name; $2: its value, sent through the standard input.
set_secret() {
  printf '%s' "$2" | gh secret set "$1" --env "$environment"
}

environment=${1:-}
case $environment in
  staging) bucket=arthurhamelin-tfstate-staging ;;
  production) bucket=arthurhamelin-tfstate ;;
  *) echo "Usage: infra/scripts/deploy-key.sh staging|production" >&2; exit 1 ;;
esac
: "${SCW_SECRET_KEY:?Load your own key first: source infra/scripts/scw-env.sh}"

access=$(cd "$(dirname "$0")/../environments/access" && pwd)
deployer=$(terraform -chdir="$access" output -json deployers | jq -e --arg name "$environment" '.[$name]')
application=$(jq -r .application_id <<<"$deployer")
project=$(jq -r .project_id <<<"$deployer")
organization=$(jq -r .organization_id <<<"$deployer")
former=$(call_iam "api-keys?organization_id=$organization&bearer_id=$application&page_size=100" | jq -r '.api_keys[].access_key')

# The default project is the one whose buckets the key reaches, so where the Terraform state is.
key=$(jq -n --arg application "$application" --arg project "$project" --arg environment "$environment" \
  '{application_id: $application, default_project_id: $project, description: "GitHub Actions, \($environment)"}' |
  call_iam api-keys -X POST -H 'Content-Type: application/json' --data @-)

set_secret SCW_ACCESS_KEY "$(jq -er .access_key <<<"$key")"
set_secret SCW_SECRET_KEY "$(jq -er .secret_key <<<"$key")"
set_secret SCW_PROJECT_ID "$project"
set_secret SCW_ORGANIZATION_ID "$organization"
gh variable set TERRAFORM_STATE_BUCKET --env "$environment" --body "$bucket"

echo "The $environment environment has a new key: $(jq -r .access_key <<<"$key")"
[ -z "$former" ] || printf 'Former keys, to delete in the console after a successful deployment:\n%s\n' "$former"
