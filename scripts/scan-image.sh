#!/bin/sh
# Looks for known vulnerabilities in the site's image (Spec 21): the system under Node, and the packages in `.output`.
# Only those with a fixed version stop here: the others leave nothing to do. One that cannot reach the site goes in
# `.trivyignore`, with the reason.
# Usage: scripts/scan-image.sh <image>
set -eu
trivy image --scanners vuln --severity HIGH,CRITICAL --ignore-unfixed --exit-code 1 "$1"
