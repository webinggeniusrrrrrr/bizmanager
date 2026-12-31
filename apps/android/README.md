# BizManager Android

Native Android app built with Kotlin and Jetpack Compose. It follows the BizManager web workspace styling: emerald green (#087A50), deep green (#075C3E), neutral canvas (#F6F8F6), white cards, and rounded corners.

## Build
Use JDK 17 and Gradle 8.9: `gradle assembleDebug`.

GitHub Actions builds a debug APK when Android files change or when manually dispatched.

## Current milestone
- Native Compose app shell (no WebView)
- Branded dashboard layout and feature navigation
- Destination scaffolds for every current website module

The feature screens are being connected to the existing Supabase-backed business data in subsequent implementation steps.
