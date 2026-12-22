#!/bin/sh
# Xcode Cloud, after cloning: write the Firebase config that stays out of git, then regenerate the project
# so the plist is in the app's resources (XcodeGen only adds files that exist when it runs).
# Set GOOGLE_SERVICE_INFO_PROD_BASE64 as a secret environment variable on the workflow
# (base64 of TemplateStudio/Config/Firebase/GoogleService-Info-Prod.plist).
set -eu

IOS="$CI_PRIMARY_REPOSITORY_PATH/apps/ios"
PLIST="$IOS/TemplateStudio/Config/Firebase/GoogleService-Info-Prod.plist"
if [ -z "${GOOGLE_SERVICE_INFO_PROD_BASE64:-}" ]; then
  echo "error: GOOGLE_SERVICE_INFO_PROD_BASE64 is not set on this workflow" >&2
  exit 1
fi
mkdir -p "$(dirname "$PLIST")"
echo "$GOOGLE_SERVICE_INFO_PROD_BASE64" | base64 --decode > "$PLIST"

brew install xcodegen
cd "$IOS"
xcodegen generate
grep -q "GoogleService-Info-Prod.plist in Resources" TemplateStudio.xcodeproj/project.pbxproj || {
  echo "error: GoogleService-Info-Prod.plist is not in the app's resources" >&2
  exit 1
}
