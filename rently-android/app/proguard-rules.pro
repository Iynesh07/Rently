# kotlinx.serialization keeps generated serializers via its bundled consumer rules.
# Retrofit 3 ships its own R8 rules. Keep the API DTO package names stable for crash reports.
-keepattributes Signature, *Annotation*, InnerClasses, EnclosingMethod
-keep,allowobfuscation,allowshrinking interface com.rently.app.core.network.RentlyApi
-dontwarn org.slf4j.**
