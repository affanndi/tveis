-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
-keep class app.tveis.MainActivity$Bridge { *; }
-keepattributes JavascriptInterface
