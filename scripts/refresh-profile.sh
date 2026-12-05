#!/bin/zsh
# Scheme pre-action: removes the cached free-team provisioning profile for this app
# when it is older than MAX_AGE_HOURS. Xcode then fetches a fresh one, so every
# install runs for close to 7 days instead of inheriting an old profile's expiry.

MAX_AGE_HOURS=12
BUNDLE_ID="${PRODUCT_BUNDLE_IDENTIFIER:-com.bernhardluegerpersonalteam.StoicoiOS}"
DIR="$HOME/Library/Developer/Xcode/UserData/Provisioning Profiles"
now=$(date +%s)

# Prints "<creation epoch> <path>" for each automatic team profile of this bundle ID.
profiles() {
    local f plist name app created
    for f in "$DIR"/*.mobileprovision(N); do
        plist=$(security cms -D -i "$f" 2>/dev/null) || continue
        name=$(plutil -extract Name raw -o - - <<< "$plist" 2>/dev/null)
        app=$(plutil -extract Entitlements.application-identifier raw -o - - <<< "$plist" 2>/dev/null)
        [[ "$name" == "iOS Team Provisioning Profile:"* && "$app" == *".$BUNDLE_ID" ]] || continue
        created=$(plutil -extract CreationDate raw -o - - <<< "$plist")
        echo "$(date -j -u -f "%Y-%m-%dT%H:%M:%SZ" "$created" +%s 2>/dev/null) $f"
    done
}

removed=0
profiles | while read -r created_s f; do
    if (( now - created_s > MAX_AGE_HOURS * 3600 )); then
        rm -f "$f"
        echo "refresh-profile: removed $(basename "$f")"
        removed=1
    fi
done

# Xcode notices the missing file and fetches a new profile within a few seconds.
# Wait for it so this build already signs with the fresh one.
if (( removed )); then
    for _ in {1..30}; do
        sleep 1
        if [[ -n "$(profiles)" ]]; then
            echo "refresh-profile: new profile ready"
            exit 0
        fi
    done
    echo "refresh-profile: no new profile yet; build again if signing fails"
fi
exit 0
