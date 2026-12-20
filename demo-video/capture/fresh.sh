#!/bin/zsh
# fresh.sh [launch args...] — reinstall the Release app with a clean demo profile, grant permissions, launch.
P=5DC9F695-E0E1-4633-8B14-649E13AB9521
A=${0:A:h}/../../apps/mobile/ios/build/dd/Build/Products/Release-iphonesimulator/MOTHER001.app
xcrun simctl terminate $P in.mother001.app 2>/dev/null
xcrun simctl uninstall $P in.mother001.app
xcrun simctl install $P $A
for s in location-always microphone motion speech-recognition; do xcrun simctl privacy $P grant $s in.mother001.app 2>/dev/null; done
xcrun simctl launch $P in.mother001.app -motherDemoSeed YES "$@"
# the companion watch app goes with the phone app on uninstall: put it back
xcrun simctl install ECA4CD6E-5A29-4224-8B43-F90D0A236873 $A/Watch/MotherWatch.app 2>/dev/null
